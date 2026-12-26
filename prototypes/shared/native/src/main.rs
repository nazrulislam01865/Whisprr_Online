//! Command-line stand-in for the Android app. Uses the library beneath the official Kotlin package.
//! Reads one JSON command per line and prints one JSON reply per line. Throwaway test code.
#![recursion_limit = "512"]
use std::{collections::HashMap, path::Path, sync::{Arc, Mutex}, time::{Duration, Instant, SystemTime, UNIX_EPOCH}};

use anyhow::{Context, Result, anyhow, bail};
use base64::{Engine, engine::general_purpose::STANDARD as B64};
use futures_util::{StreamExt, stream};
use matrix_sdk::{
    Client, Room, RoomMemberships, RoomState, SessionMeta, SessionTokens,
    attachment::AttachmentConfig,
    authentication::{matrix::MatrixSession, oauth::qrcode::{ContinuationMessageSender, GrantLoginProgress, QrCodeData, QrProgress}},
    config::SyncSettings,
    encryption::{BackupDownloadStrategy, EncryptionSettings, verification::SasVerification},
    event_handler::RawEvent,
    media::{MediaFormat, MediaRequestParameters},
    room::MessagesOptions,
    ruma::{
        OwnedEventId, OwnedRoomId, RoomId, UserId,
        api::client::{backup::get_backup_keys, room::create_room},
        events::{
            EventContentFromType, GlobalAccountDataEventType,
            secret::request::SecretName,
            secret_storage::{key::SecretStorageKeyEventContent, secret::AesHmacSha2EncryptedData},
            AnyMessageLikeEventContent, AnySyncMessageLikeEvent, AnySyncTimelineEvent,
            room::{
                encrypted::OriginalSyncRoomEncryptedEvent,
                message::{MessageType, RoomMessageEventContent},
            },
        },
        serde::Raw,
    },
};
use matrix_sdk_base::crypto::{
    CollectStrategy, DecryptionSettings, OlmMachine, TrustRequirement, encrypt_room_key_export,
    olm::ExportedRoomKey, secret_storage::SecretStorageKey, store::types::{BackupDecryptionKey, DEHYDRATION_KEY_SECRET_NAME, DehydratedDeviceKey},
};
use serde_json::{Value, json};
use tokio::{io::{AsyncBufReadExt, BufReader}, sync::{RwLock, watch}, task::JoinHandle};

/// One received message. `body` is empty until it can be decrypted.
#[derive(Clone)]
struct Entry { room: OwnedRoomId, id: OwnedEventId, sender: String, at: u64, raw: Value, body: Option<String>, media: Option<MediaRequestParameters> }
struct User { client: Client, seen: Arc<Mutex<Vec<Entry>>>, sync: Mutex<JoinHandle<()>>, link: Mutex<Option<watch::Receiver<Link>>>, sas: Mutex<Option<SasVerification>> }
/// How far linking a browser has got.
#[derive(Clone, Default)]
struct Link { check: Option<String>, uri: Option<String>, go_on: Option<ContinuationMessageSender>, end: Option<Result<(), String>> }
type Users = Arc<RwLock<HashMap<String, Arc<User>>>>;

fn now() -> u64 { SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_millis() as u64 }
fn text<'a>(v: &'a Value, k: &str) -> Result<&'a str> { v[k].as_str().with_context(|| format!("missing {k}")) }
fn list(v: &Value, k: &str) -> Vec<String> { v[k].as_array().map(|a| a.iter().filter_map(|x| x.as_str().map(Into::into)).collect()).unwrap_or_default() }

fn read_content(v: &Value) -> (Option<String>, Option<MediaRequestParameters>) {
    let Ok(m) = serde_json::from_value::<RoomMessageEventContent>(v["content"].clone()) else { return (None, None) };
    let media = match &m.msgtype {
        MessageType::File(f) => Some(f.source.clone()),
        MessageType::Image(i) => Some(i.source.clone()),
        _ => None,
    };
    (Some(m.body().to_owned()), media.map(|source| MediaRequestParameters { source, format: MediaFormat::File }))
}

/// Tries to decrypt a raw event with the keys this device holds.
async fn decrypt(room: &Room, raw: &Value) -> Result<Value> {
    let ev: Raw<OriginalSyncRoomEncryptedEvent> = Raw::from_json(serde_json::value::to_raw_value(raw)?);
    let out = room.decrypt_event(&ev, None).await?;
    if out.kind.is_utd() { bail!("no key for this message") }
    Ok(serde_json::from_str(out.raw().json().get())?)
}

async fn start(c: &Value) -> Result<User> {
    // Only "all" uses the library's default, which also trusts devices the owner has not signed.
    let strategy = if c["strategy"] == "all" { CollectStrategy::AllDevices } else { CollectStrategy::IdentityBasedStrategy };
    let mut b = Client::builder().homeserver_url(text(c, "server")?)
        .with_room_key_recipient_strategy(strategy)
        .with_decryption_settings(DecryptionSettings { sender_device_trust_requirement: TrustRequirement::CrossSignedOrLegacy })
        .with_enable_share_history_on_invite(c["share_history"].as_bool().unwrap_or(true))
        .with_encryption_settings(EncryptionSettings { auto_enable_cross_signing: false, backup_download_strategy: BackupDownloadStrategy::Manual, auto_enable_backups: false });
    if let Some(dir) = c["store"].as_str() { b = b.sqlite_store(Path::new(dir), Some("throwaway test")); }
    let client = b.build().await?;
    client.restore_session(MatrixSession {
        meta: SessionMeta { user_id: UserId::parse(text(c, "user")?)?, device_id: text(c, "device")?.into() },
        tokens: SessionTokens { access_token: text(c, "token")?.into(), refresh_token: None },
    }).await?;
    client.encryption().wait_for_e2ee_initialization_tasks().await;
    if c["sign"].as_bool().unwrap_or(true) { client.encryption().bootstrap_cross_signing_if_needed(None).await?; }

    let seen: Arc<Mutex<Vec<Entry>>> = Default::default();
    let s = seen.clone();
    client.add_event_handler(move |ev: AnySyncTimelineEvent, raw: RawEvent, room: Room| {
        let s = s.clone();
        async move {
            let AnySyncTimelineEvent::MessageLike(m) = &ev else { return };
            let v: Value = serde_json::from_str(raw.get()).unwrap_or_default();
            let (body, media) = match m {
                AnySyncMessageLikeEvent::RoomMessage(_) => read_content(&v),
                AnySyncMessageLikeEvent::RoomEncrypted(_) => (None, None),
                _ => return,
            };
            let mut s = s.lock().unwrap();
            if !s.iter().any(|e| e.id == *m.event_id()) {
                s.push(Entry { room: room.room_id().to_owned(), id: m.event_id().to_owned(), sender: m.sender().to_string(), at: now(), raw: v, body, media });
            }
        }
    });
    let settings = SyncSettings::default().timeout(Duration::from_secs(20));
    client.sync_once(settings.clone().timeout(Duration::ZERO)).await?;
    let sync = Mutex::new(keep_syncing(&client, 20));
    Ok(User { client, seen, sync, link: Default::default(), sas: Default::default() })
}

fn keep_syncing(client: &Client, seconds: u64) -> JoinHandle<()> {
    let (c, settings) = (client.clone(), SyncSettings::default().timeout(Duration::from_secs(seconds)));
    tokio::spawn(async move { loop { if let Err(e) = c.sync(settings.clone()).await {
        // A phone that has been signed out stops asking.
        if e.client_api_error_kind().is_some_and(|k| matches!(k, matrix_sdk::ruma::api::error::ErrorKind::UnknownToken { .. })) { return }
        eprintln!("sync: {e}"); tokio::time::sleep(Duration::from_secs(1)).await;
    } } })
}

/// Tries again on messages whose key arrived after the message did.
async fn retry(u: &User) {
    let waiting: Vec<Entry> = u.seen.lock().unwrap().iter().filter(|e| e.body.is_none()).cloned().collect();
    for e in waiting {
        let Some(room) = u.client.get_room(&e.room) else { continue };
        if let Ok(v) = decrypt(&room, &e.raw).await {
            let (body, media) = read_content(&v);
            if let Some(x) = u.seen.lock().unwrap().iter_mut().find(|x| x.id == e.id) { x.body = body; x.media = media; x.at = now(); }
        }
    }
}

// ---- Recovery ----
const SECRETS: [&str; 5] = [DEHYDRATION_KEY_SECRET_NAME, "m.cross_signing.master", "m.cross_signing.self_signing", "m.cross_signing.user_signing", "m.megolm_backup.v1"];

async fn account_data(client: &Client, kind: &str) -> Result<Value> {
    Ok(match client.account().fetch_account_data(GlobalAccountDataEventType::from(kind)).await? { Some(r) => serde_json::from_str(r.json().get())?, None => Value::Null })
}
async fn set_account_data(client: &Client, kind: &str, v: Value) -> Result<()> {
    client.account().set_account_data_raw(GlobalAccountDataEventType::from(kind), Raw::from_json(serde_json::value::to_raw_value(&v)?)).await?;
    Ok(())
}
/// Opens stored secrets with a typed recovery key, without the library's own checks. `None` if the key does not fit.
fn open_with(key: &str, id: &str, about: &Value) -> Option<SecretStorageKey> {
    let about = SecretStorageKeyEventContent::from_parts(&format!("m.secret_storage.key.{id}"), &serde_json::value::to_raw_value(about).ok()?).ok()?;
    SecretStorageKey::from_account_data(key, about).ok()
}
fn unlock(k: &SecretStorageKey, id: &str, name: &str, secret: &Value) -> Option<String> {
    let data: AesHmacSha2EncryptedData = serde_json::from_value(secret["encrypted"][id].clone()).ok()?;
    String::from_utf8(k.decrypt(&data.try_into().ok()?, &SecretName::from(name)).ok()?).ok()
}
/// Changes the backup key, so that nothing saved under the old one can open later messages.
async fn new_backup(client: &Client) -> Result<Option<String>> {
    let old = client.send(matrix_sdk::ruma::api::client::backup::get_latest_backup_info::v3::Request::new()).await.ok().map(|r| r.version);
    // The new copy must hold every key, so fetch the ones this phone has not needed yet.
    for r in client.joined_rooms() { client.encryption().backups().download_room_keys_for_room(r.room_id()).await?; }
    client.encryption().backups().create().await?;
    client.encryption().backups().wait_for_steady_state().await?;
    Ok(old)
}
/// Empties everything a recovery key could open. The library leaves some of it behind.
async fn clear_secrets(client: &Client) -> Result<()> {
    let old = account_data(client, "m.secret_storage.default_key").await?["key"].as_str().map(str::to_owned);
    set_account_data(client, "m.secret_storage.default_key", json!({})).await?;
    client.encryption().dehydrated_devices().delete().await?;
    for s in SECRETS { if !account_data(client, s).await?.is_null() { set_account_data(client, s, json!({})).await?; } }
    if let Some(o) = old { set_account_data(client, &format!("m.secret_storage.key.{o}"), json!({})).await?; }
    Ok(())
}
/// Synapse tells contacts about a stand-by device before it has stored its keys, and does not tell them again.
/// Contacts who look at once find no keys, and never use the device. Renaming this phone makes them look again.
async fn announce(client: &Client) -> Result<()> {
    let id = client.device_id().context("device")?.to_owned();
    client.rename_device(&id, "Phone").await?;
    Ok(())
}
async fn delete_backup(client: &Client, version: Option<String>) -> Result<()> {
    if let Some(v) = version { client.send(matrix_sdk::ruma::api::client::backup::delete_backup_version::v3::Request::new(v)).await?; }
    Ok(())
}

async fn run(users: Users, c: Value) -> Result<Value> {
    let op = text(&c, "op")?;
    if op == "start" { let u = start(&c).await?; users.write().await.insert(text(&c, "name")?.into(), Arc::new(u)); return Ok(json!({})); }
    if op == "stop" {
        let u = users.write().await.remove(text(&c, "name")?).context("unknown user")?;
        u.sync.lock().unwrap().abort();
        return Ok(json!({}));
    }
    // Starts many people, a few at a time.
    if op == "start_many" {
        let r: Vec<(String, Result<User>)> = stream::iter(c["people"].as_array().context("people")?.clone())
            .map(|p| async move { (p["name"].as_str().unwrap_or("").to_owned(), start(&p).await) }).buffer_unordered(16).collect().await;
        let mut failed = vec![];
        for (n, u) in r { match u { Ok(u) => { users.write().await.insert(n, Arc::new(u)); } Err(e) => failed.push(format!("{n}: {e:#}")) } }
        return Ok(json!({ "failed": failed }));
    }
    let get = async |n: &str| users.read().await.get(n).cloned().ok_or_else(|| anyhow!("unknown user {n}"));
    let room_id = c["room"].as_str().map(RoomId::parse).transpose()?;
    if op == "join_many" {
        let room = room_id.context("room")?;
        let failed: Vec<String> = stream::iter(list(&c, "names")).map(|n| { let (users, room) = (users.clone(), room.clone()); async move {
            let u = users.read().await.get(&n).cloned()?;
            u.client.join_room_by_id(&room).await.err().map(|e| format!("{n}: {e}"))
        }}).buffer_unordered(8).filter_map(|x| async { x }).collect().await;
        return Ok(json!({ "failed": failed }));
    }
    // Waits until each named person has decrypted a message with this text.
    if op == "await" {
        let (body, names) = (text(&c, "body")?, list(&c, "names"));
        let end = Instant::now() + Duration::from_millis(c["timeout"].as_u64().unwrap_or(20_000));
        loop {
            let (mut at, mut missing) = (vec![], vec![]);
            for n in &names {
                let u = get(n).await?;
                retry(&u).await;
                match u.seen.lock().unwrap().iter().find(|e| e.body.as_deref() == Some(body)) { Some(e) => at.push(e.at), None => missing.push(n.clone()) }
            }
            if missing.is_empty() || Instant::now() > end { return Ok(json!({ "at": at, "missing": missing })); }
            tokio::time::sleep(Duration::from_millis(100)).await;
        }
    }
    let u = get(text(&c, "name")?).await?;
    let room = || -> Result<Room> { u.client.get_room(room_id.as_deref().context("missing room")?).context("room not known to this user") };
    Ok(match op {
        "create" => {
            let mut r = create_room::v3::Request::new();
            r.invite = list(&c, "invite").iter().map(|x| UserId::parse(x)).collect::<Result<_, _>>()?;
            r.is_direct = c["direct"].as_bool().unwrap_or(false);
            r.initial_state = serde_json::from_value(c["state"].clone())?;
            json!({ "room": u.client.create_room(r).await?.room_id() })
        }
        "join" => {
            // Wait for the invitation to arrive, as a real person would. Old keys, if shared, arrive with it.
            for _ in 0..50 { if u.client.get_room(room_id.as_deref().context("room")?).is_some_and(|r| r.state() == RoomState::Invited) { break } tokio::time::sleep(Duration::from_millis(100)).await; }
            u.client.join_room_by_id(room_id.as_deref().context("room")?).await?; json!({}) }
        // Stops and continues receiving, like a phone with a poor connection.
        // The other waiting time avoids Synapse's saved answer to the interrupted request.
        "pause" => { u.sync.lock().unwrap().abort(); json!({}) }
        "resume" => { *u.sync.lock().unwrap() = keep_syncing(&u.client, 19); json!({}) }
        "leave" => { room()?.leave().await?; json!({}) }
        "invite" => { room()?.invite_user_by_id(&UserId::parse(text(&c, "user")?)?).await?; json!({}) }
        "remove" => { room()?.kick_user(&UserId::parse(text(&c, "user")?)?, None).await?; json!({}) }
        "send" => {
            let t = Instant::now();
            let content = AnyMessageLikeEventContent::RoomMessage(RoomMessageEventContent::text_plain(text(&c, "body")?));
            let r = room()?.send(content).await?;
            json!({ "event": r.response.event_id, "ms": t.elapsed().as_millis() as u64 })
        }
        "send_file" => {
            let r = room()?.send_attachment(text(&c, "body")?, &mime::IMAGE_JPEG, B64.decode(text(&c, "data")?)?, AttachmentConfig::new()).await?;
            json!({ "event": r.event_id })
        }
        "get_file" => {
            retry(&u).await;
            let m = u.seen.lock().unwrap().iter().find(|e| e.body.as_deref() == c["body"].as_str()).and_then(|e| e.media.clone()).context("no such file")?;
            json!({ "data": B64.encode(u.client.media().get_media_content(&m, false).await?) })
        }
        "messages" => {
            retry(&u).await;
            json!(u.seen.lock().unwrap().iter().filter(|e| room_id.as_ref().is_none_or(|r| *r == e.room))
                .map(|e| json!({ "id": e.id, "sender": e.sender, "body": e.body })).collect::<Vec<_>>())
        }
        // Everything the server will give this user, decrypted where possible.
        "history" => {
            let mut o = MessagesOptions::backward(); o.limit = 100u32.into();
            json!(room()?.messages(o).await?.chunk.iter().map(|e| {
                let v: Value = serde_json::from_str(e.raw().json().get()).unwrap_or_default();
                json!({ "type": v["type"], "body": v["content"]["body"] })
            }).collect::<Vec<_>>())
        }
        "decrypt" => match decrypt(&room()?, &c["event"]).await {
            Ok(v) => json!({ "body": v["content"]["body"] }),
            Err(e) => json!({ "error": format!("{e:#}") }),
        },
        // Every account has an encrypted key backup, even without a recovery key (D-25).
        "backup" => { u.client.encryption().recovery().enable_backup().await?; json!({}) }
        "backup_done" => { u.client.encryption().backups().wait_for_steady_state().await?; json!({}) }
        // "qr" holds the bytes a camera would read.
        "link_scan" => {
            let qr = QrCodeData::from_bytes(&B64.decode(text(&c, "qr")?)?)?;
            let (tx, mut rx) = watch::channel(Link::default());
            let client = u.client.clone();
            tokio::spawn(async move {
                let oauth = client.oauth();
                let grant = oauth.grant_login_with_qr_code().scan(&qr);
                let mut steps = grant.subscribe_to_progress();
                let t = tx.clone();
                let watcher = tokio::spawn(async move { while let Some(s) = steps.next().await { match s {
                    GrantLoginProgress::EstablishingSecureChannel(QrProgress { check_code }) => t.send_modify(|l| l.check = Some(format!("{:02}", check_code))),
                    GrantLoginProgress::WaitingForAuth { verification_uri, continuation_sender } => t.send_modify(|l| { l.uri = Some(verification_uri.to_string()); l.go_on = Some(continuation_sender) }),
                    _ => {}
                }}});
                let r = grant.await.map_err(|e| e.to_string());
                watcher.abort();
                tx.send_modify(|l| l.end = Some(r));
            });
            let l = rx.wait_for(|l| l.check.is_some() || l.end.is_some()).await?.clone();
            if let Some(Err(e)) = l.end { bail!("{e}") }
            *u.link.lock().unwrap() = Some(rx);
            json!({ "check": l.check })
        }
        "link_address" => {
            let mut rx = u.link.lock().unwrap().clone().context("not linking")?;
            let l = rx.wait_for(|l| l.uri.is_some() || l.end.is_some()).await?.clone();
            if let Some(Err(e)) = l.end { bail!("{e}") }
            json!({ "uri": l.uri })
        }
        "link_finish" => {
            let mut rx = u.link.lock().unwrap().take().context("not linking")?;
            let go_on = rx.borrow().go_on.clone().context("nothing to approve")?;
            if c["approve"].as_bool().unwrap_or(false) { go_on.confirm().await?; } else { go_on.cancel().await?; }
            match rx.wait_for(|l| l.end.is_some()).await?.end.clone() { Some(Err(e)) => bail!("{e}"), _ => json!({}) }
        }
        // Sends numbered messages. The text can be worked out from the label and number, so nothing is missed.
        "send_many" => {
            let (room, label) = (room()?, text(&c, "label")?.to_owned());
            let (from, step, count) = (c["from"].as_u64().unwrap_or(0), c["step"].as_u64().unwrap_or(1), c["count"].as_u64().context("count")?);
            let mut ids = vec![];
            for i in 0..count {
                let n = from + i * step;
                let content = AnyMessageLikeEventContent::RoomMessage(RoomMessageEventContent::text_plain(format!("{label} #{n} নমস্কার, see you at the market at {}:{:02} 🙂", n % 24, n % 60)));
                ids.push(room.send(content).await?.response.event_id);
            }
            json!({ "events": ids })
        }
        "recover" => { u.client.encryption().recovery().recover(text(&c, "key")?).await?; json!({}) }
        "recovery_state" => {
            let own = u.client.encryption().get_own_device().await?;
            json!({ "state": format!("{:?}", u.client.encryption().recovery().state()), "backup": u.client.encryption().backups().are_enabled().await, "signed": own.is_some_and(|d| d.is_cross_signed_by_owner()) })
        }
        // Loads every chat from the server, newest first. Safe to repeat after an interruption.
        "load_history" => {
            let (t, mut found) = (Instant::now(), 0);
            for r in u.client.joined_rooms() {
                u.client.encryption().backups().download_room_keys_for_room(r.room_id()).await?;
                let mut from = None;
                loop {
                    let mut o = MessagesOptions::backward().from(from.as_deref()); o.limit = 500u32.into();
                    let page = r.messages(o).await?;
                    let known: HashMap<OwnedEventId, usize> = u.seen.lock().unwrap().iter().enumerate().map(|(i, e)| (e.id.clone(), i)).collect();
                    for e in &page.chunk {
                        let v: Value = serde_json::from_str(e.raw().json().get())?;
                        if v["type"] != "m.room.message" && v["type"] != "m.room.encrypted" { continue }
                        let (Some(id), Some(sender)) = (e.event_id(), v["sender"].as_str()) else { continue };
                        let (body, media) = read_content(&v);
                        let mut s = u.seen.lock().unwrap();
                        match known.get(&*id).and_then(|i| s.get_mut(*i)) {
                            Some(x) => if x.body.is_none() { x.body = body; x.media = media },
                            None => s.push(Entry { room: r.room_id().to_owned(), id: id.to_owned(), sender: sender.into(), at: now(), raw: v.clone(), body, media }),
                        }
                        found += 1;
                    }
                    match page.end { Some(e) if !page.chunk.is_empty() => from = Some(e), _ => break }
                }
            }
            json!({ "found": found, "ms": t.elapsed().as_millis() as u64 })
        }
        // The library's own way of replacing the key, for comparison.
        "library_replace_key" => json!({ "key": u.client.encryption().recovery().reset_key().await? }),
        "replace_key" => {
            let old_id = account_data(&u.client, "m.secret_storage.default_key").await?["key"].as_str().map(str::to_owned);
            let old_version = new_backup(&u.client).await?;
            let key = u.client.encryption().recovery().reset_key().await?; // also stores the new backup key
            let id = account_data(&u.client, "m.secret_storage.default_key").await?["key"].as_str().context("key id")?.to_owned();
            // A stand-by device needs a new key too, and must itself be replaced.
            if account_data(&u.client, DEHYDRATION_KEY_SECRET_NAME).await?["encrypted"].is_object() {
                let store = u.client.encryption().secret_storage().open_secret_store(&key).await?;
                let d = u.client.encryption().dehydrated_devices();
                d.stop();
                let k = d.reset_key(&store).await?;
                d.create(None, &k).await?;
                announce(&u.client).await?;
            }
            // The library leaves the old entries in place, and the old key would still open them.
            for s in SECRETS { let v = account_data(&u.client, s).await?; if v.is_null() { continue } set_account_data(&u.client, s, json!({ "encrypted": { &id: v["encrypted"][&id] } })).await?; }
            if let Some(o) = old_id { set_account_data(&u.client, &format!("m.secret_storage.key.{o}"), json!({})).await?; }
            delete_backup(&u.client, old_version).await?;
            json!({ "key": key })
        }
        "turn_off" => {
            clear_secrets(&u.client).await?;
            let old_version = new_backup(&u.client).await?;
            delete_backup(&u.client, old_version).await?;
            json!({})
        }
        // The Whisprr service has already set the old copy aside, so the old secrets can go.
        "start_fresh" => {
            let old = account_data(&u.client, "m.secret_storage.default_key").await?["key"].clone();
            if let Some(h) = u.client.encryption().recovery().reset_identity().await? { bail!("the server wants approval: {:?}", h.auth_type()) }
            if !u.client.encryption().backups().are_enabled().await { u.client.encryption().recovery().enable_backup().await?; }
            clear_secrets(&u.client).await?;
            if let Some(o) = old.as_str() { set_account_data(&u.client, &format!("m.secret_storage.key.{o}"), json!({})).await?; }
            json!({})
        }
        // Opens a copy kept by the Whisprr service, and adds its keys to this phone.
        "restore_old" => {
            let mut keys = vec![];
            let mut fits = 0;
            for copy in c["copies"].as_array().context("copies")? {
                let id = text(copy, "keyId")?;
                let Some(k) = open_with(text(&c, "key")?, id, &copy["key"]) else { continue };
                let Some(b) = unlock(&k, id, "m.megolm_backup.v1", &copy["secret"]) else { continue };
                fits += 1;
                let b = BackupDecryptionKey::from_base64(&b)?;
                let all: get_backup_keys::v3::Response = get_backup_keys::v3::Response::new(serde_json::from_value(copy["rooms"].clone())?);
                for (room, r) in all.rooms { for (session, k) in r.sessions {
                    if let Ok(x) = b.decrypt_session_data(k.deserialize()?.session_data) { keys.push(ExportedRoomKey::from_backed_up_room_key(room.clone(), session, x)); }
                }}
            }
            if fits == 0 { bail!("this recovery key does not open the old copy") }
            // The library's public way in is an encrypted file.
            let file = std::env::temp_dir().join(format!("restore-{}-{}", std::process::id(), now()));
            std::fs::write(&file, encrypt_room_key_export(&keys, "throwaway", 1000)?)?;
            let r = u.client.encryption().import_room_keys(file.clone(), "throwaway").await;
            std::fs::remove_file(&file)?;
            json!({ "keys": r?.imported_count })
        }
        // An attacker with a recovery key and a copy of the server's data: which secrets open?
        "try_key" => {
            let (key, data) = (text(&c, "key")?, c["data"].as_object().context("data")?);
            let (mut opens, mut backup, mut standby) = (vec![], vec![], vec![]);
            for (kind, about) in data {
                let Some(id) = kind.strip_prefix("m.secret_storage.key.") else { continue };
                let Some(k) = open_with(key, id, about) else { continue };
                for s in SECRETS { if let Some(v) = unlock(&k, id, s, &data.get(s).cloned().unwrap_or_default()) {
                    opens.push(s);
                    if s == DEHYDRATION_KEY_SECRET_NAME { standby.push(v.clone()); }
                    if s == "m.megolm_backup.v1" { backup.push(json!(BackupDecryptionKey::from_base64(&v)?.to_backup_info())); }
                }}
            }
            json!({ "opens": opens, "backup": backup, "standby": standby })
        }
        // Opens the stand-by device if there is one, reads the keys it collected, and leaves a new one.
        "standby" => {
            let store = u.client.encryption().secret_storage().open_secret_store(text(&c, "key")?).await?;
            let d = u.client.encryption().dehydrated_devices();
            if !d.is_supported().await? { bail!("the server does not support stand-by devices") }
            let (t, mut events) = (Instant::now(), std::pin::pin!(d.state_stream()));
            // The library's own "start" replaces the device even if reading it failed, which would lose its keys.
            // Turning recovery off leaves an empty entry, which the library cannot read.
            let made = account_data(&u.client, DEHYDRATION_KEY_SECRET_NAME).await?["encrypted"].is_object();
            let saved = if made { store.get_secret(SecretName::from(DEHYDRATION_KEY_SECRET_NAME)).await? } else { None };
            let key = match saved {
                Some(k) => {
                    let k = DehydratedDeviceKey::from_slice(&B64.decode(k.trim_end_matches('=').to_owned() + "=")?)?;
                    d.rehydrate(&k).await?;
                    k
                }
                None => d.reset_key(&store).await?,
            };
            d.create(None, &key).await?;
            if c["announce"].as_bool().unwrap_or(true) { announce(&u.client).await?; }
            let mut keys = Value::Null;
            while let Ok(Some(Ok(e))) = tokio::time::timeout(Duration::from_millis(10), events.next()).await {
                if let matrix_sdk::encryption::dehydrated_devices::DehydratedDeviceEvent::RehydrationCompleted { room_keys_imported, .. } = e { keys = json!(room_keys_imported); }
            }
            json!({ "keys": keys, "ms": t.elapsed().as_millis() as u64 })
        }
        // An attacker with a stand-by key and the device stored on the server.
        "try_standby" => {
            let m = OlmMachine::new(&UserId::parse(text(&c, "user")?)?, "ATTACKER00".into()).await;
            let bytes = B64.decode(text(&c, "secret")?.trim_end_matches('=').to_owned() + "=")?;
            let k = DehydratedDeviceKey::from_slice(&bytes)?;
            let data = Raw::from_json(serde_json::value::to_raw_value(&c["device"])?);
            json!({ "opens": m.dehydrated_devices().rehydrate(&k, text(&c, "standby_id")?.into(), data).await.is_ok() })
        }
        // A new phone asks a linked browser to approve it. Both show the same three numbers.
        "ask_browser" => {
            let me = u.client.user_id().context("user")?.to_owned();
            let id = u.client.encryption().request_user_identity(&me).await?.context("no identity")?;
            let r = id.request_verification().await?;
            for _ in 0..200 { if r.is_ready() { break } tokio::time::sleep(Duration::from_millis(100)).await; }
            let sas = r.start_sas().await?.context("could not start")?;
            for _ in 0..200 { if sas.can_be_presented() { break } tokio::time::sleep(Duration::from_millis(100)).await; }
            let n = sas.decimals().context("no numbers")?;
            *u.sas.lock().unwrap() = Some(sas);
            json!({ "numbers": [n.0, n.1, n.2] })
        }
        "confirm_browser" => {
            let sas = u.sas.lock().unwrap().take().context("not comparing")?;
            sas.confirm().await?;
            for _ in 0..200 { if sas.is_done() || sas.is_cancelled() { break } tokio::time::sleep(Duration::from_millis(100)).await; }
            json!({ "done": sas.is_done() })
        }
        // The security notices this phone would show in a chat.
        "notices" => {
            let changes = room()?.subscribe_to_identity_status_changes().await?;
            futures_util::pin_mut!(changes);
            let found = tokio::time::timeout(Duration::from_secs(3), changes.next()).await.ok().flatten().unwrap_or_default();
            json!(found.iter().map(|x| json!({ "user": x.user_id, "to": format!("{:?}", x.changed_to) })).collect::<Vec<_>>())
        }
        // What a contact's app knows about another person's identity.
        "identity" => {
            let id = u.client.encryption().request_user_identity(&UserId::parse(text(&c, "user")?)?).await?.context("no identity")?;
            json!({ "key": id.master_key().get_first_key().map(|k| k.to_base64()), "verified": id.is_verified() })
        }
        "recovery" => json!({ "key": u.client.encryption().recovery().enable().await? }),
        "members" => json!({ "count": room()?.members(RoomMemberships::JOIN).await?.len() }),
        _ => bail!("unknown command {op}"),
    })
}

#[tokio::main]
async fn main() -> Result<()> {
    tracing_subscriber::fmt().with_env_filter(tracing_subscriber::EnvFilter::new(std::env::var("RUST_LOG").unwrap_or("off".into()))).with_writer(std::io::stderr).init();
    let users: Users = Default::default();
    let mut lines = BufReader::new(tokio::io::stdin()).lines();
    println!("{}", json!({ "ready": true }));
    while let Some(line) = lines.next_line().await? {
        let users = users.clone();
        tokio::spawn(async move {
            let c: Value = serde_json::from_str(&line).unwrap_or_default();
            let id = c["id"].clone();
            println!("{}", match run(users, c).await { Ok(v) => json!({ "id": id, "ok": v }), Err(e) => json!({ "id": id, "error": format!("{e:#}") }) });
        });
    }
    Ok(())
}

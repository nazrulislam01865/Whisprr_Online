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
    encryption::{BackupDownloadStrategy, EncryptionSettings},
    event_handler::RawEvent,
    media::{MediaFormat, MediaRequestParameters},
    room::MessagesOptions,
    ruma::{
        OwnedEventId, OwnedRoomId, RoomId, UserId,
        api::client::room::create_room,
        events::{
            AnyMessageLikeEventContent, AnySyncMessageLikeEvent, AnySyncTimelineEvent,
            room::{
                encrypted::OriginalSyncRoomEncryptedEvent,
                message::{MessageType, RoomMessageEventContent},
            },
        },
        serde::Raw,
    },
};
use matrix_sdk_base::crypto::{CollectStrategy, DecryptionSettings, TrustRequirement};
use serde_json::{Value, json};
use tokio::{io::{AsyncBufReadExt, BufReader}, sync::{RwLock, watch}, task::JoinHandle};

/// One received message. `body` is empty until it can be decrypted.
#[derive(Clone)]
struct Entry { room: OwnedRoomId, id: OwnedEventId, sender: String, at: u64, raw: Value, body: Option<String>, media: Option<MediaRequestParameters> }
struct User { client: Client, seen: Arc<Mutex<Vec<Entry>>>, sync: Mutex<JoinHandle<()>>, link: Mutex<Option<watch::Receiver<Link>>> }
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
    Ok(User { client, seen, sync, link: Default::default() })
}

fn keep_syncing(client: &Client, seconds: u64) -> JoinHandle<()> {
    let (c, settings) = (client.clone(), SyncSettings::default().timeout(Duration::from_secs(seconds)));
    tokio::spawn(async move { loop { if let Err(e) = c.sync(settings.clone()).await { eprintln!("sync: {e}"); tokio::time::sleep(Duration::from_secs(1)).await; } } })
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

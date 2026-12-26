# Operations

## Hosting at launch

The plan assumes Singapore, subject to legal advice (Q-18). Everything runs in containers, defined in version-controlled files, so it can move to another provider or country.

```mermaid
flowchart LR
  I[Users] --> FW[Firewall and gateway]
  subgraph S1[Server 1: main]
    FW --> APP[Synapse, authentication, Whisprr service, push]
  end
  subgraph S2[Server 2: database]
    PG[(PostgreSQL)]
  end
  subgraph S3[Server 3: standby]
    RE[(Database copy)]
    SB[Standby services and monitoring]
  end
  APP --> PG
  PG -->|continuous copy| RE
  PG -->|encrypted backups| OB[(Object storage, second provider)]
  APP --> AT[(Attachment storage)]
```

| Server | Starting size | Reason |
|---|---|---|
| Main | 8 cores, 32 GB | Close to Element's guide of 10 cores and 8 GB for up to 10,000 users (S-24), at an assumed 3,000 daily users |
| Database | 8 cores, 32 GB, at least 300 GB fast storage | Guide suggests 4 cores and 16 GB; allows for a year of messages and overhead |
| Standby | 8 cores, 32 GB | Takes over from either server |

Containers are managed with simple deployment scripts. Kubernetes is not needed at this size.

The [Phase 3 estimate](../03-technical-research/platform-options.md#cost-estimate-for-the-first-year) of roughly $650 to $900 a month still applies. Test environments would add to it while they run.

## Environments

| Environment | Purpose | Data |
|---|---|---|
| Local | Development | Invented |
| Test | Automated tests for each change | Invented, reset often |
| Staging | Final checks on a copy of the live setup | Invented |
| Live | Real users | Real; never copied elsewhere |

## Capacity

Each message goes to several devices. Assuming an average of 5 recipients with 1.5 devices each:

| Measure | First year |
|---|---|
| Messages sent a day | 120,000 |
| Deliveries a day | 900,000 |
| Average deliveries a second | About 10 |
| Peak deliveries a second (10 times average) | About 104 |
| Load test target (twice the peak) | About 208 |

These averages are assumptions. Delivered signals add further traffic, which **prototype PT-06** must measure.

### Server limits

Synapse's normal limits are too low for chat (CR-17, CR-22), and it does not limit QR codes (CR-20). These starting values were used in [PT-01](../06-prototypes/pt-01-encrypted-chat.md) and [PT-02](../06-prototypes/pt-02-qr-linking.md). Confirm them in PT-06.

| Action | Normal limit | Starting value |
|---|---|---|
| Messages per person | 10 at once, then one every 5 seconds | 100 at once, then 5 a second |
| Invitations per person and per chat | 10 at once, then one every 3 seconds | 300 at once, then 50 a second |
| New chats per person | 10 at once, then about one a minute | 50 at once, then one a second |
| QR codes opened from one network address | None | 10 a minute, set at the gateway |

- The invitation value was chosen for testing and is too generous for live use. The Whisprr service must apply its own limits on new contacts and invitations.
- The QR code limit protects a service that holds only about 100 to 200 open codes for all users. Many mobile users share one address, so a limit that is too low would block real people.
- Large groups are filled in batches, because each arrival makes every connected app check the new member's devices. PT-06 sets the batch size.

### Growing

| Step | When | Change |
|---|---|---|
| 1 | Main server regularly above 60% busy | Split Synapse into worker processes, then across servers |
| 2 | Database becomes the limit | Larger database server, and a read copy for reports |
| 3 | Around 100,000 users | Several gateways and Whisprr service copies; automatic database failover |
| 4 | Beyond that | Review the design; database growth is likely to be the main limit |

None of these steps requires changes to installed apps.

## Reliability

| Target | How it is met |
|---|---|
| 99.5% availability, about 3.6 hours of downtime a month | Standby server, health checks, quick rollback |
| Restored within 4 hours | Written and rehearsed switch to standby |
| At most 15 minutes of data lost | Continuous database copy, plus change logs sent to a second provider every 5 minutes |
| Tested restores | Full restore to a separate system every 3 months |

Messages waiting on users' phones are sent again automatically after an outage.

**Old key backups:** a daily job deletes copies set aside for more than 30 days (D-28). A copy past its date is never given out, even if the job fails.

**Deleted data in backups:** backups are kept for 30 days, then destroyed. Data deleted from the live system may therefore remain in encrypted backups for up to 30 days more. The privacy policy must say so.

## Monitoring

| Watched | Alert when |
|---|---|
| Sign-in and SMS | Success falls below 90% on any network, or spending nears the daily cap |
| Messages | 95% delivery time exceeds 2 seconds, or errors rise |
| Notifications | Push failures rise |
| Recovery and linking | Failures exceed normal levels |
| Old key backups | The daily deletion job fails, or a copy is past its date |
| Servers and database | Storage above 70%, database copy falls behind, or certificates near expiry |
| Outside view | Regular test messages between test accounts fail |

Alerts reach the on-call person within 5 minutes. Someone must be named for this role.

Logs are structured, kept for 30 days except network addresses (7 days), and checked automatically for phone numbers, codes and message content. Crash reports are stripped of personal data on the device.

## Building and releasing

1. Every change is reviewed and must pass automated checks: tests, code quality, dependency security and secret scanning.
2. Approved changes go to Test, then Staging.
3. Live releases need a person's approval and can be rolled back.
4. Android releases go out in stages: internal testers, 5%, 25%, then everyone.
5. Database changes are made in steps, so the previous version keeps working.
6. Matrix components are pinned to exact versions, and updated only after the full encryption and login test suites pass. The custom login pages are compared with the new standard pages at every authentication service update.

## Testing

| Type | Covers |
|---|---|
| Unit | Rules, limits and data handling |
| Contract | App code matches the service API |
| End to end | US-01 to US-22 main journeys on Android and web together |
| Encryption | Every device combination, members joining and leaving, lost keys and old app versions. Every release, and every Synapse update, checks that an unsigned device gets no keys and that newcomers cannot read earlier messages. It also checks that no message is lost when two people start writing at the same moment (CR-21), that a replaced recovery key opens nothing on the server (CR-24), and that the stand-by device passes scenarios 14 to 21 of PT-03 (CR-27) |
| Load | 208 deliveries a second, 256-member groups, large histories |
| Accessibility | Automated checks, TalkBack and keyboard-only use |
| Recovery | Server failure, restores and poor networks |
| Real phones | Popular models and all main networks in Bangladesh |

## Secrets

Secrets live in a dedicated secret store or encrypted files, never in the code repository. Each environment has its own. Access is limited, recorded and removed when someone leaves.

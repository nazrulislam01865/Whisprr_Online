# Quality and launch

## Ways of working

- Work in short cycles of about two weeks, each ending with a demonstration.
- Use one repository for the apps, services and documents, so related changes stay together.
- Keep `main` ready to release. Make changes on short-lived branches, reviewed through pull requests.
- Protect `main`: require passing checks and a review. With one engineer, use automated review and a written self-check.
- Record new architecture decisions in the documents, and update requirements when scope changes.

## Definition of ready

Work can start when its requirements and acceptance criteria are clear, its screens are designed (including error and empty states), and anything it depends on is finished.

## Definition of done

1. Acceptance criteria pass on the supported platforms.
2. Automated tests cover the main journey and important failures.
3. The code has been reviewed and all checks pass.
4. It works with slow networks, large text, a screen reader and, on the web, a keyboard.
5. No personal data or message content appears in logs.
6. New text is ready for translation, and Bangla input works.
7. Monitoring exists for anything that can fail on the server.
8. Documents are updated.

Changes to encryption, linking, recovery or sign-in also need a second reviewer and the full encryption test suite.

## Launch checklist

### Product

- [ ] Every *Must* requirement passes
- [ ] No known fault loses messages, exposes data or blocks sign-in
- [ ] Performance, reliability and accessibility targets are met
- [ ] Tested on popular phones and all main networks in Bangladesh

### Security and privacy

- [ ] Independent review finished, with no high-severity findings open
- [ ] Server data inspected to confirm that no readable messages are stored
- [ ] Security incident process rehearsed
- [ ] Secrets changed since development, and access lists reviewed

### Legal and store

- [ ] Lawyer has approved encryption, hosting, age limit, terms and privacy policy
- [ ] Process for requests from authorities is approved
- [ ] Child safety standards and contact are published
- [ ] Account deletion works in the app and on the web
- [ ] Google Play listing, data safety form and developer identity are approved
- [ ] Third-party licences are listed and followed

### Operations

- [ ] Standby switch and full restore succeed within target times
- [ ] Alerts reach the on-call person within 5 minutes
- [ ] SMS works through both providers, with spending limits active
- [ ] Safety reviewers are trained, with a backup named
- [ ] Support address and help pages are ready
- [ ] A release can be rolled back, and this has been tested

## Reasons to pause the rollout

Stop the rollout at once if any of these happens:

- A message is shown to the wrong person, or stored in readable form
- Messages are lost, or cannot be decrypted, beyond isolated cases
- Accounts are taken over because of a fault
- Crash-free sessions fall below 99%
- SMS sign-in success falls below 90% on a main network

## Measuring success

| Measure | Target |
|---|---|
| Accepted messages lost | None |
| Availability | 99.5% a month |
| Sessions without a crash | 99.5% |
| People finishing sign-up | Set after the beta |
| New users sending a message on day one | Set after the beta |
| Users returning after 7 and 30 days | Set after the beta |
| Users who turned on recovery | Set after the beta |

Only counts and technical events are collected, never message content.

# Windows phone push rollout (opt-in)

The Windows package previously ran only the in-app inbox: it disabled the
phone push worker. Windows CI, loopback staging and the default launcher
still do not send phone pushes. Enabling requires an authorized operator and
a separate reviewed release operation.

1. On the canonical Windows host, back up PostgreSQL and apply
   `migrations/20261221_windows_phone_push.sql` as database owner. It installs
   the existing inbox-to-push trigger and only grants runtime table access;
   it does not elevate the application login or rotate existing VAPID keys.
2. Rehearse with disposable accounts and a mocked transport. Do not use
   production subscriptions during staging. Inspect queue age and verify
   there is no already-running independent push worker.
3. Only when approved, enable `windowsPhonePush: true` in the protected
   canonical launcher input (the approved Windows ledger and canonical HTTPS
   origin are also required). Do not copy credentials into logs or tickets.
4. Verify the inbox first; then a consenting Administrations operator may
   verify delivery on their own subscribed test device. Phone delivery still
   depends on browser permissions, a valid subscription, and an online host.
5. To pause device delivery, unset the flag and follow the supported release
   restart procedure. In-app notifications continue. The Windows worker
   discards queued device deliveries older than 15 minutes, not the inbox
   messages, to avoid sending stale backlog when service returns.

Windows sends only a generic lock-screen message; it does not include the notice title, content, or identifier. Open the signed-in inbox for details. The health workshop reports host configuration separately from real device delivery.

No actual device delivery is proven by the automated tests.

# Laptop recovery when the Weave site is down

Use this runbook outside the web app. Do not wait for Release Workshop to
start the first replacement host, and do not use this procedure to bypass
Administrations sign-in. This change adds no public endpoint.

## 1. Recover access without replacing the database

The documented Oracle self-host topology uses external Neon PostgreSQL.
That is a configuration reference, not proof that the production branch
is alive. Locate its actual project, branch, database and endpoint in the
owner's provider console or previously verified Recovery records. Preserve
Oracle boot volumes and backups if any are still available.

On the laptop, use a read-only role granted access to the existing Weave
account table. Keep its connection string in a private host environment
file outside the checkout (owner-only ACL). Do not pass it as a shell
argument, paste it in chat, commit it or send it to build runners.

Verify the endpoint against the fingerprint from a **previously trusted
production record**. If that record is unavailable, independently verify
the project, branch, host, port and database with the owner in the
provider console and record its fingerprint privately. Do not copy a
fingerprint from an unverified candidate and call it production. Pooler
and direct endpoints have different fingerprints, even for one branch.
Use the exact previously verified endpoint or document the provider-side
mapping after independent verification.

With Node.js 22+ and locked dependencies installed on the laptop, place
`WEAVE_RECOVERY_DATABASE_URL` and
`WEAVE_EXPECTED_DATABASE_FINGERPRINT` in the private environment. Run:

```sh
node --env-file=/private/path/to/weave-recovery.env selfhost/laptop-db-preflight.cjs
```

On Windows, use the actual private Windows path (quote it if needed) or
run on the Linux side if that is where Compose will run. No host app
process is required. The tool enforces certificate validation, an exact
endpoint match and a read-only PostgreSQL transaction. It reports only
whether any Weave account is visible, with no records or connection
details. A green result is not finance reconciliation, a backup restore
drill, or availability of production media. A blocked result is not
permission to create an empty production database. If the original data
cannot be reached, locate a verified backup and restore it to an isolated
test target first. Never overwrite the original branch as a diagnostic.

## 2. Stage the laptop without changing public traffic

- Confirm supported Linux/Docker Compose or a suitable Windows Docker/WSL
  setup, sufficient disk and RAM, a stable wired connection if available,
  and power, sleep and restart settings. Keep the app bound to loopback
  until an approved TLS ingress is ready.
- Fetch canonical main and verify its exact **Production Check** and
  security check. Keep the recovery tooling separate from the app release
  if this branch is still under review. Build the exact verified app SHA
  using the existing provider-neutral Docker runtime. Build without
  production secrets. Test with an isolated restored DB and nonproduction
  provider credentials. Do not start a normal app instance against live
  data just to test it: background work may start with the process.
- Recover existing authentication configuration and check access to
  persistent media independently. Compare media backups and known files
  by checksum; a writable empty volume is not proof that media survived.
  Keep private settings out of build logs, and keep outbound jobs and
  payment callbacks from being duplicated. Exercise authenticated
  Administrations sign-in in staging; first production tests must be
  read-only except for separately approved operations.

## 3. Cut over only once the owner is ready

Take a verified database and media backup, confirm only one
write-capable origin will run, and record the old and candidate traffic
targets and rollback conditions. Use the approved TLS gateway or DNS
path, check the exact release SHA and the database-backed readiness
endpoint, then verify ordinary Administrations sign-in and real media.
Restore the normal Release Workshop worker only after it is clear no old
worker will claim queued jobs. Reconcile unfinished jobs before any replay.

Hosting Weave on its laptop ends dependence on Oracle for application
hosting. Full data independence is another move: rehearse and verify
restoring both PostgreSQL and media onto Weave-controlled storage, keep
encrypted backups off the laptop, and authorize the data cutover
separately. Do not combine the outage recovery with that migration.

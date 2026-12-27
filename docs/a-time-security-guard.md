# A Time Security Guard
Security observations are verified independently. A Time opens Security Guard from its workplace directory or `/admin/security-guard`. The service revalidates the caller's current Administrations role and sends no cached report. Appointed Code Workshop operators can also ask Eight “Check security guard” to run the same native read-only report without an external model.

## Operating signal and limits
* Runtime privilege posture: tests five PostgreSQL role attributes only. It is not a full permission or membership audit.
* Stored-session residue: detects a bounded count of unexpired session records matching selected inactive/missing-account or retired-format conditions. It does not imply those sessions have been successfully used.
* Rate-limit pressure: counts active buckets above the configured ten-attempt threshold in the checked scopes. It is not an incident detector; legitimate traffic can trigger throttling.
* Each query is read-only, fixed in source and has transaction-local deadlines. Results contain no account identifiers, credentials, IPs, session tokens or attempt hashes. If tables, grants, row visibility or result shape cannot be verified, the check is explicitly unverified, not clear.

## Response
Do not automatically lock an account, alter grants, repair a database or restart a service on the basis of a signal. Administrations review the relevant activity with the authorized operator; retain evidence without exporting personal records, confirm scope and rehearse an approved corrective change. Use Server & Database Recovery for availability and scoped grants. Keep a separate record of the last verified backup and restore, production TLS/host protection, release approval and security checks.

## Verification
Run `node tests/security-guard-observations.cjs` with the disposable loopback `WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL` for the existing PostgreSQL test service, or a local isolated embedded PostgreSQL module via `WEAVE_TEST_PGLITE_MODULE`. Never point this fixture at production. It checks admin access, synthetic signals, row-level visibility, missing permissions, read-only transactions and no credential disclosure. The guard is not a substitute for incident monitoring or a security certification.

### Optional scheduled inbox watch
The internal watch is disabled by default. After the operator has verified the schema and grants, the owner may separately approve enabling `windowsSecurityGuardWatch:true` in the protected canonical Windows launcher configuration. It observes every five minutes, with at most one overlapping-free scan per process, and only writes an active Administrations inbox alert on a verified attention or recovery transition. Repeated attention, stale observations, and unavailable data do not generate duplicate alerts or false recoveries. An inbox insert and its state transition are atomic; no raw identifiers, hashes, credentials or detailed observations enter the notification. Phone push remains a separately configured delivery path.

The additive owner migration `migrations/20261227_security_guard_monitor.sql` requires separate rehearsal and approval. Run `scripts/security-guard-monitor-preflight.sql` under the exact application role in a read-only transaction, and require every flag to be true before enabling the watch. The watch never applies DDL, changes accounts, releases funds, restarts or deploys. The page distinguishes disabled, unverified, partial, stale and recent recorded observation. A recent observation is within the last fifteen minutes, not continuous surveillance or proof of phone delivery.

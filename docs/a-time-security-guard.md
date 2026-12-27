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

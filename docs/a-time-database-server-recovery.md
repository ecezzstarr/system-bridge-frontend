# A Time database and server recovery

## Start with the failure you can verify

If A Time opens, use **Recovery Cockpit** for database compatibility and the **Release Workshop** for the approved package, active release and verified rollback. A ready application or a successful sign-in does not prove a new module's tables, columns or app-role permissions are installed.

If the app cannot open, sign in to the company-owned Windows laptop, open a terminal in a retained verified release folder, and run the included read-only probe:

```powershell
.\node.exe .\recovery-status.cjs
```

A verified package containing this tool is required the first time. Keep it alongside the existing rollback package so it remains available when the web app is down. It contacts only the local Weave readiness endpoint and the canonical company HTTPS readiness endpoint. It does not follow redirects, read settings, restart services, touch data, or switch releases. It prints a JSON report with the time, release identifiers, and only the published database/account/media flags.

| Probe result | Action |
| --- | --- |
| Laptop app unverified | Use the established Windows recovery procedure to check the current launcher. Do not start a second writer. |
| Laptop dependency blocked | Keep the current package pinned. Diagnose the indicated database, account, or media dependency; use the database-origin recovery procedure rather than repeatedly restarting the app. |
| Public route unverified | If local is ready, check canonical HTTPS/tunnel routing. A public brochure or maintenance redirect is not a healthy application. |
| Release mismatch | Verify the source of the public response and the laptop's pinned package before touching either. |
| Public dependency blocked | Compare both results again and inspect public routing. Do not record a verified release on conflicting evidence. |
| Paths ready | Local and public matched at the time of the check. Still verify compatibility and the operation being repaired. |

## Rehearse the exact change

1. Record the approved source SHA and old healthy package. Verify fresh database and media backups and retain the previous package.
2. Restore or initialize a **disposable, isolated** PostgreSQL rehearsal using reviewed owner inputs. A schema-only snapshot is appropriate for reproducing missing relations and permissions without copying customer data. Do not run a helper that requires the live PostgreSQL port to be idle on the production host.
3. Apply only reviewed additive migrations, as the database owner in the rehearsal database. Keep the application's privileges narrow; never give it schema-creation rights or expose database credentials in the Workshop.
4. Exercise the affected routes as the restricted app role with synthetic users. For example: one prepaid purchase and replay, one provider inbox notice, a job handoff from the correct role, or the exact native Flame flow. Check unrelated flows stayed functional. A successful SQL import or catalogue check is not a functional rehearsal.
5. Document evidence with the exact source and migration set. Reject unknown results, unexpected row changes, or permission errors. Do not run every historical migration indiscriminately.

## Verify through the existing Release Workshop

Pin the exact canonical-main Windows artifact only after required checks pass. Verify the artifact's digest and inventory. If owner work is needed, use the planned maintenance window so newly installed triggers do not silently change the old app. A Windows package rollback does not reverse a database migration. Keep one live writer and follow the established cutover procedure; the Workshop does not execute host commands.

Verify both endpoints report the approved exact SHA, all readiness checks pass, and affected authenticated entry points work. Record the result in the Workshop. If checks fail, leave the release unverified and restore the recorded previously healthy app via the existing process. Do not automatically undo a database change.

See [Windows Release Workshop](./sovereign-release-workshop.md) for package approval and rollback, and [hosting continuity](./work-github-oracle-release-pipeline.md) for existing operational controls. Phone push rollout and activating a private Flame candidate require separate approval and are not part of database recovery.

## Offline review evidence for work alerts

The trusted checkout includes two opt-in, operator-run checks. Neither one applies SQL or deploys code:

- `selfhost/schema-rehearsal/validate-rehearsal-manifest.cjs` verifies the approved manifest SHA, schema-only snapshot hash, source commit, and migration hashes against exact Git blobs. Its order of arguments is checkout, manifest file, the independently approved manifest SHA-256, and reviewed schema-only snapshot. Manifest version 1 specifies `commit`, `database`, `port`, `snapshotSha256`, and an ordered `migrations` array of `{path,sha256}`. It accepts only disposable rehearsal names and ports. Asset integrity is not a migration review or proof that a dump has no data.
- `selfhost/schema-rehearsal/restricted-role-preflight.sql` is an additional catalogue check **after** the owner prepares a disposable schema. It refuses a non-loopback connection, a non-rehearsal target, an owner/login switch, or an elevated runtime role, and checks the narrow work-alert eligibility and notification grants. It cannot prove a work transition, alert delivery, correct balance, or release readiness.

Use the authenticated Recovery Cockpit on rehearsal to inspect the other feature prerequisites; then run the synthetic functional checks above. A failed result is evidence to investigate, not authority to run arbitrary database or host commands.


## Native Flame and generated File Folder plans on restricted PostgreSQL

`migrations/20261222_native_flame_formation_owner_schema.sql` is the narrow, owner-managed provisioning for Echo history and work proposals, Eight and River conversations, prepaid allowance records and saved generated formations. It deliberately does not backfill or credit allowances, change customer data, grant app ownership, or repair financial history. The installed-schema guards in the entry points avoid running owner-only CREATE/ALTER/CREATE INDEX on an already provisioned schema. A missing relation or column remains a compatibility failure. The app role still requires its actual scoped DML grants.

In a separate PostgreSQL 17.12 schema-only restore, the owner migration was applied twice, and the restricted role with no schema CREATE successfully wrote synthetic Echo/Eight/River history, a scoped Echo work request and receipt, a prepaid allowance movement, and two distinct conceptual formation copies. The app-role test transaction was rolled back. Provider/withdrawal/ledger reconciliation, physical job alerts, Customer Door settlement, Legion lifecycle, private training and other workshop schema prerequisites remain separate release checks. Never install this package solely because these narrower checks pass: rehearse the exact whole deployment on the actual schema baseline, preserve legacy records and backups, and verify the approved production release separately.


### Receipt and provider notice provisioning

Rehearse `migrations/20261222_receipt_owner_schema.sql` as the database owner on an isolated restore, together with `20261221_flame_provider_purchase_notices.sql` and the required narrow notification and purchase grants. The receipt runtime catalog guard skips owner DDL only if all twelve columns exist; account-owned reads and writes must still pass actual restricted-role tests. The owner migration does not populate historical receipts, create wallet balances, grant schema CREATE, or approve payments. Test receipt isolation and durable provider-notice retries, then separately resolve withdrawal, ledger, deposit and other operational prerequisites before authorizing release.


### Compatibility bundle: owner-only rehearsal, then checked release

The application must stay restricted. These schema migrations are additive to the existing source-defined workflows. Rehearse them in this order on a verified isolated restore, using the actual app role, then check the complete candidate and secure the appropriate owner approval before a production maintenance cutover:

1. Native Flame and generated formation schema, receipt schema and provider purchase notice migration.
2. `20261222_financial_opening_owner_schema.sql`: reconcile only an existing unique, exact negative entry-loan balance evidenced by the original successful issue/code-use audit and recorded principal; refuse positive, unmatched, ambiguous or legacy transaction history. Record existing debt with balance_before unknown, never reset or move wallet funds, synthesize a missing ticket/loan, or treat approval as payment. It tightens wallet private-key read privilege, so deploy only with the reviewed explicit wallet projections.
3. `20261222_future_entry_owner_schema.sql`: add ticket fields and the future loan request relation. New approved entry-loan registration writes its debt ledger in the same account transaction. Missing historical records remain missing.
4. `20261222_operational_owner_schema.sql` for Client store, Legion and Customer Door prerequisites; then existing work-alert prerequisites and transitions. Normalization remains in authorized runtime behavior, not historical owner backfill.
5. `20261222_training_transport_owner_schema.sql` for the paired private transport and expiry lifecycle. No device is paired, trained or activated by this SQL.

The runtime must skip owner DDL with the installed relations/columns and necessary index checks. Withdrawal reservations and receipts commit together with the primary wallet locked; approval records one internal debit and a ledger record but does not establish external payout. Pending reservations prevent over-spending through Customer Door and Sunshine; approved requests are already debited. The direct owner migration is not a substitute for verification of other operational, notification and financial routes. Never run historical bulk schema or grant app CREATE/ownership. A green metadata check is NOT evidence of full workflow or live release readiness.

Before installation, take a fresh full DB and media backup, verify restore, confirm exact current candidate checksum/inventory and rehearsal with the restricted app role, and obtain explicit owner authorization. Keep the existing service and rollback package until verification. Private model training remains separate from rollout.

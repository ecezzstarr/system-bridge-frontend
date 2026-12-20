# Hope — Bridging and Carrier initiation

## Operating sequence

1. A Time publishes a public social profile, platform, username, occupation and a fixed ₦1,000 / ₦5,000 / ₦10,000 job price.
2. A normal active Bridger may pick up the job at `/bridger/bridging` without purchasing a Prospect Market package or Lifestyle access. One worker can claim a job.
3. The Bridger records the willing prospect's reply and agreed handoff channel. Sending an unanswered message is not completion.
4. Administrations verifies the connection at `/admin/bridging`. This records the exact NGN amount as earned and due, and initiates Carrier in the same database transaction. Payment does not depend on a File Folder sale, even if the prospect later declines.
5. An eligible Bridger with both approved Mandate and active ordinary Regional Manager appointments claims the Carrier case. The Mandate uses their existing Bridge AI purchase path and records the commercial handoff.
6. An approved Attorney Bridger (existing department key `lawyer`) takes the next stage, records the agreed terms and the agreed email or international phone used for purchase.
7. An approved Forensics Bridger, distinct from the Mandate and Attorney, examines the existing purchase/deposit at `/weave/carrier/bridging`. It must already be confirmed/approved by the existing purchase verification flow, attributed to this Mandate, confirmed after the verified connection, match the agreed purchaser contact and have an issued File Folder. The case then closes as confirmed. Duplicate purchase references and File Numbers are rejected.

This is an operational case workflow, not a new sale engine. Existing File Folder tiers, TRX payment, activation, commission percentages, Arena, food Carrier and other existing tools are unchanged.

## Payment and operational boundaries

Bridging payment is a fixed NGN company obligation. Administrations records the actual external company transfer and its unique reference after sending the full amount. The record does not initiate a bank transfer, convert NGN to System Switch, or pretend that an untransferred payment was received. There is no new automatic payout integration or change to treasury permissions. A paid record may be audited against the actual transfer.

Profiles are manually selected by Administrations. No scraping or automated messaging is introduced. Workers must establish willing contact; the prospect can decline. Administration can return incomplete evidence, release an unfinished claim or unavailable appointment holder, or close a withdrawn case without erasing an earned payment. Notes and assignment transitions are recorded in the audit table.

## Persistence and authorization

Migration: `migrations/20261220_hope_bridging_carrier.sql`. Runtime initialization uses the same idempotent SQL in `lib/hope-bridging-schema.ts` and a cached promise. Job mutations are transactional, use the existing authentication layer, lock the job row, and recheck current approved appointments inside the transaction. Only the assigned Bridger and relevant approved case holders can act; administrators cannot substitute for commercial position holders. Private connection details are not shown to unassigned workers.

Regression: `node tests/hope-bridging-carrier.cjs` (service-level transaction double; does not exercise PostgreSQL itself). Run on a disposable PostgreSQL environment before production rollout, including simultaneous claims, actual payment recording and verified purchase linkage.

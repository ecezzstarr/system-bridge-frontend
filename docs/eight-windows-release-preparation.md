# Eight: bounded Windows package preparation (uncommissioned)

This source-only candidate fills one specific gap between the existing Release
Workshop's approved Windows artifact and the existing local supervisor. It is
not a new remote-access path, autonomous release, reboot or code execution
permission. Existing A Time approval, backup, rehearsal, one-writer protection,
cutover handoff, rollback and final live verification are unchanged.

## What the worker does

After independent owner-local review and installation, the normal Windows
release operator can arm **package preparation only** for a single exact
approved queued Windows release. The PowerShell wrapper checks the locally
pinned plan, protected account/SYSTEM-only directories, pinned existing Node
and PostgreSQL client and stager hashes, expiry, stable AC/known battery at
least 40%, fixed local disk with at least 2 GB free, exact previous release
ready on fixed loopback and public HTTPS, and the existing exact queued
Administrations approval using an aggregate read-only local database query.

The dependency-free Node core verifies the exact archive byte length and
SHA-256, checks bounded ordinary ZIP structure/CRC and the exact build SHA,
rejects unsafe Windows paths, aliases, links and unlisted entries, and
verifies every file size and SHA-256 against the inventory and rechecks the persisted file bytes before writing the receipt. It creates a
one-use local start marker and extracts to a new private temporary directory;
only after all entries pass does it publish the candidate directory and
write the supervisor-compatible receipt. A completed or interrupted stage
is never overwritten or repeated automatically; an existing marker blocks before reopening the archive. Failure can leave a private
partial stage and marker for review. No archive file is executed.

The receipt says package staging only. It is not an assertion of backup,
rehearsal, database health on the new application, cutover, or live release.
If approval is changed/cancelled while staging, the staged bytes remain inert;
the existing authenticated Release Workshop must recheck approval and exact
main before any cutover.

## Commissioning and one exact stage

Do not commission or run this from a downloaded candidate. Independently
review both worker scripts and verify their source digests first; require the
checked Windows CI parser/synthetic guards and isolated Windows rehearsal
before local commissioning. The candidate Windows workflow runs the new
synthetic Node suite and PowerShell test step on a Windows runner.
No installer, automatic startup task, new listener, service or GitHub
credential is introduced by this patch.

1. In the existing authenticated A Time Release Workshop, authorize one
   exact verified Windows package (existing `RELEASE` authorization). It
   must be a **queued**, not running, job and include the official artifact
   digest. Record the job identity, target and previous SHA, workflow and
   artifact ID from that approval and exact official artifact metadata.
2. Local operator: use the existing reviewed installation directly under
   the normal account's LocalAppData. Create the fixed
   `eight-release-preparation` directory and exact
   `release-checkpoint-<first seven target hex>` directory, protected ACLs
   allowing only that owner account and SYSTEM. Independently put the reviewed
   worker scripts in the former directory. The previous release directory
   must also have the required private ACL and reviewed pinned portable Node;
   no elevated account. If any check fails, do not relax protections.
3. Supply the exact already-approved archive once to the private target
   stage as `artifact-<artifactId>-connector.zip`. Do not fetch a different
   build or reuse an old receipt. The source currently has **no authorized
   server-to-Windows ZIP transport**: the GitHub helper exposes exact checked
   metadata/build information but no artifact download to a paired Windows
   worker. Local delivery remains required. The stager never downloads and
   receives no credential or URL.
4. Privately write `approved-package-stage-plan.json` in that stage with
   exactly these fields (no paths, commands, tokens, or other input):

   | Field | Source |
   |---|---|
   | jobId | exact existing queued approval UUID |
   | targetSha / previousSha | exact 40-hex approved and serving commits |
   | workflowRun / artifactId | exact positive integer package identifiers |
   | archiveBytes / archiveSha256 | exact official size and 64-hex digest, without prefix |
   | manifestFiles | exact verified candidate inventory file count (excluding candidate-files.json) |
   | nodeSha256 / psqlSha256 | independently verified existing local binaries |
   | stagerSha256 | reviewed installed staging script digest |
   | expiresAtUnix | integer UTC Unix seconds less than or equal to 24 hours ahead |

   Review and pin the complete plan file SHA-256. Once separately authorized,
   from the normal operator account run the reviewed preparation wrapper
   with `-BaseDirectory`, `-TargetSha`, `-PlanSha256`, and exact confirmation
   `PREPARE PACKAGE <lowercase plan-sha256>`. The installed stager is fixed at
   `eight-release-preparation/windows-release-stager.cjs`; no arbitrary
   executable or shell command can be supplied. The wrapper reads a specific
   existing database role locally and does not print credentials.
5. Verify `verified-package.json` in the stage. Its compatible fields are
   releaseSha, workflowRun, artifactId, archiveBytes, archiveSha256 and
   manifestFiles; it additionally states jobId, previousSha and stageOnly.
   The receipt is local only and does not certify a deployment in A Time.
   Review any failed/interrupted attempt without blindly removing markers.
6. **Separate** existing reviewed Windows supervisor commissioning: obtain
   fresh authenticated encrypted backup, independently reviewed and pinned
   local rehearsal and cutover scripts, and separate existing supervisor
   plan authorization. A locally armed supervisor can execute the exact
   isolated rehearsal; it cannot proceed to cutover without its existing
   verified evidence, power and running-approval checks. Neither this stager
   nor its receipt relaxes them. Actual laptop run, supervised rehearsal and
   release require separate review and operator authorization.

## Next independent development stage

When the owner has approved the design, consider a narrowly scoped
authenticated artifact transport from the existing release-security boundary:
only the appointed worker, exact queued owner-approved job ID, exact run,
artifact ID, digest and expiry; one bounded transfer/resume with verified final
size/hash, durable receipt and replay refusal. No arbitrary URL, file path,
GitHub token to worker, generic remote shell or commands. It must safely
handle interrupted transfers, explicit retry, cancellation, and a changed
main/approval. Before that transport, Eight cannot stage a new remote ZIP
when the management connection is disconnected. No external or AI provider is
needed.

## Testing

`node --test tests/windows-release-stager.cjs` uses disposable fixtures.
Optionally set WEAVE_STAGE_TEST_ARCHIVE to the exact already verified #666
archive for the full isolated staging regression (the test checks exact SHA,
size, inventory count and replay refusal before cleaning its temporary folder).
Tests exercise both ordinary and descriptor ZIPs, malformed input, bad
identity/inventory/CRC, alias/path attacks, wrong/stale approval plans, and
successful one-shot staging with truthful receipt. Running the tests does not
invoke PowerShell, connect to the production laptop, query its ledger or
execute the actual package. Windows wrapper runtime/ACL/power/login and
rehearsal integration still need the separate isolated Windows verification.

The proposed Windows job also runs `./tests/windows-release-preparation.ps1`
under pwsh. It parses the wrapper and imports only named testable functions
(not top-level host logic), exercises synthetic ACLs and local digests in a
disposable temporary directory, unsafe power cases, exact queued query shape
and scalar result refusal, and mismatched stage receipts. This checks the
guard code without contacting a database or executing a candidate. It still
does not prove host commissioning; the root cloud environment cannot run
pwsh, so this check is pending official Windows CI.

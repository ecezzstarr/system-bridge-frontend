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

## Follow-up: fixed artifact delivery candidate

After separate review/installation, supply the optional `-DownloadSha256`
for the independently reviewed artifact worker placed next to the stager.
Confirm `PREPARE AND FETCH PACKAGE <plan-sha256> <download-script-sha256>`.
The original no-download plan and confirmation still work. The wrapper
checks the existing queued exact approval, private ACL, pinned code and
binary digests, AC/40%, disk, and exact previous live readiness before
downloading and again before staging. No new remote authority or listener.

The fixed artifact worker checks current public GitHub main, exact artifact
ID, workflow/run/name, byte count/digest, completed successful workflow and
expiry. It tries anonymous public metadata and ZIP access first. Only when
ZIP authentication is required may the normal account supply an optional
repository-scoped Actions-read-only credential explicitly provisioned as
DPAPI-encrypted `eight-release-preparation/windows-artifact-read-token.dpapi`.
No credential discovery, copying from other processes or broad promotion
credential. No credential is forwarded to the signed GitHub blob redirect;
unknown destinations are refused. Exact bounded streaming, disk rehash and
atomic no-overwrite publication; an interrupted attempt leaves a local
marker and partial file, no automatic replay. A completed exact archive is
reused without network. No archive execution.

This is only acquisition and preparation. Existing local supervisor already
executes the reviewed rehearsal and cutover scripts when separately armed,
with fresh authenticated encrypted backup, existing A Time running ledger,
one writer, power checks, rollback and live verification. That existing
operator workflow, local plan and backup commissioning remain necessary.
No new standalone release capability is claimed. Windows CI and isolated
host rehearsal are required; verify the official redirect shape during
authorized commissioning, do not relax the allowlist. No real token or
artifact transfer was used in synthetic tests. Run
`node --test tests/windows-release-artifact.cjs`; existing Windows parser
and synthetic guard script also checks the fixed downloader invocation.

## One-job driver (uncommissioned)

A separate `windows-release-driver.ps1` can drive the existing reviewed
preparation worker and then the existing supervisor without a human typing
the command at each stage. The read-only paired resident worker and its
installer are unchanged. The driver is neither a new remote endpoint nor a
scheduler installation. A separate local commissioning must put reviewed,
pinned preparation, downloader, supervisor and driver scripts in the
owner-only worker directory. The exact stage still needs the existing
preparation and supervisor plans, fresh encrypted backup with separate
recovery vault, and the existing host-specific reviewed scripts for rehearsal
and cutover. They cannot be sourced from the repository or invented. Only
the independently commissioned battery-40-runtime-v1 mode is supported.

The owner-private stage file `approved-eight-release-driver-plan.json`
contains exactly jobId, targetSha, previousSha, preparationPlanSha256,
supervisorPlanSha256, preparationScriptSha256, supervisorScriptSha256,
downloadScriptSha256, powershellSha256, expiresAtUnix. It pins two existing
plans and all fixed command entry points for one exact release job. No
remote paths or commands. The review-time local invocation supplies the
base installation, target SHA, exact driver-plan SHA and phrase
`RUN PINNED APP RELEASE <driver-plan-sha256>`. This is a one-job invocation,
not authority to enroll the driver or provision future plans. Approval
expiry is bounded; supervision waits at most 120 minutes, capped to the
remaining window. The existing supervisor owns rollback and cannot be
forcibly killed when its forward work has started.

The driver reads the exact queued ledger using the existing local role in
read-only mode; checks private paths, independently pinned scripts, 40%
AC, fresh backup ciphertext and same artifact identity; prevents automatic
replay; executes preparation (if needed), checks the exact receipt and
rechecks the queued ledger before entering the supervisor. The supervisor
then runs the checked rehearsal and waits for the existing authenticated
A Time BEGIN CUTOVER. Only when that separate authorization and all
supervisor safety checks pass does it invoke the reviewed cutover script.
Records are local stage-only receipts and exact public/local readiness.
A ready app still requires final A Time VERIFY; a timeout or failed
cutover is not success. No change of approval or financial state.

The remaining blocker to fully autonomous future release is the absence of
a repo-managed independently reviewed fresh-backup and host-specific
rehearsal/cutover provisioning path, and a safe enrolled plan creator. This
candidate intentionally does not create them nor install a task. Windows
CI parser/synthetic test, isolated Windows preparation/rehearsal/rollback
and owner commissioning gates are required. No production execution.

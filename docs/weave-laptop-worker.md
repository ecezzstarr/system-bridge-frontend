# Company laptop connection and setup

The Infrastructure Workshop and Weave-owned server workshop now include a
Windows laptop connection. It is separate from the existing Linux production
PowerShell sentinel. No global host-control secret is needed for laptop pairing.
The appointed Weave-owned Windows origin remains the production host; pairing does not replace it.

## Connect locally once

1. Deploy the reviewed application release containing this feature. Open
   `/admin/infrastructure` or `/admin/sovereign-server` as an appointed workshop
   Administration operator.
2. Download `weave-laptop-worker.ps1` from the connection panel. Review it and
   compare its SHA-256 with the displayed digest if checking the download.
   Respect the laptop's existing script execution/signing policy. This feature
   does not disable that policy or bypass Windows permission prompts.
3. In a local PowerShell window, from the download directory, run:

   ```powershell
   powershell -NoProfile -File .\weave-laptop-worker.ps1 -Pair -AllowSetup
   ```

   Start that window as Windows Administrator if Linux installation is needed.
   Omit `-AllowSetup` for checks only. The switch authorizes only the fixed WSL /
   Ubuntu and Docker Engine setup operations for that worker run.
4. In Weave, name the laptop, type `CONNECT LAPTOP` and create a connection code.
   It expires in ten minutes, works once and replaces earlier unused codes from
   that operator. Paste it into the worker's masked local prompt after typing
   `CONNECT` there. Do not send the code through chat, email or a URL.
5. Keep the worker window running. Select the connected laptop in Weave and run
   `CHECK LAPTOP`. The page refreshes reports and history every fifteen seconds
   while visible. Closing the window or Ctrl+C stops new polling.

The device credential lasts thirty days. Its server copy is hashed. Its local
copy is a Windows DPAPI-protected credential in
`%LOCALAPPDATA%\Weave\LaptopWorker\connection.xml`, under a directory limited to
that Windows account and SYSTEM. Reconnect from the same Windows account using
the command without `-Pair`. A new local account needs a new pairing. A failed
pairing response may consume the code; issue a fresh one and revoke any unused
device record rather than retrying an old code.

## Installation sequence

- **Install Linux:** the worker must have local `-AllowSetup` permission and
  Windows Administrator rights. The website queues only the fixed command
  `wsl.exe --install --distribution Ubuntu --no-launch`. It does not accept
  executable names, arguments or shell text from a browser.
- **Local restart/account setup:** Windows may need a restart. The worker never
  restarts it automatically. Launch Ubuntu locally and finish its user/account
  setup, then restart the laptop worker without `-Pair`.
- **Install Docker:** the worker runs a fixed local script as root in that
  Ubuntu distribution. It installs Docker Engine and Compose using Docker's
  official Ubuntu repository and starts the local Docker service. It refuses
  conflicting container packages rather than uninstalling them. It does not
  create containers, expose a Docker TCP socket, transfer company data or change
  production routing. Review the installation locally if an operation fails.

Sources for the fixed setup commands:

- [Microsoft WSL commands](https://learn.microsoft.com/en-us/windows/wsl/basic-commands)
- [Docker Engine installation on Ubuntu](https://docs.docker.com/engine/install/ubuntu/)

The worker has no automatic startup task. Initial local installation, Windows
approval, reboot and Ubuntu account setup cannot be performed by the website
alone. After that local connection, supported checks and installation requests
can be initiated and tracked from Administrations, including on a phone.

## Operation receipts and revocation

Each queued request expires after ten minutes if unclaimed. A device can have
only one queued/running operation. Claiming creates a separate one-use lease;
only the same device and lease can submit its result. A repeated identical
receipt is idempotent. Running jobs expire to `indeterminate` after thirty
minutes and are never automatically requeued. Native setup times out after
twenty minutes. Inspect local package/WSL state before retrying an interrupted
or timed-out operation.

**Disconnect laptop** revokes its credential and cancels pending work. A native
installation already started may finish locally; revocation does not claim to
roll back or forcibly terminate it. Disabled/demoted Administration accounts or
changes to the privileged operator allowlist also stop their device credentials
from authenticating. Issuance, pairing, requests, claims, results and revocation
are recorded in dedicated company audit events. Device grants and lease tokens
are excluded from browser state/history responses. Only booleans and bounded
capacity numbers are accepted as telemetry; command output, personal files,
hostnames, IPs, usernames and credentials are not uploaded.

## Production remains a separate decision

Connected/installed does not mean ready for production. Measure actual Linux
resources, keep a separate staging database and media, verify backups and
recovery, test company workflows and follow
[the existing host-transition procedure](weave-sovereign-server-transition.md).
A laptop sharing limited RAM with Windows may be suitable only for preparation
until real capacity and reliability checks pass. Do not lower readiness gates
or change Oracle traffic merely because the worker reports online.

Validation uses isolated PostgreSQL transactions for pairing races, duplicate
claims, operation scope, receipt replay, expiry and revocation, plus parser and
mocked PowerShell dispatch tests. The tests never install software or contact
production.

## Eight Computer Workshop: origin evidence
Owner rehearses the additive migration `20261223_eight_origin_evidence.sql`
on an isolated restore with restricted weave_app, then separately authorizes
installation. Set private application configuration
`WEAVE_ORIGIN_LAPTOP_DEVICE_ID` to the existing owner-paired Windows device ID
(shown in the workshop owner-paired device field), with exact `WEAVE_RELEASE_SHA`
already set. Do not appoint another production host.
Run the reviewed, digest-checked script locally with `-OriginProbe` (no
setup or administrator permissions necessary). The appointing administrator
opens Computer Workshop, selects the paired device, chooses Check Weave origin,
and types CHECK WEAVE ORIGIN. Ask Eight “Check computer status”.
The fixed probe returns the loopback and canonical HTTPS status, exact observed
SHA and three readiness booleans; no raw logs or credentials. Device-authenticated,
90-second lease, current pinned release and fresh heartbeat/120-second receipt
required. Unknown, blocked, stale, missing, or different releases cannot certify
readiness. Canonical HTTPS must be available to poll and report; a complete
outage cannot send the receipt. This is not cryptographic host attestation,
backup, database migration, or release approval. Existing Release Workshop
and CI gates are retained; no arbitrary shell or autonomous live edits.
Next bounded step: owner-appointed disposable worktree, exact source SHA,
approved file-scoped diff, fixed allowlisted test command with isolated credentials
and no production paths. Return actual test receipt; separately review and approve
merge and release.

## Independent Eight resident connection

The existing interactive runner stops after a temporary exchange error. A
reviewed **resident** worker uses the same authenticated pairing and fixed
read-only operations, and reconnects after temporary network loss without
ChatGPT. It uses a lightweight Windows-only snapshot, retries at 5, 10, 20,
40 and at most 60 seconds, and stops on revoked/expired authorization or
permanent protocol refusal. A pending result is retained in memory and the
identical receipt is sent before any further polling. An expired or refused
lease is not success; the original job is not retried/requeued. After a
process crash, the server's existing expiry records the missing result.

1. Verify the worker digest in the existing Computer Workshop. Pair locally
   under the normal Windows account as above. Stop other laptop workers first.
2. Run the reviewed worker with `-OriginProbe -Resident` (no `-Pair`, setup,
   training, source rehearsal or elevation). It is an independent connection,
   not a remote desktop, general command shell or permission to release.
3. Optionally review the separately downloaded `install-eight-resident.ps1`.
   From a normal PowerShell session, pass the exact downloaded worker path and
   the SHA-256 shown by the Workshop. Type the local confirmation when asked:

   ```powershell
   powershell -NoProfile -File .\install-eight-resident.ps1 -WorkerPath .\weave-laptop-worker.ps1 -ExpectedWorkerSha256 '<reviewed SHA-256>'
   ```

   If the reviewed laptop uses PowerShell 7 instead of Windows PowerShell, run
   the installer from that exact Microsoft-signed PowerShell 7 executable and
   include the **independently reviewed SHA-256 of that executable**:

   ```powershell
   & '<reviewed local PowerShell 7 executable path>' -NoProfile -File .\install-eight-resident.ps1 -WorkerPath .\weave-laptop-worker.ps1 -ExpectedWorkerSha256 '<reviewed worker SHA-256>' -ExpectedPowerShellSha256 '<reviewed PowerShell 7 SHA-256>'
   ```

   The installer does not change script policy, install an interpreter or switch
   to Windows PowerShell if PowerShell 7 was explicitly used. It rejects a
   temporary process policy override, unsupported local policy, unsigned
   interpreter, or digest mismatch before registering a task.

   This creates a named limited Windows scheduled task for this signed-in
   account, not a system service, startup before login, firewall change, or
   stored Windows password. The task verifies both the pinned interpreter and worker on launch; a changed interpreter needs fresh local review. It does not silently replace an existing task.
   It refuses existing installations. Stop it from Task Scheduler or revoke
   the laptop in Computer Workshop; revocation stops authorized exchange on
   the next request. Registering a task does not prove that it is connected.
4. From a phone, verify the **fresh** resident heartbeat, then request existing
   CHECK LAPTOP or CHECK WEAVE ORIGIN operations. A stale/offline status is
   explicit. The local worker cannot repair ChatGPT's own client connection,
   run setup, restart the computer, apply arbitrary commands, modify wallet
   records or deploy. Source and release work retain the existing exact owner
   approval and rehearsal gates.

If the physical laptop loses power, Windows is signed out, or both internet
paths are unavailable, no remote website can reach it. Its existing Weave
recovery tasks remain separate. Complete local enrollment and verify fresh
heartbeats before depending on this mechanism away from home.

## Locally armed release supervision (separate from the resident worker)

The existing Release Workshop needs an exact checked package, backup, isolated
rehearsal, operator handoff and locally verified cutover. The separately
reviewed `selfhost/windows-release-supervisor.ps1` is for a local operator to
continue an already staged app-only release without an active ChatGPT session.
It is **not** an automatic build, downloader, migration tool, or permission to
run server-supplied shell commands. The operator prepares the existing
account-only release stage, independently reviews its two fixed local app-only
scripts and prepares a JSON plan named `approved-app-release-plan.json` in
that stage. Its fields are:

- `targetSha`, `previousSha`: exact 40-character Git revisions.
- `workflowRun`, `artifactId`, `archiveBytes`, `archiveSha256`,
  `manifestFiles`: the existing verified package receipt.
- `rehearsalSha256`, `cutoverSha256`: digests of the staged
  `checked-app-only-rehearsal.ps1` and `checked-app-only-cutover.ps1`.
- `recoveryKeyDirectory`: existing separate DPAPI recovery vault directory
  name, `release-recovery-key-<seven hex>`.
- `rehearsalBackupDirectory`: existing authenticated local backup directory
  under the stage, `rehearsal-backup-YYYYMMDD`.
- `powershellSha256`, `psqlSha256`: reviewed existing local runtime binaries.

Review and locally approve the exact plan hash. Run the supervisor independently
in the owner's normal Windows session (or a separately owner-approved local
task), with the existing base installation path, exact target, plan hash, and
`ARM APP RELEASE <plan-sha256>` as the approval. There is no new server
endpoint to submit scripts or choose a file path. Only the two exact checked
scripts for that locally armed stage run. It requires current local/public
readiness and safe charging, an authenticated backup, successful isolated
rehearsal, and the exact already-running Release Workshop ledger handoff
before the existing cutover script may run. The ledger is read-only.
One-use local start markers prevent repeated work if the supervisor or a
command is interrupted; inspect recovery evidence before another attempt.
It never verifies A Time's final receipt on behalf of an absent operator;
when local and public readiness match the target, Administrations verifies
the release in the Workshop. Failed or uncertain operations require review.

This requires a single local commissioning session and a deliberately armed
plan for every release. It cannot remotely repair a ChatGPT desktop connector
that was never connected to it. Actual Windows installation and release
rehearsal are separate approval/test steps, not proved by source tests.

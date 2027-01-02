# Eight: Windows origin continuity and a bounded startup retry

This is a local Windows mechanism, independent of a working public Weave
connection or any outside AI. It does **not** install, register, change or
schedule a task, change a Cloudflare configuration, force a network adapter,
reboot Windows, stop a process, migrate a database, or deploy a package.
The resident connection remains read-only. The app release supervisor and
its approvals are separate.

## Evidence, not presumed cause

- The resident reports at most once per minute whether a default route table
  was observed, whether each address family has a default entry, whether the
  table changed recently, and whether AC is connected with battery at least
  30%. This is not a selected/working internet route, carrier signal or data
  balance. Route details and fingerprint stay local. Only the paired owner
  sees these coarse fields; a stale heartbeat is not current evidence.
- Check the appointed origin in the existing Computer Workshop. Eight
  requires four explicit boolean checks: database, accounts, media and File Folder entrances. A missing fourth check is unverified, including old stored worker receipts; a reported false fourth check blocks readiness. It distinguishes an unreadable local app, blocked local dependency, ready app
  with public route failure, different release SHAs, and matching readiness.
  A canonical HTTP 530 response must have Cloudflare's header and bounded
  explicit error 1033 / Cloudflare Tunnel error text to be recorded as
  tunnel unavailability. That is not proof of the root cause.
- The package contains an owner-local diagnostic. In a reviewed Windows
  PowerShell 7 prompt, run:
  ```powershell
  .\windows-network-continuity.ps1
  ```
  This does not write or dispatch. It checks the two fixed readiness URLs, the
  existing app/database listening ports, default route table and power, and
  the existing startup task status. Only if loopback is ready and canonical
  HTTPS reports 1033 does it check one A and one AAAA address for the fixed
  region1.v2.argotunnel.com TCP 7844 endpoint (3.5-second connection bound).
  The local receipt reports per-family reachability classifications, not IP
  addresses, task arguments, or response bodies. DNS/connection failure is
  unverified, not definitive proof of a carrier fault.
- If IPv4 succeeds and IPv6 does not, inspect a locally pinned connector
  configuration that forces IPv6. A reviewed backup and separate explicit
  transport change are required. Do not assume changing to auto is necessary
  or supported: verify the installed executable and its help first. This
  diagnostic never edits the connector, tries another tunnel, or restarts an
  app that is healthy. If the app is not ready, address the local origin
  first, not the public error.

## One locally commissioned startup retry (disabled by default)

The separate `-Apply` mode covers only an explicitly reviewed instance of
the existing start-only task `Weave - Resume laptop server at sign-in` in the
root task folder, not the AC-only periodic recovery task and not arbitrary
commands. The existing task and the exact local recovery script must already
be installed and reviewed to confirm they start only existing services and
do not stop processes, overwrite data, change network configuration, migrate
schema or install code. Do not commission an unknown or mixed mutation
script. The plan pins the actual startup script *after* any separately
authorized transport correction. No approved plan ships in the app package.

The owner must review task identity, exact source, interpreter and action;
then explicitly arm one attempt in the local owner-only directory
`%LOCALAPPDATA%\Weave\NetworkContinuity`. It must already exist and be
protected under the current normal owner account (not a reparse path or
unexpected writable ACL). The plan file is
`approved-network-recovery.json`, max 8 KiB. Its exact fields:

| Field | Meaning |
| --- | --- |
| `version` | integer 1 |
| `authorization` | literal `ARM ONE EXISTING STARTUP RETRY` after owner review |
| `taskName` | exact `Weave - Resume laptop server at sign-in` |
| `taskPath` | root task folder \ (escape backslash in JSON) |
| `principalSid` | current local owner SID (local only) |
| `approvedAt`, `expiresAt` | explicit ISO timestamp with timezone; no future approval, expiration at most 24 hours later |
| `actionExecutablePath`, `actionExecutableSha256` | exact existing absolute local pwsh.exe and SHA256 |
| `scriptPath`, `scriptSha256` | existing exact absolute local private-connector\Invoke-WeaveProductionRecovery.ps1 and SHA256 |
| `actionArgumentsSha256` | SHA256 of exact scheduled task arguments encoded as UTF-8 |
| `actionWorkingDirectorySha256` | SHA256 of exact working-directory string encoded as UTF-8, including empty string |

The task must be one action, Ready (not running), same current owner,
interactive, limited privilege, and IgnoreNew for overlapping instances.
The pre-file arguments may only be known benign PowerShell startup flags
and `-File` pointing to the exact pinned script. Command/encoded command
mode, execution policy override, changed argument/path/principal or script,
unreviewed local path, invalid or stale approval fail closed. Any existing
task incompatibility requires owner review, not a bypass. Do not publish its
private argument string or credentials; only compute and pin its digest
locally.

The local owner supplies the SHA256 of the completed plan when explicitly
arming the bounded retry:
```powershell
.\windows-network-continuity.ps1 -Apply -PlanSha256 <reviewed-plan-sha256>
```
No automatic registration occurs. A later owner-approved local scheduling
decision is separate. If a local user intentionally chooses to run their
existing battery-allowed startup task manually, this supervisor does not
inherit that permission.

Even an exact plan is refused unless: local readiness is unreachable and no
app listener exists; the database port is listening (not proof of PostgreSQL
readiness); a default route is present; both observations 65 seconds apart
agree on the route table and same prior sign-in task failure (exit 1, within
ten minutes); AC plus battery guard is satisfied; no local release supervisor
is active; final task/route/listener/power checks still hold. An interrupted
supervisor or release mutex is review-only, not a retry. An atomic persistent
attempt receipt is created **before** requesting the one fixed task; its
absence is required and other plan attempts less than fifteen minutes ago
block. An ambiguous start is never repeated automatically. No PID is stopped
and no new worker/recovery task is created.

`startup_retry_requested_not_verified` means only that Windows accepted a
request. Verify the actual local/canonical readiness separately; do not
claim a successful recovery from this receipt. Failed or interrupted attempts
remain reviewable in the owner-local directory. Further attempts require a
new deliberate approval and evidence review. Never delete or overwrite a
marker to force a retry.

## Today's scope

The candidate introduces diagnosis and a bounded one-attempt, local owner
opt-in. It does not remotely fix the ChatGPT connector or guarantee continuous
uptime, and it is not a persistent unrestricted operating agent. An existing
resident worker must be separately updated to the reviewed worker digest.
The production package includes these scripts for manual review only; no
release action installs or executes the new supervisor.

# Eight’s local source rehearsal (syntax-only)
The Code Workshop already has owner-private drafts, reviewed file-scoped
edits, exact Git refs and a protected PR workflow. This runner is a separate
owner-local preparation step, not a remote computer command or production
deployment. It is intentionally narrower than a Git checkout: it reads
regular tracked blobs from a specified existing local commit, materializes
only the reviewed files into a newly-created isolated directory, applies
exact anchors, and records a real syntax result. No Git hook, checkout,
remote fetch, project script, module import, package install, or unreviewed
file is used. It does not execute the proposed code.

On the owner's Windows laptop, use a disposable dev-source repository (not
the live production directory) and a separate local disposable directory.
Create a regular text file named `WEAVE_DISPOSABLE_SOURCE_ROOT` there with
the exact text `WEAVE SOURCE REHEARSAL ONLY`. Keep that local directory
owner-controlled. Use a reviewed absolute Git executable path and Node 22.15+
with built-in TypeScript transformation. Avoid privileged accounts and
production credentials. The runner deliberately sanitizes the child process
environment; it trusts the locally chosen executable and the owner's files.

The reviewed JSON plan contains one to four existing regular files, exact
40-character commit SHA, original SHA256 of each tracked source blob, one to
twelve unique existing replacement anchors per file, and the single fixed
test name:

```json
{"revision":"<40-character commit SHA>","test":"syntax-only","files":[{"path":"lib/example.ts","originalSha256":"<64-character SHA256>","edits":[{"before":"return 1","after":"return 2"}]}]}
```

After checking the exact JSON bytes and reviewing the diff, compute SHA256
of that plan and explicitly type `REHEARSE <plan-sha256>`. Invoke the
reviewed local script with absolute paths (example, substitute your paths):

```powershell
$hash=(Get-FileHash -Algorithm SHA256 C:\rehearsal\plan.json).Hash.ToLowerInvariant()
node scripts/eight-source-rehearsal.cjs "C:\Program Files\Git\cmd\git.exe" "C:\weave-dev-source" "C:\rehearsal" "C:\rehearsal\plan.json" "REHEARSE $hash"
```

The successful or failed syntax check writes `receipt.json` in the fresh
disposable directory and prints the same JSON. It contains exact revision,
plan hash, each original and edited content hash, actual syntax exit,
overall result and timestamp. Exit 0: all syntax checks passed. Exit 1:
at least one syntax check failed or was unavailable. Exit 2: rejected
plan, source identity, scope, or other prerequisite; **no successful
receipt**. A rejected plan must not create a snapshot. An unusual disk
failure can leave an incomplete snapshot without a receipt; inspect or
discard it locally. An interrupted process is not success.

The preceding standalone runner is not an authenticated worker receipt, integration test, TypeScript
typecheck, security review, PR, merge or deploy. The syntax test cannot
determine whether the resulting code behaves correctly. The owner can
review the edited files and receipt, then separately use Eight’s existing
Code Workshop to review and save the exact intended change, run the normal
CI checks, and request protected merge and release. No new deployment
authority is granted. A later step could add a scoped, authenticated
transport for rehearsal requests and receipts without granting remote
shell access, only after the Windows sandbox and owner consent are proven.

## Owner-paired one-shot worker transport

The additional `20261223_eight_source_transport.sql` migration must be
rehearsed on an isolated restore and explicitly owner-installed *after*
the origin evidence migration. Do not replay the earlier migration over this
new schema. Existing company release and approval gates remain unchanged.

1. Prepare a dedicated non-production Git source repository; add a local
   regular marker named `WEAVE_SOURCE_REPO_ONLY` containing exactly
   `WEAVE DEV SOURCE ONLY`. It is not permission to use a live release path.
   Create the separate disposable root marker and reviewed local plan above.
2. From the reviewed source package, install the two adjacent files
   `scripts/eight-source-worker.cjs` and `scripts/eight-source-rehearsal.cjs`
   under `%LOCALAPPDATA%\Weave\LaptopWorker\Rehearsal` in the existing
   paired Windows account, verify their digests, and retain owner-only
   permissions. Do not use links, production paths, elevated accounts or
   production credentials. Review the local Node executable on your PATH.
3. Put a regular local `config.json` beside those two scripts, with exactly
   `git`, `repo`, `root`, `plan` and `approval`: the absolute local paths
   from the standalone example and exact `REHEARSE <plan-sha256>` phrase.
   This config and the plan never leave the laptop.
4. Stop the ordinary paired laptop worker temporarily (not the Weave
   production application). Start the reviewed paired PowerShell worker
   with `-SourceRehearsal` only, from the normal Windows account. It uses
   the existing DPAPI-protected device token through private stdin, not
   CLI arguments or child environment. The source worker announces only
   its reviewed revision and plan hash. It has a dedicated operation lane:
   it cannot claim installation or origin inspection jobs, and generic
   workers cannot claim source jobs.
5. Administrations opens Computer Workshop from Code Workshop, selects
   the appointed owned laptop and *Rehearse approved local source*. Verify
   the two displayed pins against the reviewed local plan, then type exactly
   `REHEARSE <plan-sha256>`. No server-supplied source, path, code or
   command is dispatched. The authenticated one-use job lease pins this
   plan and revision. The worker independently checks local approval and
   executes only the existing syntax-only runner, not the proposed code.
6. Ask Eight “Check source rehearsal status” or inspect the private history.
   A recorded receipt includes source and edited hashes, per-file syntax
   exit, and overall syntax-only verdict. A job may be successfully
   measured but its syntax may fail. A refused/unavailable local operation
   has no successful syntax receipt. Shutdown clears the local capability
   best-effort; a lost connection expires on heartbeat timeout. Receipt
   retry is identical and never repeats the operation. Restart the normal
   worker separately after the one-shot source worker exits.

The transport is authenticated by the existing device token and job lease;
it is not hardware attestation, a proof of uncompromised host, actual
behavioral testing, or authority to merge/deploy. The receipt proves the
reported syntax measurement for the reviewed local pin, not what a later
GitHub commit contains. Compare reviewed edited hashes, independently run
CI on the exact proposed commit, then request existing protected PR merge
and release approval. Windows end-to-end deployment remains unverified until
the actual owner laptop is rehearsed with approval.


## Compare the reviewed source to an exact candidate

After the appointed administrator has a passed local source receipt, create
and review the intended candidate through Code Workshop. Ask Eight
"Check source commit <full 40-character SHA>". This read-only check requires
the candidate to be the direct, single-parent child of the rehearsed revision.
It compares complete Git trees and original/edited regular blob SHA-256 values
and rejects extra file, mode, directory or path changes. Missing, truncated,
unavailable, or mismatched evidence is not a pass. It then reports exact
pull-request Production, Security and Presentation workflow outcomes separately.
The owner must resolve pending or failed evidence before using the normal
protected GitHub and Release Workshops.

This is not a claim that a syntax check proves behavior, that an arbitrary
candidate has been independently tested on Windows, or that Eight can merge
or deploy without approval. Fixed synthetic behavior tests cover a bad
calculation and correction in an isolated fixture without executing arbitrary
proposed code; the production application relies on checked exact-candidate
independent workflows and normal release rehearsal.

## Inspect package preparation separately

Ask Eight “Check release package” or “Check release package <full main SHA>”.
The appointed administrator receives exact current GitHub main, separate
Production and Security checks, independently observed public readiness, and
Windows artifact metadata only when its exact identity and SHA-256 digest
exist. Missing checks, a stale requested SHA, an unavailable origin or an
artifact without its digest remain explicit. This command never dispatches
a build, approves a release, stages files, installs a schema, pairs a device or
deploys. The owner-local archive, backup and rehearsal are still separate.

## Windows runtime relation and origin appointment

On the existing owned Windows installation, check which qualified relation
the actual application role resolves before migration. If it resolves to
weave_runtime.weave_laptop_jobs (an existing application-owned table), the
earlier public-schema migration is not enough. After the two reviewed public
migrations, rehearse and separately approve
migrations/20261224_eight_windows_runtime_evidence.sql, which atomically adds
only the five evidence columns and the three checked constraints to the
existing runtime relation. It never copies or moves worker data, changes
ownership, creates schema privileges or replays public migrations.

Supply originLaptopDeviceId only through the protected native Windows
launcher configuration for the exact existing owner-approved paired device.
A lowercase UUID with the canonical origin and Windows release ledger is
required. Omission leaves appointment disabled. This is not pairing, worker
installation or permission to perform a job. Verify an authenticated
one-shot read-only receipt before enabling any additional operation.

# A Time: Weave-owned source and release path

## What independence means

A Time should be able to keep developing a new release while people use the existing one. Eight prepares changes, Administrations reviews what will change, a separate builder runs checks, and Release Workshop deploys the approved result. GitHub is a hosted service; Git is the version-control tool. Weave can run Git on its own infrastructure and keep GitHub as a mirror, not a required authority.

This is separate from moving production off Oracle. Keep Oracle and the current database active while rehearsing the Weave-owned source path. Do not switch the live host, replace the source authority, or disable the existing GitHub gates from this pilot.

## Working today in this branch: offline source custody and recovery

`selfhost/weave-source-vault.py` is a host-only pilot. From a trusted local full clone or full Weave bundle, it seeds a new local bare Git store and independently pins and checks the exact approved `main` commit and reachable history. It can prepare a clean, detached source checkout for a builder and export and restore a self-contained `main` bundle. It does not contact GitHub or permit pushes into the vault. This is a one-way custody/restore drill, not the future collaborative source service.

On an Administrations-controlled Linux machine, use Python 3, Git with SHA-1 repository support (run the drill on the actual installed version), and dedicated private directories. Use an independently recorded full SHA, not one taken on trust from the bundle being admitted.

```bash
python3 selfhost/weave-source-vault.py seed --source "$TRUSTED_LOCAL_CLONE" \
  --vault "$NEW_VAULT" --expected-main "$APPROVED_MAIN"
python3 selfhost/weave-source-vault.py verify \
  --vault "$NEW_VAULT" --expected-main "$APPROVED_MAIN"
python3 selfhost/weave-source-vault.py prepare --checkout "$NEW_REHEARSAL_CHECKOUT" \
  --vault "$NEW_VAULT" --expected-main "$APPROVED_MAIN"
python3 selfhost/weave-source-vault.py export --bundle "$NEW_BACKUP_BUNDLE" \
  --vault "$NEW_VAULT" --expected-main "$APPROVED_MAIN"
python3 selfhost/weave-source-vault.py seed --source "$NEW_BACKUP_BUNDLE" \
  --vault "$NEW_RESTORE_VAULT" --expected-main "$APPROVED_MAIN"
```

The three new directories and output bundle must not already exist. Keep the bundle private like the repository and store an encrypted copy separately. The rehearsal copies the approved `main` and its reachable Git objects only. It does **not** copy unpublished drafts, GitHub reviews, workflow logs, secrets, LFS objects, separate submodule repositories, production data, or container artifacts. Save those according to their own policies. A successful source report is not a passing build or a release approval; it explicitly reports `productionApproved: false`.

Run the isolated Git rehearsal with `python3 tests/weave-source-vault.py -v`. No application connection, credentials or GitHub account are required.

## Next engineering gates

| Gate | What Weave must be able to do |
| --- | --- |
| Source operations | Put draft branches, protected main, diffs, review history and an audit trail in an authenticated Weave-run Git service. Introduce an explicit source backend and show its name in Code Workshop; never silently write to a second repository. Prefer a mature self-hosted Git service or a narrow internal adapter over inventing version control or exposing a web shell. |
| Eight and approval | Eight reads authorized source, proposes a patch against an exact draft head and records tasks. An appointed administrator reviews that exact patch. A separate promotion credential changes main only after passing checks and approval. Neither Eight nor a builder can approve its own work, write protected main, or deploy. |
| Independent build | Run the project’s reviewed test/build recipe in an isolated disposable runner with no production credentials or host Docker socket. Keep needed base images and package dependencies available independently. Record source SHA and tree, fixed recipe version, checks, and immutable artifact digest from a separately trusted signer. Test the exact post-merge main candidate as well as the draft. |
| Release Workshop | Add an explicit Weave-native release candidate type. Verify worker signature, source identity, artifact digest and administrator approval in both the API and the host worker. Deploy that artifact, not a fresh checkout from a mutable branch. Keep the old path until verification succeeds. |
| Stay online | Rehearse on a separate candidate service. Validate readiness privately, switch traffic only after it's healthy, verify public health and exact release identity, and restore the previous digest if it fails. Use backward-compatible migrations; rolling back the app does not roll back data. Keep an independent recovery procedure if the app or workshop is down. |

Before any live cutover, block GitHub access in a staging rehearsal and prove all five gates from Eight’s draft through restore and rollback. Keep GitHub as a secondary mirror until Administrations explicitly changes the source of truth. Weave’s existing [Native Formation Workshop](weave-native-formation-publishing.md) is the separate path for publishing supported pages and systems as data while the service remains online.

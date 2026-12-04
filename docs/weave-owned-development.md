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


## Staging evidence rehearsal

The protected **Release Workshop** shows an appointed operator the signed rehearsal result, and Eight recognizes **check native release rehearsal** without an external model. These are read-only surfaces. The current GitHub production merge and release gates remain separate and unchanged.

The local fixture exercises the real Git vault, a detached draft, separate Ed25519 review/build/staging attestations, an exact archive and byte digest, and an in-process simulation of health verification and rollback. This is not an application/container deployment or an automated Eight source edit. Reproduce it with:

~~~bash
python3 tests/weave-source-vault.py -v
node --test tests/weave-native-rehearsal.test.mjs
~~~

### Host evidence contract

The staging evidence envelope is JSON with keys **review**, **build**, and **stage**. Each item has a base64url **payload** containing the exact UTF-8 JSON bytes and a base64url **signature** for those bytes. Use three independently held Ed25519 signing keys, one per role. Every signed payload contains **purpose** equal to **weave-native-rehearsal/v1**, **repo** equal to **ecezzstarr/system-bridge-frontend**, **kind** equal to its role, and **at** as UTC Unix seconds. Match all values to the independently pinned checkout:

| Role | Additional signed fields |
| --- | --- |
| Review | **base**, **commit**, and **tree** are full Git hashes for the approved patch. Approval is issued by the appointed reviewer after inspecting the exact source delta. |
| Build | **commit**, **tree**, **reviewSha256** of the decoded review payload, **artifactSha256** of the immutable artifact, **recipeSha256** of the approved independent build recipe, and **checks** equal to ["tests","artifact"] after both pass. |
| Stage | **commit**, **artifactSha256**, **buildSha256** of the decoded build payload, and **result** equal to **healthy** or **rolled_back** after staging verifies the appropriate health outcome. |

The publisher does not issue these attestations. A trusted staging operator can validate and atomically publish the result after the distinct roles produce their attestations:

~~~bash
node selfhost/weave-native-evidence.mjs \
  "$ABS_TRUST_JSON" "$ABS_SIGNED_ENVELOPE" "$ABS_IMMUTABLE_ARTIFACT" "$ABS_PUBLISHED_EVIDENCE"
~~~

The trust JSON contains **review**, **build**, **stage** as PEM public keys, plus **expectedCommit** and **expectedRecipe** as independently selected pins. The app takes the same pins from private server settings: **WEAVE_NATIVE_REHEARSAL_SHA**, **WEAVE_NATIVE_REHEARSAL_RECIPE_SHA256**, and **WEAVE_NATIVE_REVIEW_PUBLIC_KEY**, **WEAVE_NATIVE_BUILD_PUBLIC_KEY**, **WEAVE_NATIVE_STAGE_PUBLIC_KEY**. Set **WEAVE_NATIVE_REHEARSAL_EVIDENCE** to the absolute path of the published evidence mounted read-only in the app. Give the app only the public keys and the read-only evidence file. Keep the artifact and output directory on a controlled staging host; do not change them between the identity check and use. A missing, invalid, stale or incorrectly pinned record is displayed as unverified, never as deployable. Rehearsal evidence is fresh for 24 hours.

A real staging rehearsal still requires a Weave-controlled host with Docker, a protected write-enabled Git service for Eight's draft branches, an isolated build runner and a staging release worker. Also replace the Development Foundry's GitHub Actions OIDC pulse with an independently authenticated Weave scheduler before calling the development lane GitHub-independent. Do not intermix rehearsal keys or files with the production path.

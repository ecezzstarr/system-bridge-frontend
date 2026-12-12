# Oracle, laptop and phone operation

Flame Training can use a paired phone or laptop while Oracle serves customers. Platform hosting is a separate, manual switch. A phone running ChatGPT alone cannot accept either role.

## Guided Android phone setup

As an appointed administrator, say **Set up this phone** to Personal Flame or open **Phone Setup Workshop** from Server Formation. The guide runs without an external model. After a trusted build operator has built, checked and pinned a clean **linux/arm64** standalone Weave staging image, set `WEAVE_PHONE_STAGING_IMAGE` to its fully qualified immutable OCI reference (`registry/path@sha256:...`) and `WEAVE_PHONE_STAGING_SHA` to the corresponding full release SHA. The workshop does not mint this artifact or accept an arbitrary image from chat. Do not configure an image carrying production credentials.

The guide gives the operator one local paste on first setup and a separate restart button. The launcher uses PRoot and binds the application to **127.0.0.1:3100** with an empty inherited environment. It does not mount a production environment, publish a port, request a DNS change, or turn the phone into the public host. The release and process health can be checked on that phone; database-backed readiness, training pairing, battery/uptime, and any gateway switch are separate checks. If the preview exits or is stopped, Oracle is unaffected.

## Prepare the Android training and development environment

Install Termux from an official Termux distribution. In Termux run:

```sh
pkg install proot-distro openssh
proot-distro install ubuntu:24.04
proot-distro login ubuntu
```

Inside Ubuntu, keep source, credentials and checkpoints in app-private storage. Use an authorized checkout of the reviewed revision. From its root:

```sh
apt update && apt install -y python3-venv git ca-certificates
python3 -m venv ~/.weave-training-venv
~/.weave-training-venv/bin/pip install --only-binary=:all: --index-url https://download.pytorch.org/whl/cpu torch==2.6.0
~/.weave-training-venv/bin/python -c 'import torch; print(torch.ones(1).item())'
~/.weave-training-venv/bin/python selfhost/device-server/phone-training.py
```

Generate a one-time code at /admin/sovereign-server, label it with the phone name, and enter it in the local prompt. Select that label in /admin/flame-training. Run a small reviewed corpus through training, evaluation and a pilot response. A device change does not move checkpoints. Keep development experiments in a separate checkout with test data. Use the same launcher after restart. For an expired or revoked pairing, revoke the old device in Administrations and remove only the local ~/.weave-private/phone/credential file before pairing again. Android can suspend the process when the app is backgrounded. Test screen-off operation and recovery on the actual handset.

Windows laptop installation and selection are covered in [Private laptop training](../../docs/private-laptop-training.md).

## Stage a platform origin

On the laptop use the existing [Linux/Docker self-host instructions](../README.md). On Android use a trusted, immutable **linux/arm64** Weave production image built and verified for the target architecture. Build on a trusted ARM64 builder using the repository Dockerfile, for example `docker buildx build --platform linux/arm64 -t "$IMAGE:$RELEASE_SHA" --push .` from the clean reviewed commit. Next selects its locked native compiler for that architecture. Verify the resulting manifest, record its digest and exercise the release before enabling it. In Termux use `proot-distro install IMAGE@sha256:DIGEST --name weave-platform` with the real release image reference. Inside that guest, load the approved runtime environment from private storage, including WEAVE_RELEASE_SHA, then run:

```sh
cd /app
HOSTNAME=127.0.0.1 PORT=3000 NODE_ENV=production /usr/local/bin/node server.js
```

Use the same verified platform revision, external database, session keys, media services and canonical public origin across all three. Check authenticated reads, a test write, session continuity and media on the standby before cutover. Reconcile any host-local files and run singleton background jobs on only one host. Keep development builds and training loads off an active fallback during a capacity test.

## Install the independent switch

Use a Linux gateway independent of Oracle and both devices. Keep the public hostname and TLS on its Caddy instance. Establish private connections from each origin to its own gateway loopback port. For SSH reverse forwarding, use a separate restricted key per origin, pin the gateway host key, and constrain each account/key to its assigned loopback listener. Example from the phone's Termux session:

```sh
ssh -NT -o ExitOnForwardFailure=yes -o ServerAliveInterval=20 -o ServerAliveCountMax=3 -R 127.0.0.1:17303:127.0.0.1:3000 weave-phone@GATEWAY
```

Use port 17301 for Oracle and 17302 for the laptop. Gateway port 17303 belongs to the phone. Protect the Caddy admin socket and keep gateway listener ports private. Set up tunnel restart under each host's local supervisor. Test suspend, reconnect and a full device restart before relying on it.

On the gateway, initialize /etc/caddy/weave-upstream.caddy with a single line:

```caddyfile
reverse_proxy 127.0.0.1:17301
```

Import that file in the weavingsystem.online site block in place of its existing reverse_proxy directive. Preserve the site's other headers and routes. Validate TLS and an Oracle-backed sign-in through the gateway before pointing public DNS at it. This is a planned infrastructure change and must be performed while Oracle is available.

From the independent gateway run the selector with the verified release's full 40-character SHA:

```sh
sudo python3 selfhost/device-server/platform-switch.py phone "$RELEASE_SHA"
sudo python3 selfhost/device-server/platform-switch.py laptop "$RELEASE_SHA"
sudo python3 selfhost/device-server/platform-switch.py oracle "$RELEASE_SHA"
```

Start with a dry check (no traffic changes):
```sh
python3 selfhost/device-server/platform-switch.py phone "$RELEASE_SHA" --check-only
```
The selector requires an HTTP 200 on the private origin's `/api/health/ready`,
the exact approved revision, and affirmative database, accounts and media
checks. A staging-only preview without a database cannot take live traffic.
These checks cannot prove that the backing stores are the canonical ones:
before selecting the origin, also verify real account/session and media
continuity, a test write against isolated staging, and that background jobs
and write authority cannot run in two places. A Windows origin whose
database or files are only reachable through the laptop cannot be the
shared production backing store while that laptop is off. Confirm
recovery after screen-off, network loss and reboot on the actual phone.
This selector is manual; it is not a Cloudflare or DNS failover policy. Caddy reloads the selected upstream for new traffic. Existing in-flight requests or streams can require reconnection. Selection persists across gateway restarts. Restore Oracle explicitly after recovery. If the active origin fails, use gateway access to select another tested host.

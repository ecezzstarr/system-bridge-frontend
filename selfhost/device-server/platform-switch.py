"""Select a platform host on an independent Linux Caddy gateway."""
import argparse
import fcntl
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import urllib.request

PORTS = {"oracle": 17301, "laptop": 17302, "phone": 17303}
CONFIG = Path("/etc/caddy")
ACTIVE = CONFIG / "weave-upstream.caddy"


def probe_ready(port, sha):
    # Require explicit service readiness on the exact origin, not just a
    # running process. Never consult proxy settings or follow redirects.
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
    with opener.open(f"http://127.0.0.1:{port}/api/health/ready", timeout=5) as response:
        raw = response.read(8193)
        if response.status != 200 or len(raw) > 8192:
            raise ValueError("Origin readiness response rejected")
        status = json.loads(raw)
    checks = status.get("checks") if isinstance(status, dict) else None
    if (not isinstance(checks, dict) or status.get("status") != "ready"
            or status.get("releaseSha") != sha
            or any(checks.get(key) is not True for key in ("database", "accounts", "media"))):
        raise ValueError("Origin is not ready on the approved SHA (database, accounts and media required)")
    return status


def select(host, sha):
    port = PORTS[host]
    probe_ready(port, sha)
    previous = ACTIVE.read_bytes()
    replace(f"reverse_proxy 127.0.0.1:{port}\n".encode())
    try:
        for action in ("validate", "reload"):
            subprocess.run(["caddy", action, "--config", str(CONFIG / "Caddyfile"),
                            "--adapter", "caddyfile"], check=True)
    except BaseException:
        replace(previous)
        raise


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        raise ValueError("Origin redirected its health check")


def replace(content):
    with tempfile.NamedTemporaryFile(dir=CONFIG, delete=False) as output:
        output.write(content)
        output.flush()
        os.fchmod(output.fileno(), 0o644)
        os.fsync(output.fileno())
    os.replace(output.name, ACTIVE)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("host", choices=PORTS)
    parser.add_argument("release_sha")
    parser.add_argument("--check-only", action="store_true",
                        help="Probe the private origin without changing gateway state")
    args = parser.parse_args()
    if not re.fullmatch("[0-9a-f]{40}", args.release_sha):
        parser.error("Supply the approved full release SHA")
    if args.check_only:
        probe_ready(PORTS[args.host], args.release_sha)
        print(f"{args.host} is ready on the approved SHA; no traffic changed")
        raise SystemExit(0)
    with (CONFIG / ".weave-switch.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        select(args.host, args.release_sha)
    print(f"Platform routed to {args.host}")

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


def select(host, sha):
    port = PORTS[host]
    # Use the direct loopback tunnel; ignore proxy environment variables.
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
    with opener.open(f"http://127.0.0.1:{port}/api/health", timeout=5) as response:
        status = json.loads(response.read(8192))
    if status.get("status") != "healthy" or status.get("releaseSha") != sha:
        raise ValueError("Host health or release SHA mismatch")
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
    args = parser.parse_args()
    if not re.fullmatch("[0-9a-f]{40}", args.release_sha):
        parser.error("Supply the approved full release SHA")
    with (CONFIG / ".weave-switch.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        select(args.host, args.release_sha)
    print(f"Platform routed to {args.host}")

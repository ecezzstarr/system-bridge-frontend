"""Pair a private Linux/Android training worker with the Weave workshop."""
import getpass
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import urllib.request

ENGINE = Path(__file__).resolve().parents[2] / "flame-model"
sys.path.insert(0, str(ENGINE))
from laptop_training import API, NoRedirect


def main():
    os.umask(0o077)
    root = Path.home() / ".weave-private" / "phone"
    root.mkdir(mode=0o700, parents=True, exist_ok=True)
    credential = root / "credential"
    if not credential.exists():
        code = getpass.getpass("One-time Weave pairing code: ").strip()
        if not re.fullmatch("[a-f0-9]{64}", code):
            raise SystemExit("Invalid pairing code format")
        request = urllib.request.Request(API, json.dumps({"action": "pair", "code": code}).encode(),
                                         headers={"Content-Type": "application/json"})
        with urllib.request.build_opener(NoRedirect).open(request, timeout=25) as response:
            token = json.loads(response.read(8192)).get("token")
        if not isinstance(token, str) or not re.fullmatch("[a-f0-9]{64}", token):
            raise SystemExit("Pairing refused")
        with credential.open("x") as stream:
            stream.write(token)
        print("Paired. Select this phone in Administrations → Flame Training.", flush=True)
        input("Press Enter after selecting this phone: ")
    token = credential.read_text().strip()
    return subprocess.run([sys.executable, str(ENGINE / "laptop_training.py"),
                           "--root", str(root / "training")], input=token+"\n", text=True).returncode


if __name__ == "__main__":
    raise SystemExit(main())

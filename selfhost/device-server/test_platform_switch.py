import importlib.util
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase, main, mock
from http.server import BaseHTTPRequestHandler, HTTPServer
from threading import Thread

spec = importlib.util.spec_from_file_location("platform_switch", Path(__file__).with_name("platform-switch.py"))
switch = importlib.util.module_from_spec(spec)
spec.loader.exec_module(switch)
SHA = "a" * 40
READY = {"status": "ready", "releaseSha": SHA,
         "checks": {"database": True, "accounts": True, "media": True}}


class Tests(TestCase):
    def test_probe(self):
        with HTTPServer(("127.0.0.1", 0), Handler) as http:
            with mock.patch.dict("os.environ", {"http_proxy": "http://127.0.0.1:1", "no_proxy": ""}):
                thread = Thread(target=http.serve_forever, daemon=True)
                thread.start()
                try:
                    port = http.server_port
                    http.payload = READY
                    self.assertEqual(switch.probe_ready(port, SHA), READY)
                    with self.assertRaises(ValueError):
                        switch.probe_ready(port, "b" * 40)
                    for key in READY["checks"]:
                        http.payload = {**READY, "checks": {**READY["checks"], key: False}}
                        with self.assertRaises(ValueError):
                            switch.probe_ready(port, SHA)
                    http.payload = {"status": "healthy", "releaseSha": SHA}
                    with self.assertRaises(ValueError):
                        switch.probe_ready(port, SHA)
                    http.payload = {**READY, "extra": "x" * 8193}
                    with self.assertRaises(ValueError):
                        switch.probe_ready(port, SHA)
                    http.code = 302
                    with self.assertRaisesRegex(ValueError, "redirected"):
                        switch.probe_ready(port, SHA)
                    http.code = 503
                    with self.assertRaises(switch.urllib.error.HTTPError):
                        switch.probe_ready(port, SHA)
                finally:
                    http.shutdown()
                    thread.join()

    def test_cutover_leaves_old_config_on_unready_and_restores_on_reload_failure(self):
        with TemporaryDirectory() as d:
            root = Path(d)
            config = root / "weave-upstream.caddy"
            old = "reverse_proxy 127.0.0.1:17302\n"
            config.write_text(old)
            with mock.patch.object(switch, "CONFIG", root), mock.patch.object(switch, "ACTIVE", config):
                with mock.patch.object(switch, "probe_ready", side_effect=ValueError("unready")), mock.patch.object(switch.subprocess, "run") as caddy:
                    with self.assertRaisesRegex(ValueError,"unready"):
                        switch.select("phone", SHA)
                    self.assertEqual(config.read_text(), old)
                    caddy.assert_not_called()
                with mock.patch.object(switch, "probe_ready", return_value=READY), mock.patch.object(switch.subprocess,"run",side_effect=[None, RuntimeError("reload failed")]):
                    with self.assertRaisesRegex(RuntimeError,"reload failed"):
                        switch.select("phone", SHA)
                    self.assertEqual(config.read_text(), old)
                with mock.patch.object(switch, "probe_ready", return_value=READY), mock.patch.object(switch.subprocess,"run"):
                    switch.select("phone", SHA)
                    self.assertEqual(config.read_text(), "reverse_proxy 127.0.0.1:17303\n")


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path != "/api/health/ready":
            self.send_error(404)
            return
        code = getattr(self.server, "code", 200)
        self.send_response(code)
        if code == 302:
            self.send_header("Location", "/redirect-target")
        self.end_headers()
        self.wfile.write(json.dumps(self.server.payload).encode())

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    main()

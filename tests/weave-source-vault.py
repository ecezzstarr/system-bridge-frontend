#!/usr/bin/env python3
"""Integration rehearsal using isolated local Git stores, no provider."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

SCRIPT = Path(__file__).resolve().parents[1] / "selfhost/weave-source-vault.py"


class SourceVaultTest(unittest.TestCase):
    def setUp(self):
        scratch = tempfile.TemporaryDirectory()
        self.addCleanup(scratch.cleanup)
        self.root = Path(scratch.name)
        self.source = self.root / "fixture"
        self.source.mkdir()
        self.vault = self.root / "weave.git"
        self.env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
        self.env.update(GIT_CONFIG_NOSYSTEM="1", GIT_CONFIG_GLOBAL=os.devnull,
                        GIT_AUTHOR_NAME="Weave Test", GIT_AUTHOR_EMAIL="weave@example.invalid",
                        GIT_COMMITTER_NAME="Weave Test", GIT_COMMITTER_EMAIL="weave@example.invalid")
        self.git("init", "--initial-branch=main", cwd=self.source)
        self.file = self.source / "fixture.txt"
        self.file.write_text("first\n", encoding="utf-8")
        self.git("add", "fixture.txt", cwd=self.source)
        self.git("commit", "-m", "first", cwd=self.source)
        self.first = self.git("rev-parse", "HEAD", cwd=self.source)
        self.file.write_text("second\n", encoding="utf-8")
        self.git("commit", "-am", "second", cwd=self.source)
        self.head = self.git("rev-parse", "HEAD", cwd=self.source)
        self.git("branch", "unreviewed-draft", cwd=self.source)
        self.git("tag", "fixture-tag", cwd=self.source)

    def git(self, *args, cwd):
        return subprocess.run(["git", *args], cwd=cwd, env=self.env, check=True,
                              capture_output=True, text=True).stdout.strip()

    def call(self, action, *extra, vault=None, sha=None, succeeds=True):
        result = subprocess.run([sys.executable, SCRIPT, action, "--vault", vault or self.vault,
                                 "--expected-main", sha or self.head, *extra], cwd=self.root,
                                env=self.env, capture_output=True, text=True)
        self.assertEqual(result.returncode, 0 if succeeds else 1, result.stderr)
        return json.loads(result.stdout) if succeeds else result.stderr

    def test_seed_verify_prepare_and_restore_without_original(self):
        report = self.call("seed", "--source", self.source)
        self.assertEqual(report["main"], self.head)
        self.assertEqual(report["tree"], self.git("rev-parse", "HEAD^{tree}", cwd=self.source))
        self.assertFalse(report["productionApproved"])
        self.assertEqual(self.git("for-each-ref", "--format=%(refname)", cwd=self.vault), "refs/heads/main")
        self.assertEqual(self.git("rev-parse", "main~1", cwd=self.vault), self.first)
        self.source.rename(self.root / "unavailable")
        checkout = self.root / "candidate"
        prepared = self.call("prepare", "--checkout", checkout)
        self.assertFalse(prepared["buildVerified"])
        self.assertEqual((checkout / "fixture.txt").read_text(encoding="utf-8"), "second\n")
        self.assertEqual(self.git("rev-parse", "HEAD", cwd=checkout), self.head)
        self.assertEqual(self.git("remote", cwd=checkout), "")
        self.assertEqual(self.call("verify"), report)
        bundle = self.root / "recovery.bundle"
        self.assertEqual(self.call("export", "--bundle", bundle), report)
        self.vault.rename(self.root / "primary-unavailable.git")
        self.assertEqual(self.call("seed", "--source", bundle), report)
        self.assertEqual(self.git("rev-parse", "main~1", cwd=self.vault), self.first)

    def test_wrong_sha_and_existing_paths_fail_closed(self):
        self.assertIn("does not match", self.call("seed", "--source", self.source,
                                                 sha=self.first, succeeds=False))
        self.assertFalse(self.vault.exists())
        self.call("seed", "--source", self.source)
        existing = self.root / "untouched.bundle"
        existing.write_bytes(b"keep")
        self.call("export", "--bundle", existing, succeeds=False)
        self.assertEqual(existing.read_bytes(), b"keep")
        self.call("seed", "--source", self.source, succeeds=False)
        self.assertEqual(self.call("verify")["main"], self.head)
        self.assertIn("full", self.call("verify", sha=self.head[:8], succeeds=False))

    def test_vault_has_no_source_ref_write_path_through_git_receive(self):
        self.call("seed", "--source", self.source)
        output = subprocess.run(["git", "push", str(self.vault), "HEAD:refs/heads/draft"],
                                cwd=self.source, env=self.env, capture_output=True, text=True)
        self.assertNotEqual(output.returncode, 0)
        self.assertIn("pushes are disabled", output.stderr)
        self.assertEqual(self.git("for-each-ref", "--format=%(refname)", cwd=self.vault), "refs/heads/main")


if __name__ == "__main__":
    unittest.main()

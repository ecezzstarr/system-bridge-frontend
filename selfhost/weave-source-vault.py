#!/usr/bin/env python3
"""Host-only, offline source custody for the Weave development pilot."""
import argparse
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

MAIN = "refs/heads/main"
SHA = re.compile(r"[0-9a-fA-F]{40}")
ZERO = "0" * 40
DENY_RECEIVE = b"#!/bin/sh\nprintf '%s\\n' 'Weave source vault: pushes are disabled in this pilot.' >&2\nexit 1\n"


def git(*args, cwd=None):
    # Do not inherit Git directories, alternates, injected config, or credentials.
    env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
    env.update(GIT_CONFIG_NOSYSTEM="1", GIT_CONFIG_GLOBAL=os.devnull,
               GIT_TERMINAL_PROMPT="0", GIT_NO_REPLACE_OBJECTS="1",
               GIT_NO_LAZY_FETCH="1")
    result = subprocess.run(
        ["git", "-c", "protocol.allow=never", "-c", "protocol.file.allow=always",
         *map(str, args)], cwd=cwd, env=env, text=True, capture_output=True,
        check=False, timeout=600)
    if result.returncode:
        detail = result.stderr.strip() or result.stdout.strip()
        raise ValueError(detail or "Git command failed")
    return result.stdout.strip()


def exact_sha(value):
    if not SHA.fullmatch(value) or value == ZERO:
        raise ValueError("Use the full, independently reviewed 40-character main commit.")
    return value.lower()


def validate_vault(vault, expected):
    if git("rev-parse", "--is-bare-repository", cwd=vault) != "true":
        raise ValueError("Expected a bare Weave source vault.")
    if git("rev-parse", "--is-shallow-repository", cwd=vault) != "false":
        raise ValueError("Cannot rely on incomplete source history.")
    if (vault / "objects/info/alternates").exists() or list((vault / "objects/pack").glob("*.promisor")):
        raise ValueError("Vault must contain its own source objects.")
    if git("remote", cwd=vault):
        raise ValueError("A source vault must not depend on a remote.")
    if git("symbolic-ref", "HEAD", cwd=vault) != MAIN:
        raise ValueError("Vault HEAD must point to main.")
    if git("config", "--get", "core.hooksPath", cwd=vault) != str(vault / "hooks"):
        raise ValueError("Vault push protection is not configured.")
    hook = vault / "hooks/pre-receive"
    if hook.read_bytes() != DENY_RECEIVE or not os.access(hook, os.X_OK):
        raise ValueError("Vault push protection is missing.")
    commit = git("rev-parse", "--verify", MAIN + "^{commit}", cwd=vault)
    if commit != expected:
        raise ValueError("Vault main does not match the independently reviewed commit.")
    git("fsck", "--full", "--strict", cwd=vault)
    return {"main": commit, "tree": git("rev-parse", commit + "^{tree}", cwd=vault),
            "sourceIntegrity": "verified", "productionApproved": False}


def seed(source, vault, expected):
    if not source.is_dir() and not source.is_file():
        raise ValueError("Source must be an existing local Git repository or a full Git bundle.")
    if source.is_dir() and git("rev-parse", "--is-shallow-repository", cwd=source) != "false":
        raise ValueError("Use a full Git repository, not a shallow clone.")
    # mkdir fails if a vault already exists. Never overwrite an owner’s repo.
    vault.mkdir(mode=0o700)
    ready = False
    try:
        git("init", "--bare", "--object-format=sha1", "--initial-branch=main", cwd=vault)
        git("config", "--local", "core.hooksPath", vault / "hooks", cwd=vault)
        hook = vault / "hooks/pre-receive"
        hook.write_bytes(DENY_RECEIVE)
        hook.chmod(0o700)
        git("config", "--local", "receive.fsckObjects", "true", cwd=vault)
        git("fetch", "--no-tags", "--no-recurse-submodules", "--no-write-fetch-head",
            "--", source, MAIN + ":" + MAIN, cwd=vault)
        result = validate_vault(vault, expected)
        ready = True
        return result
    finally:
        if not ready:
            shutil.rmtree(vault)


def export(vault, target, expected):
    result = validate_vault(vault, expected)
    # Write privately and publish only verified, complete output without overwrite.
    with tempfile.TemporaryDirectory(prefix=".weave-bundle-", dir=target.parent) as folder:
        bundle = Path(folder) / "source.bundle"
        git("bundle", "create", bundle, MAIN, cwd=vault)
        git("bundle", "verify", bundle, cwd=vault)
        if git("bundle", "list-heads", bundle, MAIN, cwd=vault) != expected + " " + MAIN:
            raise ValueError("Exported bundle does not match the approved commit.")
        bundle.chmod(0o600)
        os.link(bundle, target)
    return result


def prepare(vault, target, expected):
    result = validate_vault(vault, expected)
    # Use an independent checkout, not hard-linked objects or a production tree.
    target.mkdir(mode=0o700)
    ready = False
    try:
        git("-c", "core.hooksPath=" + os.devnull, "clone", "--no-local",
            "--no-checkout", "--single-branch", "--no-tags", "--branch", "main",
            "--", vault, ".", cwd=target)
        git("-c", "core.hooksPath=" + os.devnull, "checkout", "--detach", expected, cwd=target)
        git("remote", "remove", "origin", cwd=target)
        if (git("rev-parse", "--verify", "HEAD", cwd=target) != expected
                or git("status", "--porcelain", cwd=target)):
            raise ValueError("Candidate checkout is not clean and pinned.")
        ready = True
        return {**result, "checkout": str(target), "buildVerified": False}
    finally:
        if not ready:
            shutil.rmtree(target)


def absolute(path):
    # Preserve the last path component so mkdir/link won't follow a destination symlink.
    return path.parent.resolve(strict=True) / path.name


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    for name in ("seed", "verify", "export", "prepare"):
        command = sub.add_parser(name)
        command.add_argument("--vault", type=Path, required=True)
        command.add_argument("--expected-main", required=True)
        if name == "seed":
            command.add_argument("--source", type=Path, required=True)
        if name == "export":
            command.add_argument("--bundle", type=Path, required=True)
        if name == "prepare":
            command.add_argument("--checkout", type=Path, required=True)
    args = parser.parse_args()
    try:
        expected = exact_sha(args.expected_main)
        vault = absolute(args.vault)
        if args.command == "seed":
            result = seed(args.source.resolve(strict=True), vault, expected)
        else:
            if vault.is_symlink():
                raise ValueError("Use the canonical source vault path, not a symbolic link.")
            if args.command == "export":
                result = export(vault, absolute(args.bundle), expected)
            elif args.command == "prepare":
                result = prepare(vault, absolute(args.checkout), expected)
            else:
                result = validate_vault(vault, expected)
        print(json.dumps(result, sort_keys=True))
    except (OSError, ValueError, subprocess.TimeoutExpired) as error:
        print("Weave source vault: " + str(error), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

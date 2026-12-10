# Run a Weave build directly on a Windows laptop

The first goal is to prove that the actual application runs on Windows x64
without WSL, Docker, administrator access, or downloading npm packages on the
laptop. Do not use a PR build as a production release.

1. Open the **Weave Windows Local Origin** workflow for the reviewed commit.
   The Windows runner installs the locked dependencies, builds Next standalone,
   and verifies that the bundled Windows Node runtime reports the exact release
   and only listens on loopback. Data readiness must remain blocked.
2. Download the workflow's Windows artifact using authorized GitHub access.
   Extract the GitHub artifact ZIP into a new folder; leave the existing Weave
   checkout untouched. There is no second archive. Preserve the dot-prefixed
   `.next` directory. Verify the file inventory in `preview-files.json` against
   each extracted file's size and SHA-256 before starting the preview.
   Use only the artifact associated with the intended reviewed commit and
   successful Windows run.
3. In that directory, run `.\node.exe .\launch-preview.cjs` in a normal terminal.
   Check `http://127.0.0.1:3100/api/health` and the home page on the laptop.
   Stop with Ctrl+C. This launches no Windows service, scheduled task or tunnel.
   The preview strips inherited app secrets, bypasses the push worker, and
   rejects a package with a local environment file. The preview is not
   connected to a production or staging account database.

The laptop remains the intended **application host**; GitHub is only the build
machine for this trial. Before serving real traffic, verify canonical main
and its exact checks, the existing PostgreSQL identity, account access, media
and backup evidence, and a locally protected production configuration.
Rehearse authenticated use on a separate staging copy first. Do not expose
the preview launcher on a public endpoint. Any authorized production origin
needs an intentional persistence and restart plan plus TLS ingress, with
one writer and one worker set. No DNS record, mail record, or payment callback
should change until that verification and approval are recorded.

# A Time: Code with Eight, then review in GitHub Workshop

1. Open **A Time → GitHub Workshop**, then **Code with Eight**. Read a permitted file from canonical main or reopen your own draft. Start a draft before writing. Eight’s suggestions must be reviewed and saved explicitly; batch edits use pinned file hashes and require per-file review.
2. Open an independent pull request from the draft. In **GitHub Workshop**, review the exact changes and GitHub approvals, then wait for Production and Security to pass on the same PR head. Type the shown merge confirmation only for the reviewed head. Protected paths still require independently reviewed engineering; this workshop cannot write to them.
3. A merge creates a different main SHA. Wait for its own successful checks and use **Release Workshop** for package readiness, authorization, cutover and production health verification. No shell commands, credentials, or production execution are provided in this page.

## Windows host setup (operator only)

- Apply the reviewed, additive migration `migrations/2026-12-18-github-workshop-audit.sql` as database owner. The app uses existing `weave_app` with narrow table grants and **no CREATE in public**.
- The Windows launcher accepts optional `githubReadToken`, `githubCodeToken` and `githubPromotionToken` only through protected stdin. Use separately scoped credentials for this canonical repository, keeping branch protection and required reviews enabled. Read access is independent of draft and protected-merge access. The promotion credential must not be allowed to bypass branch protection. Never paste credentials into the workshop or chat.
- Set the optional `eightLocalCodeModel` to an already installed, compatible code model served at the laptop loopback OpenAI-compatible endpoint `http://127.0.0.1:11434/v1/chat/completions`. The launcher does not start or install a model. The provider is selected on the host, never from submitted code; configured Windows workshop use does not fall back to a cloud provider.
- This laptop path accepts one model request at a time, with a 45-second time limit and bounded prompt and response sizes. Start with small single-file changes; the host model may not be able to finish large or complex patches.
- Without a working model, manual source editing remains available when its separate credential and database audit are configured.

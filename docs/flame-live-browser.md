# A Time live browser

From a signed-in Echo, Eight, or File Folder Flame chat, use `browse: https://approved.example/page` or “read this public page https://approved.example/page”. The same operation sits under the plus menu in Echo and Eight. Public search discovers sources; the browser retrieves and renders the original HTML anew, identifying the source and retrieval time. A successful read uses the existing workshop accounting and company/account public-web limits. Eight's public web read does not grant Code Workshop access.

## Release and acceptance

1. Review the exact public HTTPS origins A Time will support and use a unique 32+ character random worker-only token. Set `WEAVE_BROWSER_ALLOWED_ORIGINS` and `WEAVE_BROWSER_WORKER_TOKEN` outside version control. URLs must be direct, public HTML pages: no queries, sign-in, redirects or private links.
2. Prepare a host with Chromium's user-namespace sandbox and a reviewed Docker seccomp profile that permits its user-namespace setup. Set `WEAVE_BROWSER_SECCOMP_PROFILE` to that profile. Do not use privileged containers or disable the Chromium sandbox. Firewall the egress network to public HTTPS and the designated DNS resolver; deny routes to internal services and metadata. Do not put other services, app credentials or persistent user storage on the worker's networks.
3. On an isolated release candidate use `docker compose --env-file selfhost/.env -f docker-compose.selfhost.yml -f docker-compose.flame-browser.yml up -d --build weave flame-browser` with the approved browser settings supplied securely. The override does not publish a worker port. For separately hosted workers, use a private authenticated HTTPS endpoint in `WEAVE_BROWSER_WORKER_URL`. Keep the worker disabled in production until the candidate passes.
4. Verify a permitted company/source page in a signed-in phone-width Echo, a non-Code-Workshop Eight operator, and a File Folder Client. Confirm fresh source and time, failed/unapproved pages show no fake result, and an ordinary “open my workshop” still opens the registered Weave route. Use the normal A Time release approval to enable the worker. Revert by removing the browser override or unsetting its URL and token.

## Boundary

Chromium receives one fresh document via interception; it does not make its own network requests. The worker validates approved origins, uses TLS to a vetted public IPv4 address, rejects redirects and caps request and content size. Browser sessions are separate and discarded. Scripts, subresources, forms, WebSockets and downloads are disabled. Some JS-only or dynamically authenticated pages will not work. It does not sign in, click, post, scrape in bulk, or send chat history to the site. Replies are evidence for the user, not automatic company changes, training corpus or external model context. Only explicit supported workshop actions can update Weave.

## Shared signed-in tab: release boundary

The public reader in this release does **not** share a signed-in tab. Do not hand the person a standalone login link and report that Flame can see it. The shared experience needs its own isolated, visible browser session:

- Flame proposes the actual HTTPS origin and purpose in chat. A person approves that site for one session and opens a live view inside Weave. The session is bound to their account and to the current conversation; a different Flame or person cannot inherit it.
- **You have control** is a private sign-in mode for that same browser tab. When control is handed over, Flame loses all view, action and extraction access, including DOM reads, screenshots, logs and model context. The person enters credentials, security codes or passkeys directly on the site. An authentication redirect remains user-controlled; it cannot silently widen Flame's approved site.
- **Resume Flame here** is a separate explicit approval after sign-in that shows the current site and scope. Reattach Flame to the existing tab without copying cookies or tokens into Weave. Initially only allow user-approved page reads, not submissions or browser clicks. To prevent races, the browser host must enforce mutually exclusive control modes and revalidate owner, origin, role and lease at every use.
- The person must be able to regain control or end the session immediately. Revoke server access and destroy the temporary browser profile on end, timeout or sign-out. Record only approval and action status, never credentials, screenshots or a private page transcript by default.
- Acceptance: on an Android-width client, an approved user signs into a controlled fixture in the live view, Flame cannot inspect login/OTP, the user resumes on that identical authenticated tab, Flame verifies the requested item, then stop revokes access for everyone. Test cross-account isolation, revoked consent, timeout and a redirect to an unapproved origin. This flow is not yet enabled by this release.

The server-side lease and a controlled Chromium sign-in test are included as a foundation. They are not wired to user-facing browser transport or public sites.

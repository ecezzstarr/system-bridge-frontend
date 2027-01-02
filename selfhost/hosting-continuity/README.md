# A Time: Hosting Continuity Workshop

Open `/admin/hosting-continuity` from Server Formation or Release Workshop.
Use **Run live checks** to see four distinct observations: the full app's
readiness, the main homepage, the main File Folder preview, and the independent
public site. A reachable Pages URL alone does not prove a main-domain
redirect. The workshop is read-only; no control changes traffic, accepts
credentials for external sites, or starts or stops the laptop.

## Production model

- The Weave-owned Windows laptop is the only production host. After Windows
  sign-in, the local recovery tasks bring up the existing PostgreSQL cluster,
  exact installed application release, and Cloudflare connector. Keep the
  supported runtime libraries with the PostgreSQL installation. Do not change
  battery, lid, or sleep settings without the operator's approval.
- The public Worker redirects only clean anonymous HTTPS GET/HEAD requests to
  the exact main homepage and `/file-folder-preview` when its upstream fails.
  The preview redirects directly to the File Folders section at
  `https://weave-of-presence-public.pages.dev/#file-folders`.
  The Worker never caches or replays requests, forwards credentials to Pages,
  or changes sign-in, API, or webhook routes. Do not widen the two routes.
- While the laptop is unavailable visitors can read public information or find
  a contact link. Sign-in, workshops, live orders, payments, and private
  File Folder records need the laptop and authoritative data. No phone or
  second application host is configured for production.

## Use during an incident

1. Download the recovery checklist before an outage; the workshop needs the
   laptop too. Bookmark `https://weave-of-presence-public.pages.dev/` and share
   the direct File Folders link above if queries or existing site cookies keep
   a main-domain link from redirecting.
2. Check both public routes in a clean browser on a separate connection. On the
   laptop, confirm power and internet, then sign into Windows.
3. Close the incident only after the main app readiness check reports the
   database, accounts, media and File Folder entrances as ready and the public sign-in page opens.
   Download a timestamped observation if the laptop operator needs evidence.
4. Use Release Workshop for a release or rollback, not to test a connection.
   Never intentionally interrupt the only production origin without explicit
   operator approval.

`node --test tests/hosting-continuity.mjs` checks the routing/API boundaries
and the classifications. An isolated, disconnected test tunnel can verify
the real Cloudflare failure separately from healthy production. Passing
local tests does not change live traffic.

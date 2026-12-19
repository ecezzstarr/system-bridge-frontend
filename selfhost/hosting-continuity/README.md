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
  or changes API or webhook responses. These two public redirects stay exact.
- While the laptop is unavailable visitors can read public information or find
  a contact link. Sign-in, workshops, live orders, payments, and private
  File Folder records need the laptop and authoritative data. No phone or
  second application host is configured for production.

## Browser maintenance notice
On selected app document navigations, an unavailable origin produces a static
`503` page saying “System in maintenance. Please try again later.” The Worker
does not collect input, redirect session-bearing traffic, persist a response
or change what a healthy origin serves. API calls, form submissions, assets,
provider callbacks and webhooks do not receive the maintenance HTML.

Test the Worker version on the existing isolated origin-down staging route
before applying it to the production zone. Preserve the two existing public
routes and add only approved app route prefixes, such as `/login*`, `/register*`,
`/client*`, `/admin*` and `/weave/*`. Check the zone for more-specific routes
before adding anything; do not add a blanket hostname route. Once live,
verify fresh browser navigation, unrelated machine traffic, and the unchanged
public redirects. Verify the healthy sign-in path when the laptop is back.
Rollback uses the previous Worker version and removes only newly added routes.

## Use during an incident

1. Download the recovery checklist before an outage; the workshop needs the
   laptop too. Bookmark `https://weave-of-presence-public.pages.dev/` and share
   the direct File Folders link above if queries or existing site cookies keep
   a main-domain link from redirecting.
2. Check both public routes in a clean browser on a separate connection. On the
   laptop, confirm power and internet, then sign into Windows.
3. Close the incident only after the main app readiness check reports the
   database, accounts and media as ready and the public sign-in page opens.
   Download a timestamped observation if the laptop operator needs evidence.
4. Use Release Workshop for a release or rollback, not to test a connection.
   Never intentionally interrupt the only production origin without explicit
   operator approval.

`node --test tests/hosting-continuity.mjs` checks the routing/API boundaries
and the classifications. An isolated, disconnected test tunnel can verify
the real Cloudflare failure separately from healthy production. Passing
local tests does not change live traffic.

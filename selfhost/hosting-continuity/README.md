# A Time: hosting continuity
- With the Windows laptop powered and connected, keep the verified local app,
  database, and existing tunnel. A separate recovery task may periodically
  restart the established connector when its ready endpoint fails and the
  exact pinned application is healthy; never run two origin writers. Do not
  override battery, lid, or sleep preferences without operator approval.
- The existing independent public page stays available without the laptop.
  The optional edge module redirects only anonymous GET/HEAD visits to the
  homepage or exact `/file-folder-preview` on clear origin failure. The latter goes
  straight to the File Folders section of Pages. That public page also contains
  the Flame overview and company contact. Nothing loads the live catalog, submits
  forms, handles accounts or takes payments while the host is off. It does not cache or replay any request,
  forward credentials to the public page, or alter login, API and webhook
  traffic. Test on a temporary Cloudflare route before requesting main DNS
  or routing approval; commission only the exact homepage and File Folder preview paths (not an all-paths wildcard).
  Verify unavailable origin, normal origin, sign-in
  and webhook pass-through, and rollback by removing the test route.
- Sign-in, company records, payments and workshops require an active app
  and authoritative database/uploads. For phone takeover, verify the
  approved release, independent Weave-owned stores (not copies on each
  device), role-specific acceptance, one write authority, and failback.
- The Workshop may be unavailable if the app is offline. Keep the independent
  public link and recovery instructions available outside the laptop.
- Run `node --test tests/hosting-continuity.mjs` to exercise the drill policy.
  Passing tests do not commission the Worker or a secondary host.

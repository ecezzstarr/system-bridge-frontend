# Weave’s independent app distribution

The public System Store (`/system-store`) is the official distribution surface. The existing company app remains at `/system-store/weave` and `/download`, through the main app manifest and live backend. Existing approved Client versions, hosted packages, paid boundaries and Administrations review are unchanged. A Client submission is not a company app.

Official offline tools are first-party repository releases. The catalogue enumerates them independently of the Client database. Each app has a fixed slug, version, separate installation identity and narrowly scoped worker. Users can open and install at its official listing, or download the corresponding standalone HTML copy. HTML downloads are attachments, never remote third-party redirects. Downloaded files and hosted installations should not be assumed to share storage. Neither app sends its entries to the server; exports are clear-text JSON for the user to keep, not a sync or restore service.

## Release checklist

1. Add a first-party catalogue entry only for an app whose code and publisher have been reviewed. Keep the slug stable across releases. Never put customer-supplied executable code on the trusted company origin as a first-party app.
2. Increment the app’s version and worker release number when modifying its behavior. Keep the company service worker network-current and do not clear other apps’ caches.
3. Run the Store, main PWA and first-party checks. On an Android phone, use System Store → listing → Open/install. Add and reload a sample entry, open the installed app offline after its first online load, and check the downloadable file independently. Test the Client catalogue separately.
4. Publish through the normal Weave Release Workshop. The System Store catalogues live releases; it does not install Android binaries, send data to Google Play, or expose the private Phone Runtime.

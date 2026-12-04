# Google Play preparation: Weave of Presence

Status: **not approved for upload**. This preparation is for the customer- and staff-facing company app at https://weavingsystem.online, not the private Administrations Phone Runtime (`com.weave.phone.runtime`). Do not upload the companion APK.

## Submission brief

- Listing name: **Weave of Presence**
- Developer identity: **THE WEAVE OF PRESENCE LTD**; use the matching CAC identity and verified organization contacts when setting up Play Console.
- Short description: **Your Weave workplace for Clients, Agents and Bridgers.**
- Description draft: **Weave of Presence brings your company workspace to your phone. Clients can access their File Folder workspace. Agents and Bridgers can sign in to their role dashboards and continue their work. Available features depend on your account and assigned role.**
- Proposed package (not registered): `online.weavingsystem.app`. Confirm ownership and availability before the first upload; package names are permanent for an app.
- Public privacy URL: https://weavingsystem.online/privacy. Review the text against the exact build and privacy contact before submitting.
- Icon candidate: `public/play/weave-app-512.png` from the existing official app mark. Feature graphic candidate: `public/play/weave-feature-graphic.png` (1024×500). Still needed: at least two true phone screenshots from the reviewed build. Use test data, not live customer details. Do not advertise omitted features or use images of the server companion.

## 1. Verify the organization and establish release ownership

Create or verify the **organization** account in [Play Console](https://play.google.com/console/) with the correct corporate Google payments profile, D-U-N-S number, verified business contact details and owner. Confirm the exact document types on [Google’s Nigeria verification page](https://support.google.com/googleplay/android-developer/answer/15633622?co=GENIE.CountryCode%3DNG&hl=en). Google lists a one-time US$25 registration fee for new accounts and supports Nigerian developer and merchant registration. Do not register a duplicate account. The personal-account closed-test rule (12 continuously opted-in testers for 14 days for qualifying new personal accounts) is not a substitute for organization verification.

## 2. Establish the public feature boundary before packaging

The repository contains an installable web app, not a Play-ready company bundle. The least duplicative candidate, if it passes review, is a **Trusted Web Activity** (TWA; a signed Android app opening a verified company web experience). It is not a justification for packaging every live website route. If web routes cannot be reliably restricted and tested over the full navigation surface, use a dedicated public Android experience instead. Use a distinct approved entry point with meaningful client and staff functions, not a splash screen or a launcher that merely sends the reviewer to the website.

| Code areas to verify | First release gate |
|---|---|
| Flame plans (`/api/flame-subscription`), File Folders and System Store, digital access or staff entry fees | Produce a SKU-by-SKU classification. Digital purchases that unlock app features must use Google Play Billing where required. Otherwise offer access to already-acquired entitlements with no checkout, upgrade prompt or external purchase link in the app, subject to policy. Verify every deep link and redirect. |
| Food Store and real-world delivery | Separate physical goods and services from digital access. Keep permissible physical payments only on clearly physical checkout paths. |
| Deposit, Wallet, System Switch, withdrawals, loans and legacy TRX/crypto paths | Complete the Financial features declaration for the app’s real scope. Keep these paths out of the first release until country-specific policy, licensing and the money flow have been reviewed. Never assume that a hidden menu or a renamed feature removes the underlying behavior. |
| A Time, Eight, release/deploy and phone provisioning | Keep private operator tooling separate from the public app. Enforce permissions on the server; do not store deployment credentials in the APK. |
| Flame responses, generated media and member-uploaded content | Audit in-app reporting and moderation for the actual released surfaces. If generative AI is included, provide reporting/flagging without leaving the app. Review user-generated content policy where content is shared with others. |

Capture the approved list of routes, server-side authorization and checkout rules for review. Test external navigation, deep links, referrals, alternate domains, redirects, direct checkout URLs and logged-in role differences. A web-only release to the same origin can affect the Play app; repeat the release checks when changing a launch surface or a payment route.

## 3. Build and verify the artifact

- Target **Android 16 (API 36)** under the current new-app rule. Supply a signed Android App Bundle (`.aab`) using the company's upload key and Play App Signing. Do not submit an unsigned or debug artifact. Test Android 16 launch, back navigation, insets, sign-in, poor-network behavior and payment paths. Verify 16 KB page-size compatibility, including transitive native libraries, if present in the bundle.
- After Play Console generates the **app-signing** SHA-256 certificate fingerprint (not the upload certificate), configure `WEAVE_PLAY_APP_SIGNING_SHA256` on the verified company host, using the actual release certificate. The website association endpoint stays unavailable until the value is configured. For TWA, the Android build must reciprocally name https://weavingsystem.online. Confirm `/.well-known/assetlinks.json` returns HTTP 200 with JSON, without redirects, and test a Play-signed internal-track install on Android. If suffixes/additional origins are necessary, verify each separately rather than granting them by default.
- Use synthetic accounts/money for internal tests. Check critical paths on a real Android handset before asking for production review.
- Ordinary PWA installation remains available at https://weavingsystem.online/download; it is not evidence of a Play release.

## 4. Complete App content and Store listing

- In-app **and** public account-deletion request paths for an app that allows account creation. Provide a working public URL not gated by login, an in-app settings entry, identity verification, an owned queue and a process that deletes associated data while documenting lawful exceptions. Do not use a general Support link or merely deactivate the account. Provide steps for any prerequisite such as subscription cancellation and verify that a test request is processed.
- Update the public and in-app privacy notice for actual collected/shared data, purposes, security, retention and deletion. Inventory suppliers/SDKs and web integrations before completing **Data safety**. Review auth, messages, media, device telemetry, notifications and financial records against actual handling. Complete ads, target audience, content rating, financial features and any other declarations.
- In **App access**, supply working reviewer instructions and test credentials covering the released staff and client routes. Do not require an invitation, one-time code, payment, or access to real personal data for reviewer walkthrough. Preserve production access control.
- Complete title, descriptions, category, support contact, icon, feature graphic and screenshots. Read the current [Play asset specification](https://support.google.com/googleplay/android-developer/answer/9866151?hl=en-NG) before exporting.

## Primary references (checked December 4, 2026)

[Target API](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en-en) · [16 KB compatibility](https://developer.android.com/guide/practices/page-sizes) · [Play signing](https://support.google.com/googleplay/android-developer/answer/9842756) · [Organization account](https://support.google.com/googleplay/android-developer/answer/13628312?hl=en-NG) · [Nigeria support](https://support.google.com/googleplay/android-developer/answer/9306917?hl=en) · [Payments](https://support.google.com/googleplay/android-developer/answer/9858738?hl=en) · [Financial declaration](https://support.google.com/googleplay/android-developer/answer/13849271?hl=en) · [Account deletion](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en) · [AI content](https://support.google.com/googleplay/android-developer/answer/13985936?hl=en) · [TWA](https://developer.chrome.com/docs/android/trusted-web-activity/integration-guide).

# Weave Phone Runtime

This is Weave's native Android companion, not a terminal emulator or a bundled Termux installer. It is a first, restricted runtime profile: a locally initiated rehearsal of the approval and health-check lifecycle. It does not run the real Weave application, arbitrary Linux packages, Node, PyTorch, or Docker.

## Flow on an Android test phone

1. Open Personal Flame and say **Set up this phone**. From the Phone Setup Workshop, open the installed Weave Phone Runtime, or open it from the Android launcher.
2. Tap **Request Administrations approval**. The app creates a fresh 256-bit secret in memory and opens the same Weave workshop with only its SHA-256 fingerprint. The phone secret does not go in the browser link, clipboard, a chat or a database.
3. In Weave, sign in as an appointed administrator and explicitly approve this exact phone rehearsal. If sign-in redirected away from the request, reopen it from the app. Approval lasts ten minutes; it is single-use and only works while the approving administrator still qualifies.
4. Return to the same phone app and tap **Verify and start**. Its fixed Weave HTTPS endpoint accepts the exact proof once and grants only the built-in rehearsal profile. The app checks that result for no production approval, then starts and checks its own loopback fixture. It reports only whether the test passed or did not complete. The approving administrator can see this receipt in the open workshop. The receipt is device-reported and is not production evidence. It stops when the app leaves the foreground or the operator taps **Stop local rehearsal**.
5. Treat the displayed result as fixture liveness, never database, account, platform or production readiness. A lost app process means a new setup request. The test app is not a persistent remote worker.

The service exposes only a fixed, non-sensitive JSON health result on an ephemeral 127.0.0.1 port. Neither the incoming Android intent, Flame, the approval body nor the profile response can supply shell commands, binaries, paths, credentials or network targets. There is no WebView, root request, background service or production deploy action.

## Build and verify

Use JDK 17, Gradle 8.9 and Android SDK 35. From this directory run `gradle --no-daemon :app:lintDebug :app:assembleDebug`. The private repository's Android workflow also runs the JVM loopback test and emits a debug APK for review. The debug artifact is not a production-distributed app. A production APK needs Weave's signing identity and a distribution decision; no keys belong in Git. The custom scheme is package-scoped in the browser intent and carries no authority. Use Android verified App Links after establishing the release signing fingerprint.

The Weave web checks include posture plus a PostgreSQL rehearsal of the atomic approval exchange. For on-device acceptance, verify approve → consume, expire, reconnect after process death, press Home to stop, and reject replay. Do not configure the Android phone as production as part of this test.

## Remaining runtime work

The next milestone is a compatible, signed Android workload bundled with the app, verified against the reviewed Weave candidate. Android's current app sandbox is not a drop-in Linux interpreter: do not download arbitrary executable files into writable app storage and run them, request root, or lower the target SDK to bypass protection. Select a supported packaged interpreter or engine with an explicit allowlist, test Android-compatible libraries and resources, then add an independent staging proof. Keep Oracle and the existing Termux path unchanged until the native runtime actually passes that rehearsal.

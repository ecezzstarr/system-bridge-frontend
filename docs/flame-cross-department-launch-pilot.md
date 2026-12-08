# Customer Door launch through Flame

This pilot verifies one durable request rather than changing the company ground,
File Folder 3D environment, or the departments' standalone operations.

1. A Hope Bridger asks Echo to prepare a TikTok post for a Customer Door. Flame
   shows a live case summary and opens the launch workspace. The Bridger
   chooses only a live product offer from a connected Client and can build an
   editable starter caption from that offer, without inventing availability.
2. The Client sees the exact internal draft and approves forwarding it. Without
   that approval, the Agent and A Time cannot see the case. After approval,
   only the assigned active Stability Agent can record availability for the
   exact offer; the Agent does not get the draft. That assertion expires after
   24 hours or on assignment/offer changes and is not a stock reservation.
3. The Bridger explicitly sends the work to A Time. Eight can open the scoped
   review queue. A reviewer claims the case before making an internal decision.
   An inactive or demoted reviewer's outstanding case can be claimed again.
   Approving requires the original offer and Door to be live and an applicable
   Agent availability assertion; unknown stock is not promoted to confirmed.
4. Reopen Echo or the launch workspace. Both read the same durable record. A
   saved case can be closed by its Client, immediately removing Agent and
   reviewer access to that case. Duplicate create requests with the same ID
   do not create another case. Conflicting changes require refreshing.

There is no external account connection, publishing, payment, order placement,
or inventory mutation. Internal approval is not permission to publish and
does not make an old availability assertion current. The pilot does not fix
the separate post-checkout File Folder inbox dispatch path.

Use a synthetic Client, referred Bridger, assigned Agent and Administrations
reviewer. Test without real notifications or customer data:
`WEAVE_SYSTEM_SWITCH_TEST_DATABASE_URL=... node tests/flame-launch-workflow.cjs`
against a disposable database, or set WEAVE_PGLITE_MODULE to a local PGlite
module to run the same route/SQL test in memory.

# Flame provider purchase notices

Release this change with the read-only A Time Flame Provider dashboard
([companion PR #589](https://github.com/ecezzstarr/system-bridge-frontend/pull/589)).
The notice links to `/admin/flame-provider`; it does not carry a purchase ID, wallet
transaction reference, user identity or conversation content.

Before the application release, apply
`migrations/20261221_flame_provider_purchase_notices.sql` as `weave_owner`
against the target database. This migration gives `weave_app` only the column
permissions it needs for the receipt table; the application never runs DDL.
Confirm migration success and signed-in Admin access to the companion page
in the authorized release workflow.

Only committed prepaid purchases qualify. An authenticated checkout replay or
request for its exact receipt can recover a failed notification; ordinary
subscription views and routine chat do not produce notices. Notice failure
does not change settlement or report a failed purchase.

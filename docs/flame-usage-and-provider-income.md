# Flame usage and Administrations' provider income

Flame is Weave's native intelligence and operating instruments. The current prepaid plans are Flame Go ($3 / 300 units), Plus ($9 / 1,200), Pro ($39 / 6,000). These are prepayments, not automatic renewal or guaranteed profit. Administrations is exempt. Existing wallet quotes convert the exact USD plan price to TRX; the approved purchase and company treasury credit are committed atomically, and an identical request reference recovers the prior receipt.

| Supported metered activity | Units per completed operation |
|---|---:|
| Native reply | 1 |
| Advanced/model reply | 5 |
| Workshop operation | 2 |
| Creative image | 50 |
| Written creative content | 5 |

These are existing source-defined prices only. A free navigation/preview or zero-unit operation is not metered. Failed or returned service reservations restore units; active reservations are shown separately. Users can inspect their own recorded activities and approximate number of operations affordable at current balance without buying anything.

A Time's Flame Provider report shows only matching single buyer fee and matching single company ledger earning with exact TRX value and recorded purchase ID. Unmatched or duplicate ledger evidence is flagged, not counted as verified income. It shows gross recorded internal settlements in USD and TRX, 14-day plan breakdowns and monthly UTC+01:00 totals. This is neither bank/crypto cash withdrawal nor profit; external infrastructure, operations and processing costs must be assessed separately. No identities, payment references, personal messages or account balances are exposed. Missing relations or permissions show unavailable instead of zero.

Eight can inspect the same evidence in native chat (“Check Flame provider income” or “Check Flame usage”). It does not purchase or alter units. Use the recorded plan mix and actual completed activity demand to understand usage, rather than charging for free actions or proposing new prices without Administrations review.


## Checkout readiness and provider settlement

The legacy settlement destination is retained unless Administrations explicitly configures `FLAME_TREASURY_USER_ID` to the verified company settlement identity on the production host. Never choose the first administrator or create/credit a replacement wallet automatically. Confirm the destination is an active administrator and has exactly one usable primary wallet with the intended company authority. Changing that setting is a separate protected operational step after verifying the actual production identity and permissions. No real account identifiers belong in public logs or customer-facing errors.

The customer panel checks readiness before showing purchase quotes. A blocked settlement cannot deduct the buyer's balance or supply units; no extra deposit is required. Exact price and TRX quote appear before explicit confirmation. A pending reference remains recoverable even when the company destination is unavailable; the ten most recent receipts remain owner-scoped. The transaction rechecks the destination and buyer under row locks, writes both wallet changes, the prepaid allowance and both ledger entries together, or rolls everything back. Provider settlement status is read-only and reports the reason category to Administrations without showing IDs or balances. New ledger evidence contains a non-raw settlement account fingerprint on both entries, preserving historical revenue across a separately approved destination change. Duplicate or mismatched ledger evidence is excluded from gross reconciled revenue.

On the verified Windows native host, the protected launcher JSON must supply the optional explicit `flameTreasuryUserId` (lowercase internal UUID, never a TRON address or secret). The candidate passes only that validated value into `FLAME_TREASURY_USER_ID`; the canonical host requires the Windows release ledger enabled, while a loopback rehearsal may exercise a synthetic identity. Ambient parent environment values are not imported. An omitted setting preserves the old default and never selects a replacement account. The owner must verify the actual company Administrations role and sole primary ledger wallet before activation.

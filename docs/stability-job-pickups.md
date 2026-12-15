# Stability · Job Pickups

A Time creates a real physical assignment from a customer or commercial relationship. An active Agent receives an in-app offer and can accept or decline. An offer is not earned money. The Agent submits evidence; Administrations verifies completion independently from settlement.

## Example (illustrative, not seeded financial data)
Departmental dues NGN 4,500; transport NGN 2,000; Agent fee NGN 1,500; company charge NGN 1,000; total NGN 9,000. Verified customer receipts of NGN 6,000 leave NGN 3,000 outstanding. Agent payout of NGN 1,500 is recorded separately and must not imply the customer settled. Company charge is quoted, not a statement of collected profit.

## Operating boundaries
- Direct offers to selected Agents; existing food stock, referrals and regional duty records remain separate.
- Administrations controls quoted terms and financial records. Regional Managers can supervise jobs of directly assigned Agents. Assistants' delegation is not enabled until explicit permissions are defined.
- Payment records require actual external reference and a reconciliation note. No wallet credit or bank transfer occurs.
- Evidence is a note/reference, not an uploaded file or independent bank confirmation. The expense quote and advance are not actual expense reconciliation. Receipt PDF generation, customer portal, refunds, reoffer of declined jobs, multi-Agent broadcast, and device push are not in this initial scope.
- Do not enter unnecessary customer personal data or unverified account details. Review any prepayments on declined jobs manually; do not treat them as income.
- All amounts are whole NGN for this first implementation, not foreign currency or fractional naira.

## Verification before release
Test against staging PostgreSQL with admin, active Agent, unrelated Agent, and approved Regional Manager accounts. Verify offer notification, authorized visibility, accept/decline, expired offer rejection, submission, review, duplicate external reference rejection, partial payment, separate payout, and unauthorized requests. Confirm page discovery and notification link on mobile. Run repository typecheck/build and CI. No real funds should move during tests.

# Hope — Prospect Market, Bridging and Carrier

## One market, two types of prospect work

The Prospect Market at `/weave/market/prospects` keeps the existing free daily-number candidate and package workflow under **Browse Packages · Numbers**. **Paid profile jobs** is the default Bridger view. Administrations publishes the platform (Threads, TikTok, Instagram, Facebook, X, a business website or any other public web channel), public username/identifier, public profile URL, occupation and fixed ₦1,000 / ₦5,000 / ₦10,000 reward from `/admin/bridging`. Search and pagination cover published profiles across platforms. The old `/bridger/bridging` path redirects to the same market.

## Commissioned Bridging

1. An active Bridger claims a company-published profile job without paying for it. One worker per job.
2. The worker contacts the prospect respectfully and establishes a willing connection. The worker submits a screenshot (PNG/JPEG/WebP, up to 3 MB), the agreed contact channel and a note. Sending a message without a reply is not completion. The screenshot is stored privately, not in public media.
3. An independent Bridger holding both an approved Mandate appointment and an active ordinary Regional Manager appointment takes the review. They view the screenshot, interact with the actual prospect and record their confirmation. They can return incomplete evidence instead. Administrations cannot substitute its own confirmation for the Mandate's.
4. An approved independent Forensics Bridger sees the confirmed reward in the Carrier credit queue at `/weave/carrier/bridging`. Forensics reviews the screenshot and Mandate's confirmation, then credits the fixed NGN reward equivalent to the Bridger's existing primary System Switch wallet. The job price, server rate, wallet update, ledger entry, earnings profile and job payment status are recorded in one transaction. This is an internal wallet credit, not an external bank transfer. It does not depend on a File Folder sale. A later declined sale does not cancel an earned reward.
5. Separately, the Mandate continues commercial interaction through their existing Bridge AI purchase path and hands the case to the approved Attorney (existing department key `lawyer`).
6. The Attorney records agreed File Folder terms and agreed purchase contact. Approved Forensics examines the existing verified purchase/deposit. It must already be confirmed/approved through the existing payment verification flow, attributed to the Mandate, confirmed after connection verification, match the agreed buyer contact, and have an issued File Folder. This completes the sale case without changing existing purchase commissions.

## Authorization and accounting

Ordinary company Bridging work does not require Agentic-Bridger Lifestyle attainment; Carrier positions use the existing approved appointments and active Lifestyle rules. The original Bridger cannot confirm their own connection or credit their own job. The confirming Mandate cannot also credit its reward. Forensics retains the existing independent File Folder verification rule.

The existing wallet stores System Switch using the historical balance_trx and Flame Coin ledger identifiers. NGN reward conversion uses the same live/configured fallback TRX/NGN rate service as staff referral bonuses. The original NGN price, rate, rate source, wallet amount and unique credit ledger ID remain recorded. Client-provided amounts are never used to calculate the credit. No new bank transfer or external payment integration is created.

Screenshots are private, authenticated evidence accessible only to Administrations, the assigned Bridger, the assigned approved Mandate and the independent approved Forensics credit reviewer. The submission checks file size and raster signature; the human reviewers determine the actual content and connection. No scraping, automated messaging or public publication of screenshot evidence is introduced.

Runtime schema initialization uses the same idempotent SQL as the migration. The code locks the job, checks live position approvals inside the transaction, and locks the primary wallet. Existing commission, File Folder tier/pricing, Arena and food Carrier behavior is preserved.

Regression: `node tests/hope-bridging-carrier.cjs` runs the actual service and wallet-credit logic with a transaction double. Before live rollout, verify database migration, concurrent claims/credits, mobile screenshot upload and real reward/ledger reconciliation on a disposable PostgreSQL environment.

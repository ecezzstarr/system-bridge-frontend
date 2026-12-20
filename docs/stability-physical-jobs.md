# Stability physical jobs and obstacle removal

A physical job is company work in Stability. It is separate from food stock, Hope's online Bridging, and employment for a Client enterprise through Lifestyle/Legion. Bank deposits with original receipts, document pickup and local errands belong here. Use existing Reach and Delivery records so the requester keeps the same private tracking code.

1. Forensics records actual task costs, transport, Agent fee and Company charge. Mandate issues the quote; the requester accepts it.
2. When full payment is the obstacle, Mandate refers the errand to an active Regional Manager. The manager records the deferred amount, due date and terms. The requester explicitly accepts or declines the exact terms. Mandate records what actually arrived and confirms coverage for the deferred portion before releasing the work. The offer alone is neither payment nor funding.
3. Mandate assigns the job or publishes a job category, town, Agent fee and transport to the named region. Only eligible Stability Agents assigned to that region can claim it. Exact instructions are visible only to the assigned Agent and authorized operations staff. The Client's payment terms are not part of the Agent queue.
4. The Agent records movement and supplies a private reference for an original receipt or handoff record. Keep and return originals through authorized channels; the workspace records references rather than uploading or forwarding documents. Forensics can verify or return the evidence. An image cleaned up in a way that changes the document is not the original.
5. Forensics separately records actual Agent fee payment and repayment by the requester, against verified references and exact amounts. Neither screen transfers funds. A completed job can have an Agent already paid and a Client balance still outstanding. No automatic collections, interest, balance deductions, or changes to the original quote are included.

## Study finding

Regional Manager obstacle removal changes when participation can happen, not the facts of whether it did happen or who has already paid. A private need can move from a person to authorized company work without exposing the person's full circumstances. Each recipient needs only the part they act on: consent and terms for the requester; fee and work instructions for the Agent; original evidence and independent settlement for Forensics.

## Release and verification

Apply `migrations/20261220_stability_physical_jobs.sql` as the database owner and grant the configured app role its normal scoped access before activating a release. Reapplying is safe. Test the three views from Agent Work, the Regional Manager workspace and Reach operations on a disposable database and phone-width browser; confirm the tracker's request and work status separately. The automated PostgreSQL route regression uses synthetic data only. It does not move funds or read or attach live receipts.

# A Time — Network Continuity pilot

Phase 1 is a **proposed** Weave-owned host pilot, not a commercially commissioned connectivity service.
The first production laptop's selected primary carrier is Airtel cellular; the operator's MTN phone
remains an independent recovery channel, not a second installed server interface. Other deployments
choose their own carriers. Confirm a legal active subscription and compatibility before enabling it.

1. At the laptop, follow its manufacturer’s instructions to insert a compatible micro-SIM. Never force the tray.
2. In Windows Network & Internet > Cellular, inspect the SIM and connection; an authorized host operator
   can use read-only `netsh mbn show interfaces` and the corresponding signal/connection queries. Do not
   share subscriber numbers, SIM identifiers, credentials, raw diagnostic dumps or account secrets.
3. Record local readiness and a public check from a different connection. With the owner’s approval,
   turn off the phone hotspot for a controlled trial, verify Windows uses cellular and recheck private
   service readiness, public pages and release identity. Keep a safe way to reconnect.
4. Record consumption over a representative 24-hour window using Windows or carrier usage counters.
   Counters can lag; Windows interface totals may include non-Weave traffic. Do not treat counter absence
   as zero. Compare to carrier balance independently. In Eight, use `estimate network data 2 GB over 24 hours, 30 days`
   (replace the illustrative numbers with actual observed values).
5. Maintain external carrier access and a standby recovery route. Airtel supports data gifting and
   business allocation; customer eligibility and actual balance must be confirmed directly with Airtel.
   No provider API, recharge authorization or actual failover is implemented by this candidate.
6. Run `check network continuity` in appointed Administrations Eight for fixed public observations and the existing owner-scoped, fresh origin receipt (local plus canonical pinned-release readiness). If the private application itself is unreachable, Eight cannot be reached either; use the independent phone and public fallback.
   The existing public probe only evaluates database, accounts and media, not the File Folder-specific readiness check; verify that separately. HTTP readiness does not prove the carrier, SIM, power, data balance, local health or every private
   workflow; the independent public fallback is information only.

Future products require separate host telemetry integration with allowlisted fields and authenticated,
fresh observations; supervised failover tests with two installed network links; carrier-approved recharge
mechanisms with spend caps and receipts; encrypted logs without subscriber identifiers; and measured
availability and data consumption before customer claims. Do not market the pilot as uninterrupted
connectivity. Mobile data requires an actual network and paid/authorized plan; software cannot supply
radio connectivity from a remote phone.

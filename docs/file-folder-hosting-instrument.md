# File Folder: project to public hosting

A Client is able to do actual work from their private File Folder. This refinement adds a website operating instrument to the control room and Part Systems without changing how construction, payments or identity work.

- The operating instrument reads the current authenticated Client's website state, effective member access, aggregate registered-member count and pending private edits. It displays a public address only for a published record. A missing or failed connection is not reported as an active website. It does not probe public uptime and does not read or show member email addresses or draft content.
- In Blueprint Foundry, the Client can select an existing platform project and open its own Website Studio. A scoped GET retrieves the project title and purpose from the authenticated File Folder. Other owners' or invalid project IDs return no brief. Choosing **Use project brief** copies the fields into the private editor only; existing work requires an explicit replacement confirmation. No automatic save, publish, acquisition, activation or payment occurs.
- One File Folder still has one structured hosted website. The handoff is a design brief, not a permanent project-specific deployment binding. The Client explicitly saves and confirms public publication, then separately opens member registration. The public site and member accounts remain distinct from Weave accounts, Customer Door and internal Part Systems.
- Custom domain, executable app hosting, account recovery, customer-controlled merchant payments and real network availability remain separate technical gates. No new schema, charges, privileges or financial functions are introduced.

Tests exercise the existing restricted PostgreSQL fixture (owner/staff/inactive, shared site state, private/draft/public/maintenance, cross-owner project scope, member count without identities) and actual phone/desktop workbench routes with synthetic records and no real writes.

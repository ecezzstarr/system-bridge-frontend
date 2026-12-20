# WEAVE production source

Canonical repository: ecezzstarr/system-bridge-frontend, branch main.
Official public domain: https://weavingsystem.online/
Production infrastructure: Weave-owned hardware. Cloud Run and Oracle are retired production targets.

Preserve the existing design, authentication, database adapter, runtime configuration and client data. Use the Administration Release Workshop and verified host-specific release procedure. Windows hosts use the verified Windows package handoff; Linux hosts use the independent self-host release worker. Verify the exact main SHA, local and public health, and affected functionality before declaring a release live. Preserve a healthy rollback release and backups. Never commit secrets or automatically deploy unverified changes.

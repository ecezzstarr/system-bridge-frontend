# Windows backup vault guard
The Windows operator must not promote an application release when a backup inherits unrelated access or when rollback evidence is missing. The vault ACL preflight is read-only and checks a single explicitly identified local backup directory, bounded to 4096 entries by default. It refuses reparse points and partial scans, rejects unexpected owner/allow principals, requires protected root inheritance, and checks the scoped writer, recovery reader and emergency system/administrators entries. SIDs and backup contents are never printed.

Run with PowerShell 7. Use independent non-administrator backup-writer, recovery-reader and application-runtime identities. SID strings alone do not prove group memberships or distinct effective tokens. An ACL observation pass is **not** an authorization to release: under each actual token, create/read a disposable synthetic marker, confirm the recovery reader cannot overwrite it, confirm the runtime and unrelated identities cannot read it, and confirm administrator recovery. Rehearse restore of a verified backup to an isolated database and verify the current release/rollback package. Retain protected off-device copies. Do not weaken production ACLs or use a production vault for tests.

```powershell
.\verify-windows-backup-vault.ps1 -VaultPath <approved-vault> -WriterSid <writer-SID> -RecoverySid <reader-SID> -RuntimeSid <runtime-SID>
```

Only the prepared local operator should configure the identities and destination under an approved maintenance change. This verifier never creates accounts, changes ACLs, performs backup, restarts or transfers a file. If coverage, effective access, or restore is unknown, hold application promotion.

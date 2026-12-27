# Disposable ACL checks only; no production identity, backup or credentials.
$ErrorActionPreference='Stop'
$PSNativeCommandUseErrorActionPreference=$false
$testRoot=[IO.Path]::GetFullPath((Join-Path ([IO.Path]::GetTempPath()) ('weave-guard-fixture-'+[Guid]::NewGuid().ToString('N'))))
$parent=[IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\')
if(-not $testRoot.StartsWith($parent+'\',[StringComparison]::OrdinalIgnoreCase)){throw 'Fixture path outside temp'}
$writer=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value
$reader='S-1-5-21-199001222-199001333-199001444-19801'
$runtime='S-1-5-21-199001222-199001333-199001444-19802'
$system='S-1-5-18';$administrators='S-1-5-32-544'
$guard=Join-Path $PSScriptRoot '../selfhost/verify-windows-backup-vault.ps1'
$inherit=[Security.AccessControl.InheritanceFlags]::ContainerInherit -bor [Security.AccessControl.InheritanceFlags]::ObjectInherit
$none=[Security.AccessControl.PropagationFlags]::None
$allow=[Security.AccessControl.AccessControlType]::Allow
function Rule([string]$Sid,[Security.AccessControl.FileSystemRights]$Rights){
 return [Security.AccessControl.FileSystemAccessRule]::new([Security.Principal.SecurityIdentifier]::new($Sid),$Rights,$inherit,$none,$allow)
}
function Assert-Guard([bool]$Pass,[string]$Code='', [int]$Limit=4096,[string]$Runtime=$runtime){
 $raw=& pwsh -NoProfile -File $guard -VaultPath $testRoot -WriterSid $writer -RecoverySid $reader -RuntimeSid $Runtime -MaxEntries $Limit
 $status=$LASTEXITCODE
 $result=$raw|ConvertFrom-Json
 if($result.aclObservationPassed -ne $Pass -or ($Pass -and $status -ne 0) -or (-not $Pass -and $status -ne 2)){throw 'Unexpected ACL result'}
 if($Code -and $Code -notin $result.issueCodes){throw 'Missing expected finding'}
 if($result.effectiveTokenAccess -ne 'not-verified' -or $result.restore -ne 'not-verified' -or $result.deploymentAuthorized -ne $false){throw 'Guard must not authorize deployment'}
}
try{
 [void](New-Item -ItemType Directory -Path $testRoot)
 $acl=[Security.AccessControl.DirectorySecurity]::new()
 $acl.SetOwner([Security.Principal.SecurityIdentifier]::new($writer))
 $acl.SetAccessRuleProtection($true,$false)
 $acl.AddAccessRule((Rule $system 'FullControl'))
 $acl.AddAccessRule((Rule $administrators 'FullControl'))
 $acl.AddAccessRule((Rule $writer 'Modify'))
 $acl.AddAccessRule((Rule $reader 'ReadAndExecute'))
 Set-Acl -LiteralPath $testRoot -AclObject $acl
 Set-Content -LiteralPath (Join-Path $testRoot 'synthetic-marker.txt') -Value 'no actual backup'
 Assert-Guard $true
 Assert-Guard $false 'entry-limit' 1
 Assert-Guard $false 'distinct-role-sids-required' 4096 $writer
 $changed=Get-Acl -LiteralPath $testRoot
 $changed.AddAccessRule((Rule 'S-1-1-0' 'ReadAndExecute'))
 Set-Acl -LiteralPath $testRoot -AclObject $changed
 Assert-Guard $false 'unapproved-principal'
 Set-Acl -LiteralPath $testRoot -AclObject $acl
 $changed=Get-Acl -LiteralPath $testRoot
 $changed.SetAccessRule((Rule $reader 'Modify'))
 Set-Acl -LiteralPath $testRoot -AclObject $changed
 Assert-Guard $false 'reader-rights-not-scoped'
 Set-Acl -LiteralPath $testRoot -AclObject $acl
 Assert-Guard $true
 Write-Output 'PASS: vault ACL allowlist, role distinction, bounded scan, reader rights, no deployment authorization'
}finally{
 if(Test-Path -LiteralPath $testRoot){
  $resolved=(Resolve-Path -LiteralPath $testRoot).Path
  if($resolved -ne $testRoot -or -not $resolved.StartsWith($parent+'\',[StringComparison]::OrdinalIgnoreCase)){throw 'Unexpected fixture path'}
  Remove-Item -LiteralPath $resolved -Force -Recurse
 }
}

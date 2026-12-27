# Read-only Windows backup-vault ACL preflight. Does not create, copy, lock
# or read the contents of a backup. An ACL pass is NOT effective-token proof.
[CmdletBinding()]
param(
 [Parameter(Mandatory)][string]$VaultPath,
 [Parameter(Mandatory)][string]$WriterSid,
 [Parameter(Mandatory)][string]$RecoverySid,
 [Parameter(Mandatory)][string]$RuntimeSid,
 [ValidateRange(1,10000)][int]$MaxEntries=4096
)
$ErrorActionPreference='Stop'
$system='S-1-5-18'
$administrators='S-1-5-32-544'
$issues=[Collections.Generic.HashSet[string]]::new()
$checked=0
$scanComplete=$false
function Add-Issue([string]$Code){[void]$issues.Add($Code)}
function Test-EntryAcl($Entry,[bool]$Root){
 if($Entry.Attributes -band [IO.FileAttributes]::ReparsePoint){Add-Issue 'reparse-point';return $false}
 $acl=Get-Acl -LiteralPath $Entry.FullName
 if($Root -and -not $acl.AreAccessRulesProtected){Add-Issue 'root-inheritance-enabled'}
 $owner=$acl.GetOwner([Security.Principal.SecurityIdentifier]).Value
 if($owner -notin @($system,$administrators,$WriterSid)){Add-Issue 'unexpected-owner'}
 $rights=@{}
 foreach($rule in $acl.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])){
  $sid=$rule.IdentityReference.Value
  if($sid -notin @($system,$administrators,$WriterSid,$RecoverySid)){Add-Issue 'unapproved-principal';continue}
  if($rule.AccessControlType -ne [Security.AccessControl.AccessControlType]::Allow){Add-Issue 'deny-rule-needs-review';continue}
  # Inherit-only ACEs do not establish permissions on this object.
  if($rule.PropagationFlags -band [Security.AccessControl.PropagationFlags]::InheritOnly){continue}
  $rights[$sid]=[int64]$rights[$sid] -bor [int64]$rule.FileSystemRights
 }
 $read=[int64][Security.AccessControl.FileSystemRights]::ReadAndExecute -bor [int64][Security.AccessControl.FileSystemRights]::Synchronize
 $write=[int64][Security.AccessControl.FileSystemRights]::Modify -bor [int64][Security.AccessControl.FileSystemRights]::Synchronize
 $full=[int64][Security.AccessControl.FileSystemRights]::FullControl
 if(([int64]$rights[$system] -band $full) -ne $full -or ([int64]$rights[$administrators] -band $full) -ne $full){Add-Issue 'emergency-recovery-rights-missing'}
 if(([int64]$rights[$WriterSid] -band $write) -ne $write -or ([int64]$rights[$WriterSid] -band (-bnot $write)) -ne 0){Add-Issue 'writer-rights-not-scoped'}
 if(([int64]$rights[$RecoverySid] -band $read) -ne $read -or ([int64]$rights[$RecoverySid] -band (-bnot $read)) -ne 0){Add-Issue 'reader-rights-not-scoped'}
 return $true
}
try{
 if(-not [IO.Path]::IsPathFullyQualified($VaultPath) -or $VaultPath -notmatch '^[A-Za-z]:\\'){throw 'path'}
 $fullPath=[IO.Path]::GetFullPath($VaultPath)
 if($fullPath -eq [IO.Path]::GetPathRoot($fullPath)){throw 'path'}
 foreach($sid in @($WriterSid,$RecoverySid,$RuntimeSid)){
  $parsed=[Security.Principal.SecurityIdentifier]::new($sid)
  if($parsed.Value -cne $sid -or $sid -notmatch '^S-1-5-21-(\d+-){3}\d+$'){throw 'role'}
 }
 if(@(@($WriterSid,$RecoverySid,$RuntimeSid)|Select-Object -Unique).Count -ne 3){throw 'role'}
 $entry=Get-Item -LiteralPath $fullPath -Force
 if(-not $entry.PSIsContainer -or $entry.PSProvider.Name -ne 'FileSystem'){throw 'path'}
 # Reject alternate/reparse paths, including ancestors. Avoid following a
 # junction into other storage when traversing the explicitly named vault.
 $ancestor=$entry
 while($ancestor){if($ancestor.Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'reparse'};$ancestor=$ancestor.Parent}
 $stack=[Collections.Generic.Stack[object]]::new()
 $stack.Push($entry)
 while($stack.Count -gt 0){
  if($checked -ge $MaxEntries){Add-Issue 'entry-limit';break}
  $item=$stack.Pop();$checked++
  if(Test-EntryAcl $item ($checked -eq 1)){
   if($item.PSIsContainer){
    $remaining=$MaxEntries-$checked-$stack.Count
    foreach($child in @(Get-ChildItem -LiteralPath $item.FullName -Force|Select-Object -First ($remaining+1))){
     if(($checked+$stack.Count) -ge $MaxEntries){Add-Issue 'entry-limit';break}
     $stack.Push($child)
    }
   }
  }
 }
 $scanComplete=-not ($issues.Contains('entry-limit') -or $issues.Contains('reparse-point'))
}catch{
 switch($_.Exception.Message){
  'role'{Add-Issue 'distinct-role-sids-required'}
  'path'{Add-Issue 'explicit-local-vault-required'}
  'reparse'{Add-Issue 'reparse-point'}
  default{Add-Issue 'inspection-unavailable'}
 }
}
$result=[ordered]@{
 aclObservationPassed=($scanComplete -and $checked -gt 0 -and $issues.Count -eq 0)
 complete=$scanComplete
 entriesChecked=$checked
 issueCodes=@($issues|Sort-Object)
 effectiveTokenAccess='not-verified'
 restore='not-verified'
 deploymentAuthorized=$false
}
$result|ConvertTo-Json -Compress
if(-not $result.aclObservationPassed){exit 2}

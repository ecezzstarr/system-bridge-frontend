#requires -Version 5.1
# Windows CI: parse guarded script, extract selected pure functions only.
# No top-level worker invocation, real database, startup task, or app process.
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
if($env:OS-ne'Windows_NT'){throw 'Windows CI only'}
$source=Join-Path (Split-Path -Parent $PSScriptRoot) 'selfhost\windows-release-preparation.ps1'
$tokens=$null;$errors=$null
$ast=[System.Management.Automation.Language.Parser]::ParseFile($source,[ref]$tokens,[ref]$errors)
if($errors.Count){throw ('Preparation worker parsing failed: '+($errors[0].Message))}
$allowed=@('Assert-Regular','Assert-PrivateDirectory','Assert-Digest','Assert-PreparationPlan','Test-PreparationPower','Get-PreparationLedgerQuery','Assert-QueuedApprovalResult','Assert-StagedReceipt')
foreach($name in $allowed){
 $f=@($ast.FindAll({param($n)$n-is[System.Management.Automation.Language.FunctionDefinitionAst] -and $n.Name-ceq$name},$true))
 if($f.Count-ne1){throw ('Expected exactly one testable function: '+$name)}
 . ([scriptblock]::Create($f[0].Extent.Text))
}
function Assert-True([bool]$Value,[string]$Case){if(!$Value){throw ('Failed: '+$Case)}}
function Assert-Throws([scriptblock]$Check,[string]$Case){
 $threw=$false;try{& $Check}catch{$threw=$true};if(!$threw){throw ('Expected refusal: '+$Case)}
}
$target='a'*40;$previous='b'*40;$digest='c'*64
$plan=[pscustomobject]@{jobId='10000000-0000-4000-8000-000000000001';targetSha=$target;previousSha=$previous;workflowRun=123;artifactId=456;archiveBytes=94480360;archiveSha256=$digest;manifestFiles=12802;nodeSha256=$digest;psqlSha256=$digest;stagerSha256=$digest;expiresAtUnix=[DateTimeOffset]::UtcNow.AddMinutes(10).ToUnixTimeSeconds()}
Assert-PreparationPlan $plan $target
$q=Get-PreparationLedgerQuery $plan $target
foreach($required in @("id='$($plan.jobId)'::uuid","status='queued'","target_sha='$target'","previous_sha='$previous'","details->>'runId'='123'","details->>'artifactId'='456'","details->>'artifactDigest'='sha256:$digest'","worker_key IS NULL","lease_token IS NULL")){
 Assert-True ($q.Contains($required)) ('exact query '+$required)
}
Assert-True ($q.StartsWith('SELECT count(*) FROM weave_release_jobs')) 'read-only aggregate query'
Assert-QueuedApprovalResult 0 '1'
foreach($r in @('0','2','1\n1',$null,1)){
 Assert-Throws {Assert-QueuedApprovalResult 0 $r} 'malformed/ambiguous ledger result'
}
Assert-Throws {Assert-QueuedApprovalResult 0 @('1','1')} 'ambiguous multi-row result'
Assert-Throws {Assert-QueuedApprovalResult 1 '1'} 'database error'
Assert-Throws {Get-PreparationLedgerQuery $plan ($target+'; DROP TABLE users')} 'not an exact SHA'
$stale=($plan|ConvertTo-Json|ConvertFrom-Json);$stale.expiresAtUnix=1
Assert-Throws {Assert-PreparationPlan $stale $target} 'expired local authorization'
$bad=($plan|ConvertTo-Json|ConvertFrom-Json);$bad.artifactId='456'
Assert-Throws {Assert-PreparationPlan $bad $target} 'noninteger artifact'
foreach($pct in @(0.4,0.41,1.0)){Assert-True (Test-PreparationPower ([pscustomobject]@{PowerLineStatus='Online';BatteryLifePercent=$pct;BatteryChargeStatus=1})) 'known stable AC above floor'}
foreach($sample in @(
 @{PowerLineStatus='Offline';BatteryLifePercent=1.0;BatteryChargeStatus=1},
 @{PowerLineStatus='Online';BatteryLifePercent=0.399;BatteryChargeStatus=1},
 @{PowerLineStatus='Online';BatteryLifePercent=[double]::NaN;BatteryChargeStatus=1},
 @{PowerLineStatus='Online';BatteryLifePercent=0.9;BatteryChargeStatus=4},
 @{PowerLineStatus='Online';BatteryLifePercent=0.9;BatteryChargeStatus=255})){
 Assert-True (!(Test-PreparationPower ([pscustomobject]$sample))) 'unsafe power rejected'
}
$receipt=[pscustomobject]@{releaseSha=$target;previousSha=$previous;workflowRun=123;artifactId=456;archiveBytes=94480360;archiveSha256=$digest;manifestFiles=12802;jobId=$plan.jobId;stageOnly=$true}
Assert-StagedReceipt $receipt $plan
foreach($case in @('artifactId','releaseSha','stageOnly','manifestFiles','archiveSha256')){
 $bad=($receipt|ConvertTo-Json|ConvertFrom-Json);$bad.$case='changed'
 Assert-Throws {Assert-StagedReceipt $bad $plan} ('mismatched receipt '+$case)
}
$tempRoot=[IO.Path]::GetFullPath((Resolve-Path -LiteralPath ([IO.Path]::GetTempPath())).Path).TrimEnd([char[]]@([IO.Path]::DirectorySeparatorChar,[IO.Path]::AltDirectorySeparatorChar))
if(!$tempRoot -or $tempRoot -match '^[A-Za-z]:
$dir=Join-Path $tempRoot ('weave-preparation-acl-'+[guid]::NewGuid().ToString('N'))
$null=New-Item -ItemType Directory -Path $dir
try{
 $sid=[Security.Principal.WindowsIdentity]::GetCurrent().User
 $system=[Security.Principal.SecurityIdentifier]::new('S-1-5-18')
 $users=[Security.Principal.SecurityIdentifier]::new('S-1-5-32-545')
 $acl=[Security.AccessControl.DirectorySecurity]::new()
 $acl.SetOwner($sid);$acl.SetAccessRuleProtection($true,$false)
 foreach($s in @($sid,$system)){
  $rule=[Security.AccessControl.FileSystemAccessRule]::new($s,'FullControl','ContainerInherit,ObjectInherit','None','Allow')
  $acl.AddAccessRule($rule)
 }
 Set-Acl -LiteralPath $dir -AclObject $acl
 Assert-PrivateDirectory $dir $sid.Value
 $file=Join-Path $dir 'fixture.txt';Set-Content -LiteralPath $file -Value 'synthetic preparation data'
 $fileHash=(Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash
 Assert-Digest $file $fileHash
 Assert-Throws {Assert-Digest $file ('0'*64)} 'wrong local digest'
 $acl=Get-Acl -LiteralPath $dir
 $other=[Security.AccessControl.FileSystemAccessRule]::new($users,'ReadAndExecute','None','None','Allow')
 $acl.AddAccessRule($other);Set-Acl -LiteralPath $dir -AclObject $acl
 Assert-Throws {Assert-PrivateDirectory $dir $sid.Value} 'additional identity denied'
}finally{
 $resolved=[IO.Path]::GetFullPath((Resolve-Path -LiteralPath $dir).Path).TrimEnd([char[]]@([IO.Path]::DirectorySeparatorChar,[IO.Path]::AltDirectorySeparatorChar))
 $expected=[IO.Path]::GetFullPath($dir).TrimEnd([char[]]@([IO.Path]::DirectorySeparatorChar,[IO.Path]::AltDirectorySeparatorChar))
 $parent=(Split-Path -Parent $resolved).TrimEnd([char[]]@([IO.Path]::DirectorySeparatorChar,[IO.Path]::AltDirectorySeparatorChar))
 if($resolved-ine$expected -or $parent-ine$tempRoot -or (Split-Path -Leaf $resolved)-notmatch'^weave-preparation-acl-[a-f0-9]{32}
 Remove-Item -LiteralPath $resolved -Recurse -Force
}
$commands=@($ast.FindAll({param($n)$n-is[System.Management.Automation.Language.CommandAst]},$true))
foreach($command in $commands){
 Assert-True ($command.GetCommandName() -notin @('Invoke-Expression','Start-Process','Start-Service','Stop-Service','Register-ScheduledTask','Invoke-Command')) 'no general release execution capability'
}
$raw=Get-Content -LiteralPath $source -Raw
Assert-True ($raw.Contains('default_transaction_read_only=on')) 'ledger connection read-only'
Assert-True ($raw.Contains('& $node $stager $stage $PlanSha256 $Approve')) 'only fixed reviewed stage-worker invocation'
Assert-True (!$raw.Contains('ARM APP RELEASE')) 'no cutover arm phrase'
Write-Output 'Windows preparation parser and synthetic guards passed. No real host/ledger, rehearsal, install, release or archive execution was invoked.'
){throw 'Refused volume-root synthetic test directory'}
$dir=Join-Path $tempRoot ('weave-preparation-acl-'+[guid]::NewGuid().ToString('N'))
$null=New-Item -ItemType Directory -Path $dir
try{
 $sid=[Security.Principal.WindowsIdentity]::GetCurrent().User
 $system=[Security.Principal.SecurityIdentifier]::new('S-1-5-18')
 $users=[Security.Principal.SecurityIdentifier]::new('S-1-5-32-545')
 $acl=[Security.AccessControl.DirectorySecurity]::new()
 $acl.SetOwner($sid);$acl.SetAccessRuleProtection($true,$false)
 foreach($s in @($sid,$system)){
  $rule=[Security.AccessControl.FileSystemAccessRule]::new($s,'FullControl','ContainerInherit,ObjectInherit','None','Allow')
  $acl.AddAccessRule($rule)
 }
 Set-Acl -LiteralPath $dir -AclObject $acl
 Assert-PrivateDirectory $dir $sid.Value
 $file=Join-Path $dir 'fixture.txt';Set-Content -LiteralPath $file -Value 'synthetic preparation data'
 $fileHash=(Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash
 Assert-Digest $file $fileHash
 Assert-Throws {Assert-Digest $file ('0'*64)} 'wrong local digest'
 $acl=Get-Acl -LiteralPath $dir
 $other=[Security.AccessControl.FileSystemAccessRule]::new($users,'ReadAndExecute','None','None','Allow')
 $acl.AddAccessRule($other);Set-Acl -LiteralPath $dir -AclObject $acl
 Assert-Throws {Assert-PrivateDirectory $dir $sid.Value} 'additional identity denied'
}finally{
 $resolved=(Resolve-Path -LiteralPath $dir).Path
 if((Split-Path -Parent $resolved)-ine$tempRoot -or (Split-Path -Leaf $resolved)-notmatch'^weave-preparation-acl-[a-f0-9]{32}$' -or ((Get-Item -Force -LiteralPath $resolved).Attributes -band [IO.FileAttributes]::ReparsePoint)){throw 'Refused unsafe synthetic test cleanup'}
 Remove-Item -LiteralPath $resolved -Recurse -Force
}
$commands=@($ast.FindAll({param($n)$n-is[System.Management.Automation.Language.CommandAst]},$true))
foreach($command in $commands){
 Assert-True ($command.GetCommandName() -notin @('Invoke-Expression','Start-Process','Start-Service','Stop-Service','Register-ScheduledTask','Invoke-Command')) 'no general release execution capability'
}
$raw=Get-Content -LiteralPath $source -Raw
Assert-True ($raw.Contains('default_transaction_read_only=on')) 'ledger connection read-only'
Assert-True ($raw.Contains('& $node $stager $stage $PlanSha256 $Approve')) 'only fixed reviewed stage-worker invocation'
Assert-True (!$raw.Contains('ARM APP RELEASE')) 'no cutover arm phrase'
Write-Output 'Windows preparation parser and synthetic guards passed. No real host/ledger, rehearsal, install, release or archive execution was invoked.'
 -or ((Get-Item -Force -LiteralPath $resolved).Attributes -band [IO.FileAttributes]::ReparsePoint)){throw 'Refused unsafe synthetic test cleanup'}
 Remove-Item -LiteralPath $resolved -Recurse -Force
}
$commands=@($ast.FindAll({param($n)$n-is[System.Management.Automation.Language.CommandAst]},$true))
foreach($command in $commands){
 Assert-True ($command.GetCommandName() -notin @('Invoke-Expression','Start-Process','Start-Service','Stop-Service','Register-ScheduledTask','Invoke-Command')) 'no general release execution capability'
}
$raw=Get-Content -LiteralPath $source -Raw
Assert-True ($raw.Contains('default_transaction_read_only=on')) 'ledger connection read-only'
Assert-True ($raw.Contains('& $node $stager $stage $PlanSha256 $Approve')) 'only fixed reviewed stage-worker invocation'
Assert-True (!$raw.Contains('ARM APP RELEASE')) 'no cutover arm phrase'
Write-Output 'Windows preparation parser and synthetic guards passed. No real host/ledger, rehearsal, install, release or archive execution was invoked.'
){throw 'Refused volume-root synthetic test directory'}
$dir=Join-Path $tempRoot ('weave-preparation-acl-'+[guid]::NewGuid().ToString('N'))
$null=New-Item -ItemType Directory -Path $dir
try{
 $sid=[Security.Principal.WindowsIdentity]::GetCurrent().User
 $system=[Security.Principal.SecurityIdentifier]::new('S-1-5-18')
 $users=[Security.Principal.SecurityIdentifier]::new('S-1-5-32-545')
 $acl=[Security.AccessControl.DirectorySecurity]::new()
 $acl.SetOwner($sid);$acl.SetAccessRuleProtection($true,$false)
 foreach($s in @($sid,$system)){
  $rule=[Security.AccessControl.FileSystemAccessRule]::new($s,'FullControl','ContainerInherit,ObjectInherit','None','Allow')
  $acl.AddAccessRule($rule)
 }
 Set-Acl -LiteralPath $dir -AclObject $acl
 Assert-PrivateDirectory $dir $sid.Value
 $file=Join-Path $dir 'fixture.txt';Set-Content -LiteralPath $file -Value 'synthetic preparation data'
 $fileHash=(Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash
 Assert-Digest $file $fileHash
 Assert-Throws {Assert-Digest $file ('0'*64)} 'wrong local digest'
 $acl=Get-Acl -LiteralPath $dir
 $other=[Security.AccessControl.FileSystemAccessRule]::new($users,'ReadAndExecute','None','None','Allow')
 $acl.AddAccessRule($other);Set-Acl -LiteralPath $dir -AclObject $acl
 Assert-Throws {Assert-PrivateDirectory $dir $sid.Value} 'additional identity denied'
}finally{
 $resolved=(Resolve-Path -LiteralPath $dir).Path
 if((Split-Path -Parent $resolved)-ine$tempRoot -or (Split-Path -Leaf $resolved)-notmatch'^weave-preparation-acl-[a-f0-9]{32}$' -or ((Get-Item -Force -LiteralPath $resolved).Attributes -band [IO.FileAttributes]::ReparsePoint)){throw 'Refused unsafe synthetic test cleanup'}
 Remove-Item -LiteralPath $resolved -Recurse -Force
}
$commands=@($ast.FindAll({param($n)$n-is[System.Management.Automation.Language.CommandAst]},$true))
foreach($command in $commands){
 Assert-True ($command.GetCommandName() -notin @('Invoke-Expression','Start-Process','Start-Service','Stop-Service','Register-ScheduledTask','Invoke-Command')) 'no general release execution capability'
}
$raw=Get-Content -LiteralPath $source -Raw
Assert-True ($raw.Contains('default_transaction_read_only=on')) 'ledger connection read-only'
Assert-True ($raw.Contains('& $node $stager $stage $PlanSha256 $Approve')) 'only fixed reviewed stage-worker invocation'
Assert-True (!$raw.Contains('ARM APP RELEASE')) 'no cutover arm phrase'
Write-Output 'Windows preparation parser and synthetic guards passed. No real host/ledger, rehearsal, install, release or archive execution was invoked.'

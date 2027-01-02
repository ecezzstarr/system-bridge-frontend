#requires -Version 5.1
<# Owner-local, preparation-only worker. Fixed optional artifact delivery; no database write, supervisor
 invocation, cutover, startup installation, or execution of archive files. #>
[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$BaseDirectory,
 [Parameter(Mandatory=$true)][ValidatePattern('^[a-f0-9]{40}$')][string]$TargetSha,
 [Parameter(Mandatory=$true)][ValidatePattern('^[a-fA-F0-9]{64}$')][string]$PlanSha256,
 [Parameter(Mandatory=$true)][string]$Approve,
 [ValidatePattern('^[a-fA-F0-9]{64}$')][string]$DownloadSha256)
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
function Assert-Regular([string]$Path,[switch]$Directory){
 if($Directory){if(!(Test-Path -LiteralPath $Path -PathType Container)){throw 'Prepared directory missing'}}
 elseif(!(Test-Path -LiteralPath $Path -PathType Leaf)){throw 'Pinned local file missing'}
 if((Get-Item -LiteralPath $Path -Force).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Preparation inputs must not be links or junctions'}
}
function Assert-PrivateDirectory([string]$Path,[string]$Sid){
 Assert-Regular $Path -Directory
 $acl=Get-Acl -LiteralPath $Path
 $allowed=@($Sid,'S-1-5-18')
 if(!$acl.AreAccessRulesProtected -or $acl.GetOwner([Security.Principal.SecurityIdentifier]).Value -ne $Sid -or
  @($acl.Access|Where-Object {$_.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value -notin $allowed}).Count){
  throw 'Preparation directory must be protected for owner and SYSTEM only'
 }
}
function Assert-Digest([string]$Path,[string]$Expected){
 Assert-Regular $Path
 if((Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash-ine$Expected){throw 'Pinned preparation input changed'}
}
function Assert-PreparationPlan($p,[string]$Target){
 $keys=@('jobId','targetSha','previousSha','workflowRun','artifactId','archiveBytes','archiveSha256','manifestFiles','nodeSha256','psqlSha256','stagerSha256','expiresAtUnix')
 $names=@($p.PSObject.Properties.Name)
 if($names.Count-ne$keys.Count -or @($names|Where-Object {$_ -cnotin $keys}).Count){throw 'Unknown preparation plan fields'}
 foreach($k in @('jobId','targetSha','previousSha','archiveSha256','nodeSha256','psqlSha256','stagerSha256')){
  if($p.$k-isnot[string]){throw 'Invalid preparation identity fields'}
 }
 if($p.jobId-cnotmatch'^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$' -or
    $p.targetSha-cne$Target -or $p.previousSha-cnotmatch'^[a-f0-9]{40}$' -or $p.previousSha-ceq$Target){throw 'Invalid exact preparation job identity'}
 foreach($k in @('archiveSha256','nodeSha256','psqlSha256','stagerSha256')){
  if($p.$k-cnotmatch'^[a-fA-F0-9]{64}$'){throw 'Invalid preparation digest'}
 }
 foreach($k in @('workflowRun','artifactId','archiveBytes','manifestFiles','expiresAtUnix')){
  if(($p.$k-isnot[int] -and $p.$k-isnot[long]) -or [long]$p.$k-le0 -or [long]$p.$k-gt9007199254740991){throw 'Invalid preparation number'}
 }
 if($p.archiveBytes-lt80000000 -or $p.archiveBytes-gt150000000 -or $p.manifestFiles-lt12000 -or $p.manifestFiles-ge60000 -or $p.expiresAtUnix-gt4102444800){throw 'Preparation number exceeds bounds'}
 $expiry=[DateTimeOffset]::FromUnixTimeSeconds([long]$p.expiresAtUnix)
 $now=[DateTimeOffset]::UtcNow
 if($expiry-le$now -or $expiry-gt$now.AddHours(24)){throw 'Local preparation approval is expired or too far in future'}
}
function Ready([string]$Url,[string]$Sha){
 try{
  $r=Invoke-RestMethod -Uri $Url -TimeoutSec 10 -MaximumRedirection 0
  if($r.status-ne'ready' -or $r.releaseSha-cne$Sha){return $false}
  foreach($key in @('database','accounts','media','fileFolders')){
   $property=$r.checks.PSObject.Properties[$key]
   if($null-eq$property -or $property.Value-isnot[bool] -or !$property.Value){return $false}
  }
  return $true
 }catch{return $false}
}
function Test-PreparationPower($Power){
 try{
  if($null-eq$Power -or $Power.PowerLineStatus-ne'Online' -or
    ($Power.BatteryLifePercent-isnot[double] -and $Power.BatteryLifePercent-isnot[single] -and $Power.BatteryLifePercent-isnot[int]) -or
    [double]::IsNaN([double]$Power.BatteryLifePercent) -or [double]::IsInfinity([double]$Power.BatteryLifePercent) -or
    $Power.BatteryLifePercent-lt0.40 -or $Power.BatteryLifePercent-gt1 -or
    [int]$Power.BatteryChargeStatus-lt0 -or [int]$Power.BatteryChargeStatus-gt255 -or
    ([int]$Power.BatteryChargeStatus-band246)){return $false}
  return $true
 }catch{return $false}
}
function Assert-PreparationPower {
 if(!(Test-PreparationPower ([System.Windows.Forms.SystemInformation]::PowerStatus))){throw 'Preparation requires AC and at least 40 percent known, non-critical charge'}
}
function Get-PreparationLedgerQuery($Plan,[string]$Target){
 Assert-PreparationPlan $Plan $Target
 return "SELECT count(*) FROM weave_release_jobs WHERE id='$($Plan.jobId)'::uuid AND server_key='weave-windows-origin' AND action='deploy_latest' AND status='queued' AND target_sha='$Target' AND previous_sha='$($Plan.previousSha)' AND started_at IS NULL AND finished_at IS NULL AND worker_key IS NULL AND lease_token IS NULL AND details->>'kind'='windows-operator-v1' AND details->>'runId'='$([long]$Plan.workflowRun)' AND details->>'artifactId'='$([long]$Plan.artifactId)' AND details->>'artifactName'='weave-windows-candidate-$Target' AND details->>'artifactDigest'='sha256:$($Plan.archiveSha256.ToLowerInvariant())'"
}
function Assert-QueuedApprovalResult([int]$ExitCode,$Result){
 if($ExitCode-ne0 -or $Result-isnot[string] -or $Result-cne'1'){throw 'Exact queued owner approval was not verified'}
}
function Assert-StagedReceipt($Receipt,$Plan){
 $keys=@('releaseSha','previousSha','workflowRun','artifactId','archiveBytes','archiveSha256','manifestFiles','jobId','stageOnly')
 $names=@($Receipt.PSObject.Properties.Name)
 if($names.Count-ne$keys.Count -or @($names|Where-Object {$_ -cnotin $keys}).Count){throw 'Invalid preparation receipt fields'}
 foreach($k in @('previousSha','jobId','archiveSha256')){
  if($Receipt.$k-isnot[string] -or $Receipt.$k-ine$Plan.$k){throw 'Preparation receipt identity differs'}
 }
 foreach($k in @('workflowRun','artifactId','archiveBytes','manifestFiles')){
  if(($Receipt.$k-isnot[int] -and $Receipt.$k-isnot[long]) -or [long]$Receipt.$k-ne[long]$Plan.$k){throw 'Preparation receipt package identity differs'}
 }
 if($Receipt.releaseSha-isnot[string] -or $Receipt.releaseSha-cne$Plan.targetSha -or $Receipt.stageOnly-isnot[bool] -or !$Receipt.stageOnly){throw 'Preparation-only receipt required'}
}
if($env:OS -ne 'Windows_NT'){throw 'Windows preparation only'}
$identity=[Security.Principal.WindowsIdentity]::GetCurrent()
if(([Security.Principal.WindowsPrincipal]::new($identity)).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)){throw 'Use existing normal Windows release operator'}
$stageApproval='PREPARE PACKAGE '+$PlanSha256.ToLowerInvariant()
$fetchApproval=if($DownloadSha256){'PREPARE AND FETCH PACKAGE '+$PlanSha256.ToLowerInvariant()+' '+$DownloadSha256.ToLowerInvariant()}else{''}
if(($DownloadSha256 -and $Approve-cne$fetchApproval) -or (!$DownloadSha256 -and $Approve-cne$stageApproval)){throw 'Exact local package preparation approval required'}
Assert-Regular $BaseDirectory -Directory
$base=(Resolve-Path -LiteralPath $BaseDirectory).Path
$local=(Resolve-Path -LiteralPath $env:LOCALAPPDATA).Path
if((Split-Path -Parent $base)-ine$local){throw 'Use reviewed Weave installation directly under account LocalAppData'}
Assert-Regular $local -Directory
$stage=Join-Path $base ('release-checkpoint-'+$TargetSha.Substring(0,7))
Assert-PrivateDirectory $stage $identity.User.Value
$worker=Join-Path $base 'eight-release-preparation'
Assert-PrivateDirectory $worker $identity.User.Value
$planFile=Join-Path $stage 'approved-package-stage-plan.json'
Assert-Digest $planFile $PlanSha256
if((Get-Item -LiteralPath $planFile).Length-gt4096){throw 'Preparation plan exceeds size bound'}
$p=Get-Content -LiteralPath $planFile -Raw|ConvertFrom-Json
Assert-PreparationPlan $p $TargetSha
$stager=Join-Path $worker 'windows-release-stager.cjs'
Assert-Digest $stager $p.stagerSha256
$previous=Join-Path $base ('release-checkpoint-'+$p.previousSha.Substring(0,7))
Assert-PrivateDirectory $previous $identity.User.Value
$previousPackage=Join-Path $previous 'candidate-package'
Assert-Regular $previousPackage -Directory
$node=Join-Path $previousPackage 'node.exe'
Assert-Digest $node $p.nodeSha256
Assert-Regular (Join-Path $base 'runtime-17.12') -Directory
Assert-Regular (Join-Path $base 'runtime-17.12\pgsql') -Directory
Assert-Regular (Join-Path $base 'runtime-17.12\pgsql\bin') -Directory
$pg=Join-Path $base 'runtime-17.12\pgsql\bin\psql.exe'
Assert-Digest $pg $p.psqlSha256
$archive=Join-Path $stage ('artifact-'+[long]$p.artifactId+'-connector.zip')
$download=Join-Path $worker 'windows-release-artifact.cjs'
if($DownloadSha256){Assert-Digest $download $DownloadSha256}
if(!$DownloadSha256 -or (Test-Path -LiteralPath $archive)){
 Assert-Regular $archive
 if((Get-Item -LiteralPath $archive).Length-ne[long]$p.archiveBytes){throw 'Exact locally delivered archive missing or wrong size'}
}
$roles=Join-Path $base 'local-db-roles.xml'
Assert-Regular $roles
Add-Type -AssemblyName System.Windows.Forms
$mutex=[Threading.Mutex]::new($false,('Local\WeavePackagePreparation-'+$identity.User.Value))
$owned=$false
try{
 try{$owned=$mutex.WaitOne(0)}catch [Threading.AbandonedMutexException]{$owned=$true}
 if(!$owned){throw 'Another preparation is in progress'}
 foreach($name in @('candidate-package','candidate-package-preparing','verified-package.json','eight-package-stage-started','resident-cutover-started','resident-rehearsal-started')){
  if(Test-Path -LiteralPath (Join-Path $stage $name)){throw 'Existing preparation requires local inspection; never replay'}
 }
 Assert-PreparationPower;Start-Sleep -Seconds 5;Assert-PreparationPower
 $drive=[IO.DriveInfo]::new([IO.Path]::GetPathRoot($stage))
 if($drive.DriveType-ne[IO.DriveType]::Fixed -or $drive.AvailableFreeSpace-lt2GB){throw 'Preparation requires at least 2 GB free on fixed local disk'}
 if(!(Ready 'http://127.0.0.1:31920/api/health/ready' $p.previousSha) -or !(Ready 'https://weavingsystem.online/api/health/ready' $p.previousSha)){throw 'Exact previous release not ready locally and publicly'}
 # Only an aggregate read of the existing exact queued owner approval. The
 # validated literals cannot inject SQL; existing app role and read-only flag.
 function Assert-CurrentQueuedApproval {
  $role=(Import-Clixml -LiteralPath $roles).weave_app
   if($role-isnot[PSCredential]){throw 'Existing local release role unavailable'}
   $env:PGPASSWORD=$role.GetNetworkCredential().Password
   $env:PGCONNECT_TIMEOUT='5';$env:PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=5000'
   try{
    $query=Get-PreparationLedgerQuery $p $TargetSha
    $result=& $pg -X -w -h 127.0.0.1 -p 55439 -U weave_app -d weave_fresh_candidate -v ON_ERROR_STOP=1 -At -q -c $query
    Assert-QueuedApprovalResult $LASTEXITCODE $result
   }finally{
    Remove-Item Env:PGPASSWORD,Env:PGCONNECT_TIMEOUT,Env:PGOPTIONS -ErrorAction SilentlyContinue
    $role=$null
   }
 }
 Assert-CurrentQueuedApproval
 Assert-PreparationPower;Assert-PreparationPlan $p $TargetSha
 Assert-Digest $planFile $PlanSha256;Assert-Digest $stager $p.stagerSha256;Assert-Digest $node $p.nodeSha256
 $oldOptions=$env:NODE_OPTIONS;$oldPath=$env:NODE_PATH
 try{
  Remove-Item Env:NODE_OPTIONS,Env:NODE_PATH -ErrorAction SilentlyContinue
  if(!(Test-Path -LiteralPath $archive)){
   if(!$DownloadSha256){throw 'Exact package not locally delivered'}
   Assert-Digest $download $DownloadSha256
   $credentialPath=Join-Path $worker 'windows-artifact-read-token.dpapi'
   try{
    Remove-Item Env:WEAVE_ARTIFACT_READ_ONCE -ErrorAction SilentlyContinue
    if(Test-Path -LiteralPath $credentialPath){
     Assert-Regular $credentialPath
     $acl=Get-Acl -LiteralPath $credentialPath
     if($acl.GetOwner([Security.Principal.SecurityIdentifier]).Value-ne$identity.User.Value -or @($acl.Access|Where-Object {$_.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value-notin@($identity.User.Value,'S-1-5-18')}).Count){throw 'Provisioned credential is not owner-private'}
     if((Get-Item -LiteralPath $credentialPath).Length-gt8192){throw 'Invalid provisioned token file'}
     $secret=Get-Content -LiteralPath $credentialPath -Raw|ConvertTo-SecureString
     $env:WEAVE_ARTIFACT_READ_ONCE=[Net.NetworkCredential]::new('',$secret).Password
    }
    & $node $download $stage $PlanSha256
    if($LASTEXITCODE-ne0){throw 'Exact artifact transfer failed or interrupted'}
   }finally{Remove-Item Env:WEAVE_ARTIFACT_READ_ONCE -ErrorAction SilentlyContinue;$secret=$null}
   Assert-PreparationPower;Assert-PreparationPlan $p $TargetSha
   Assert-Digest $planFile $PlanSha256;Assert-Digest $stager $p.stagerSha256;Assert-Digest $node $p.nodeSha256;Assert-Digest $pg $p.psqlSha256
   if(!(Ready 'http://127.0.0.1:31920/api/health/ready' $p.previousSha) -or !(Ready 'https://weavingsystem.online/api/health/ready' $p.previousSha)){throw 'Previous release readiness changed during download'}
   Assert-CurrentQueuedApproval
  }
  Assert-PreparationPower;Assert-PreparationPlan $p $TargetSha
  Assert-CurrentQueuedApproval
  & $node $stager $stage $PlanSha256 $stageApproval
  if($LASTEXITCODE-ne0){throw 'Preparation failed or was interrupted; inspect local record'}
 }finally{
  if($null-ne$oldOptions){$env:NODE_OPTIONS=$oldOptions}
  if($null-ne$oldPath){$env:NODE_PATH=$oldPath}
 }
 $receiptPath=Join-Path $stage 'verified-package.json'
 Assert-Regular $receiptPath
 Assert-StagedReceipt (Get-Content -LiteralPath $receiptPath -Raw|ConvertFrom-Json) $p
 Write-Output 'Exact package staged. Backup, isolated rehearsal, operator cutover and live verification remain required.'
}finally{if($owned){$mutex.ReleaseMutex()};$mutex.Dispose()}

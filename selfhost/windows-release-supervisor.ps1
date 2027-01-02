#requires -Version 5.1
<#
An owner-local continuation of the existing protected Windows app-only release.
It only starts the two exact, independently checked local scripts for a pinned
stage. Nothing from a browser becomes a command, path or script. The existing
A Time running ledger remains the second approval gate. Never run elevated.
#>
[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$BaseDirectory,
 [Parameter(Mandatory=$true)][ValidatePattern('^[a-f0-9]{40}$')][string]$TargetSha,
 [Parameter(Mandatory=$true)][ValidatePattern('^[a-fA-F0-9]{64}$')][string]$PlanSha256,
 [Parameter(Mandatory=$true)][string]$Approve,
 [ValidateRange(5,720)][int]$WaitMinutes=120)
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
function Get-SupervisorDecision([bool]$TargetReady,[bool]$OldReady,[bool]$SafePower,[bool]$Rehearsed,[bool]$RehearsalStarted,[bool]$HandoffReady,[bool]$CutoverStarted){
 if($TargetReady){return 'verify_only'}
 if($CutoverStarted){return 'review_interrupted_cutover'}
 if(!$OldReady -or !$SafePower){return 'wait'}
 if(!$Rehearsed){if($RehearsalStarted){return 'review_interrupted_rehearsal'};return 'rehearse'}
 if(!$HandoffReady){return 'wait'}
 return 'cutover'
}
function Get-ReleasePlanPowerMode($Plan){
 $required=@('targetSha','previousSha','workflowRun','artifactId','archiveBytes','archiveSha256','manifestFiles','rehearsalSha256','cutoverSha256','recoveryKeyDirectory','rehearsalBackupDirectory','powershellSha256','psqlSha256')
 $extended=@($required)+@('powerPolicyVersion','powerPolicySha256')
 $names=@($Plan.PSObject.Properties.Name)
 if($names.Count-eq$required.Count -and !@($names|Where-Object {$_ -cnotin $required}).Count){return 'legacy-ac'}
 if($names.Count-ne$extended.Count -or @($names|Where-Object {$_ -cnotin $extended}).Count){throw 'Unexpected local plan fields'}
 if($Plan.powerPolicyVersion-isnot[string] -or $Plan.powerPolicyVersion-cne'battery-40-runtime-v1' -or $Plan.powerPolicySha256-isnot[string] -or $Plan.powerPolicySha256-cnotmatch'^[a-fA-F0-9]{64}$'){throw 'Invalid battery-aware local plan'}
 return 'battery-40-runtime-v1'
}
function Assert-BatteryCutoverContract([string]$Path){
 # This is only an additional compatibility check. The exact local script and
 # its fail-safe rollback/command deadlines still require independent review.
 $tokens=$null;$errors=$null
 $ast=[System.Management.Automation.Language.Parser]::ParseFile($Path,[ref]$tokens,[ref]$errors)
 if($errors.Count -or $null-eq$ast.ParamBlock){throw 'Battery-aware cutover script must parse with explicit parameters'}
 $parameters=@($ast.ParamBlock.Parameters|ForEach-Object {$_.Name.VariablePath.UserPath})
 if('ReleasePowerPolicyPath' -cnotin $parameters -or 'ReleasePowerPolicySha256' -cnotin $parameters){throw 'Battery-aware cutover parameters missing'}
 $commands=@($ast.FindAll({param($n) $n-is[System.Management.Automation.Language.CommandAst]},$true))
 $verifies=@($commands|Where-Object {
  $e=$_.CommandElements
  $_.GetCommandName()-ceq'Assert-FileDigest' -and $e.Count-eq3 -and $e[1]-is[System.Management.Automation.Language.VariableExpressionAst] -and $e[1].VariablePath.UserPath-ceq'ReleasePowerPolicyPath' -and $e[2]-is[System.Management.Automation.Language.VariableExpressionAst] -and $e[2].VariablePath.UserPath-ceq'ReleasePowerPolicySha256'
 })
 $imports=@($commands|Where-Object {
  $e=$_.CommandElements
  $_.InvocationOperator-eq[System.Management.Automation.Language.TokenKind]::Dot -and $e[0]-is[System.Management.Automation.Language.VariableExpressionAst] -and $e[0].VariablePath.UserPath-ceq'ReleasePowerPolicyPath'
 })
 if(!$verifies.Count -or !$imports.Count){throw 'Battery-aware cutover must independently verify and import the exact policy'}
 $checks=@($commands|Where-Object {$_.GetCommandName()-ceq'Assert-WeaveReleasePower'})
 foreach($phase in @('Preflight','BeforeQuiesce','BeforeSwitch','BeforeStart','BeforeCommit')){
  if(!@($checks|Where-Object {
   $elements=$_.CommandElements
   $found=$false
   for($i=1;$i-lt($elements.Count-1);$i++){
    if($elements[$i]-is[System.Management.Automation.Language.CommandParameterAst] -and $elements[$i].ParameterName-ceq'Phase' -and $elements[$i+1]-is[System.Management.Automation.Language.StringConstantExpressionAst] -and $elements[$i+1].Value-ceq$phase){$found=$true}
   }
   $found
  }).Count){throw ('Battery-aware cutover checkpoint missing: '+$phase)}
 }
 if(!@($ast.FindAll({param($n) $n-is[System.Management.Automation.Language.CommandAst] -and $n.GetCommandName()-ceq'Get-WeaveReleaseForwardBudgetSeconds'},$true)).Count){throw 'Battery-aware cutover deadline integration missing'}
}
function Test-SupervisorReleasePower([string]$Mode,[bool]$Rehearsed,$Power){
 if($Mode-ceq'legacy-ac'){return ($Power.PowerLineStatus-eq'Online' -and $Power.BatteryLifePercent-ge0.30)}
 if($Mode-cne'battery-40-runtime-v1'){throw 'Unknown reviewed release power policy'}
 # Heavy backup/rehearsal stays on AC. Battery-aware mode starts only with
 # independently established rehearsal evidence, and its cutover rechecks.
 if(!$Rehearsed){
  if($Power.PowerLineStatus-ne'Online' -or $Power.BatteryLifePercent-lt0.40){return $false}
  try{
   $first=Get-WeaveReleasePowerSample
   Start-Sleep -Seconds 5
   $second=Get-WeaveReleasePowerSample
   return ($first.Source-ceq'Online' -and $second.Source-ceq'Online' -and (Test-WeaveReleasePowerWindow -Phase Preflight -First $first -Second $second)-ceq'safe')
  }catch{return $false}
 }
 try{
  $tracker=New-WeaveReleasePowerTracker
  Assert-WeaveReleasePower -Phase Preflight -Tracker $tracker
  return $true
 }catch{return $false}
}
function Assert-RegularPath([string]$Path,[switch]$Directory){
 if($Directory){if(!(Test-Path -LiteralPath $Path -PathType Container)){throw 'Local directory missing'}}
 elseif(!(Test-Path -LiteralPath $Path -PathType Leaf)){throw 'Local file missing'}
 if((Get-Item -LiteralPath $Path -Force).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Local release paths must not be links or junctions'}
}
function Assert-FileDigest([string]$Path,[string]$Digest){
 Assert-RegularPath $Path
 if((Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash-ine$Digest){throw 'Local pinned release file changed'}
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
function New-OnceMarker([string]$Path,[string]$Value){
 $bytes=[Text.Encoding]::UTF8.GetBytes($Value)
 $f=[IO.File]::Open($Path,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
 try{$f.Write($bytes,0,$bytes.Length);$f.Flush($true)}finally{$f.Dispose()}
}
if($env:OS -ne 'Windows_NT'){throw 'Windows host only'}
$identity=[Security.Principal.WindowsIdentity]::GetCurrent()
if(([Security.Principal.WindowsPrincipal]::new($identity)).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)){throw 'Use the existing normal Windows release operator account'}
if($Approve -cne ('ARM APP RELEASE '+$PlanSha256.ToLowerInvariant())){throw 'Exact local plan approval required'}
Assert-RegularPath $BaseDirectory -Directory
$base=(Resolve-Path -LiteralPath $BaseDirectory).Path
$local=(Resolve-Path -LiteralPath $env:LOCALAPPDATA).Path
if((Split-Path -Parent $base)-ine$local){throw 'Use the reviewed local Weave installation under this account LocalAppData'}
Assert-RegularPath $base -Directory
$stage=Join-Path $base ('release-checkpoint-'+$TargetSha.Substring(0,7))
Assert-RegularPath $stage -Directory
$allowed=@($identity.User.Value,'S-1-5-18')
$acl=Get-Acl -LiteralPath $stage
if(!$acl.AreAccessRulesProtected -or @($acl.Access|Where-Object {$_.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value -notin $allowed}).Count){throw 'Release stage is not account-only'}
$planFile=Join-Path $stage 'approved-app-release-plan.json'
Assert-FileDigest $planFile $PlanSha256
$plan=Get-Content -LiteralPath $planFile -Raw|ConvertFrom-Json
$powerMode=Get-ReleasePlanPowerMode $plan
foreach($field in @('targetSha','previousSha','archiveSha256','rehearsalSha256','cutoverSha256','recoveryKeyDirectory','rehearsalBackupDirectory','powershellSha256','psqlSha256')){
 if($plan.$field -isnot [string]){throw 'Local plan identity fields must be strings'}
}
foreach($field in @('workflowRun','artifactId','archiveBytes','manifestFiles')){
 $value=$plan.$field
 if($value -isnot [int] -and $value -isnot [long]){throw 'Local plan numeric fields must be JSON integers'}
}
if($plan.targetSha-cne$TargetSha -or $plan.previousSha -notmatch '^[a-f0-9]{40}$' -or $plan.previousSha -ceq$TargetSha -or $plan.recoveryKeyDirectory -notmatch '^release-recovery-key-[a-f0-9]{7}$' -or $plan.rehearsalBackupDirectory-notmatch'^rehearsal-backup-[0-9]{8}$' -or $plan.powershellSha256-notmatch'^[a-fA-F0-9]{64}$' -or $plan.psqlSha256-notmatch'^[a-fA-F0-9]{64}$' -or $plan.archiveSha256-notmatch'^[a-fA-F0-9]{64}$' -or $plan.rehearsalSha256-notmatch'^[a-fA-F0-9]{64}$' -or $plan.cutoverSha256-notmatch'^[a-fA-F0-9]{64}$' -or ([string]$plan.workflowRun)-notmatch'^[0-9]{1,18}$' -or ([string]$plan.artifactId)-notmatch'^[0-9]{1,18}$' -or ([string]$plan.archiveBytes)-notmatch'^[0-9]{1,9}$' -or ([string]$plan.manifestFiles)-notmatch'^[0-9]{1,6}$' -or [long]$plan.workflowRun-le0 -or [long]$plan.artifactId-le0 -or [long]$plan.archiveBytes-lt80000000 -or [long]$plan.archiveBytes-gt150000000 -or [int]$plan.manifestFiles-lt12000){throw 'Invalid exact local app-only release plan'}
$pkg=Join-Path $stage 'candidate-package';Assert-RegularPath $pkg -Directory
$receiptFile=Join-Path $stage 'verified-package.json';Assert-RegularPath $receiptFile
$receipt=Get-Content -LiteralPath $receiptFile -Raw|ConvertFrom-Json
if($receipt.releaseSha-cne$TargetSha -or [long]$receipt.workflowRun-ne[long]$plan.workflowRun -or [long]$receipt.artifactId-ne[long]$plan.artifactId -or [long]$receipt.archiveBytes-ne[long]$plan.archiveBytes -or [int]$receipt.manifestFiles-ne[int]$plan.manifestFiles -or $receipt.archiveSha256-ine$plan.archiveSha256){throw 'Pinned package receipt differs'}
$archive=Join-Path $stage ('artifact-'+[long]$plan.artifactId+'-connector.zip')
Assert-FileDigest $archive $plan.archiveSha256
if((Get-Item -LiteralPath $archive).Length-ne[long]$plan.archiveBytes){throw 'Package byte count changed'}
$rehearsal=Join-Path $stage 'checked-app-only-rehearsal.ps1'
$cutover=Join-Path $stage 'checked-app-only-cutover.ps1'
Assert-FileDigest $rehearsal $plan.rehearsalSha256
Assert-FileDigest $cutover $plan.cutoverSha256
$powerPolicyFile=$null
if($powerMode-ceq'battery-40-runtime-v1'){
 $powerPolicyFile=Join-Path $pkg 'selfhost\windows-release-power.ps1'
 Assert-RegularPath (Split-Path -Parent $powerPolicyFile) -Directory
 Assert-FileDigest $powerPolicyFile $plan.powerPolicySha256
 Assert-BatteryCutoverContract $cutover
 . $powerPolicyFile
}
$vault=Join-Path $base $plan.recoveryKeyDirectory;Assert-RegularPath $vault -Directory
$pwsh=Join-Path $base 'powershell-weave-existing\pwsh.exe';Assert-FileDigest $pwsh $plan.powershellSha256
$pg=Join-Path $base 'runtime-17.12\pgsql\bin\psql.exe';Assert-FileDigest $pg $plan.psqlSha256
$rolesFile=Join-Path $base 'local-db-roles.xml';Assert-RegularPath $rolesFile
$role=(Import-Clixml -LiteralPath $rolesFile).weave_app
if($role -isnot [PSCredential]){throw 'Existing local release role not available'}
$backup=Join-Path $stage $plan.rehearsalBackupDirectory;Assert-RegularPath $backup -Directory
$backupProof=Get-Content -LiteralPath (Join-Path $backup 'backup-evidence.json') -Raw|ConvertFrom-Json
$backupTime=[DateTimeOffset]::Parse([string]$backupProof.time)
if($backupTime-gt[DateTimeOffset]::UtcNow.AddMinutes(5) -or $backupTime-lt[DateTimeOffset]::UtcNow.AddHours(-24)){throw 'Authenticated rehearsal backup is stale or has invalid time'}
if(!$backupProof.authenticated -or !$backupProof.encrypted -or $backupProof.db.ciphertextSha256-notmatch'^[a-fA-F0-9]{64}$' -or $backupProof.media.ciphertextSha256-notmatch'^[a-fA-F0-9]{64}$'){throw 'Fresh authenticated backup absent'}
Assert-FileDigest (Join-Path $backup 'pre-switch-db.cms') $backupProof.db.ciphertextSha256
Assert-FileDigest (Join-Path $backup 'pre-switch-media.cms') $backupProof.media.ciphertextSha256
$rehearsalMarker=Join-Path $stage 'resident-rehearsal-started'
$cutoverMarker=Join-Path $stage 'resident-cutover-started'
function Rehearsed {
 $f=Join-Path $stage 'candidate-loopback-evidence.json'
 if(!(Test-Path -LiteralPath $f -PathType Leaf)){return $false}
 Assert-RegularPath $f
 $r=Get-Content -LiteralPath $f -Raw|ConvertFrom-Json
 return ($r.release-ceq$TargetSha -and $r.ready -and $r.fileFolders -and $r.checkoutReady -and $r.privateEntryDeniedAnonymous -and $r.imageBoundary -and $r.roleBoundary -and $r.databaseRestore-eq'PASS' -and $r.mediaRestore-eq'PASS' -and $r.existingRecordsPreserved -and $r.permissions-eq'86|86' -and $r.recordGroups-ge360 -and $r.migration-eq$false -and $r.encryptedBackupSha256-ieq$backupProof.db.ciphertextSha256 -and $r.artifactSha256-ieq$plan.archiveSha256 -and $r.mediaCount-eq$backupProof.mediaCount -and @(Get-NetTCPConnection -LocalPort 55449,31929 -State Listen -ErrorAction SilentlyContinue).Count-eq0)
}
function HandoffReady {
 # Existing release ledger; only aggregate read-only query, no credentials emitted.
 $env:PGPASSWORD=$role.GetNetworkCredential().Password
 $env:PGCONNECT_TIMEOUT='5';$env:PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=5000'
 try{
  $query="SELECT count(*) FROM weave_release_jobs WHERE server_key='weave-windows-origin' AND action='deploy_latest' AND status='running' AND target_sha='$TargetSha' AND previous_sha='$($plan.previousSha)' AND started_at IS NOT NULL AND finished_at IS NULL AND details->>'kind'='windows-operator-v1' AND details->>'runId'='$([long]$plan.workflowRun)' AND details->>'artifactId'='$([long]$plan.artifactId)' AND details->>'artifactDigest'='sha256:$($plan.archiveSha256.ToLowerInvariant())'"
  $result=& $pg -X -w -h 127.0.0.1 -p 55439 -U weave_app -d weave_fresh_candidate -v ON_ERROR_STOP=1 -At -q -c $query
  return ($LASTEXITCODE-eq0 -and $result-eq'1')
 }catch{return $false}finally{Remove-Item Env:PGPASSWORD,Env:PGCONNECT_TIMEOUT,Env:PGOPTIONS -ErrorAction SilentlyContinue}
}
function Invoke-Pinned([bool]$Apply){
 # The relative script paths and command arguments are fixed. Never accept
 # a remote command, source, executable or environment configuration.
 $key=Join-Path $vault 'encrypted-recovery-key.pem';$pass=Join-Path $vault 'recovery-pass.dpapi'
 Assert-RegularPath $key;Assert-RegularPath $pass
 try{
  $env:WEAVE_EPHEMERAL_KEY=Get-Content -LiteralPath $key -Raw
  $secret=Get-Content -LiteralPath $pass -Raw|ConvertTo-SecureString
  $env:WEAVE_EPHEMERAL_PASS=[Net.NetworkCredential]::new('',$secret).Password
  Assert-FileDigest $planFile $PlanSha256
  Assert-FileDigest $pwsh $plan.powershellSha256
  if($Apply){
   if($backupTime-lt[DateTimeOffset]::UtcNow.AddHours(-24)){throw 'Rehearsal backup became stale while waiting'}
   Assert-FileDigest $cutover $plan.cutoverSha256
   if($powerMode-ceq'battery-40-runtime-v1'){
    Assert-FileDigest $powerPolicyFile $plan.powerPolicySha256
    & $pwsh -NoProfile -NonInteractive -File $cutover -ExpectedDigest $plan.archiveSha256 -ExpectedRun ([long]$plan.workflowRun) -ExpectedArtifact ([long]$plan.artifactId) -ExpectedBytes ([long]$plan.archiveBytes) -ExpectedFiles ([int]$plan.manifestFiles) -ReleasePowerPolicyPath $powerPolicyFile -ReleasePowerPolicySha256 $plan.powerPolicySha256
   }else{
    & $pwsh -NoProfile -NonInteractive -File $cutover -ExpectedDigest $plan.archiveSha256 -ExpectedRun ([long]$plan.workflowRun) -ExpectedArtifact ([long]$plan.artifactId) -ExpectedBytes ([long]$plan.archiveBytes) -ExpectedFiles ([int]$plan.manifestFiles)
   }
  }else{
   Assert-FileDigest $rehearsal $plan.rehearsalSha256
   & $pwsh -NoProfile -NonInteractive -File $rehearsal -Sha $TargetSha
  }
 }finally{Remove-Item Env:WEAVE_EPHEMERAL_KEY,Env:WEAVE_EPHEMERAL_PASS -ErrorAction SilentlyContinue}
}
Add-Type -AssemblyName System.Windows.Forms
$deadline=(Get-Date).AddMinutes($WaitMinutes)
$mutex=[Threading.Mutex]::new($false,('Local\WeaveReleaseSupervisor-'+$identity.User.Value))
$owned=$false
try{
 try{$owned=$mutex.WaitOne(0)}catch [Threading.AbandonedMutexException]{$owned=$true}
 if(!$owned){throw 'Existing supervised release in this account session'}
 do{
  $local='http://127.0.0.1:31920/api/health/ready';$public='https://weavingsystem.online/api/health/ready'
  $targetReady=(Ready $local $TargetSha) -and (Ready $public $TargetSha)
  $oldReady=(Ready $local $plan.previousSha) -and (Ready $public $plan.previousSha)
  $power=[System.Windows.Forms.SystemInformation]::PowerStatus
  $rehearsed=Rehearsed
  $safe=Test-SupervisorReleasePower $powerMode $rehearsed $power
  $handoff=$false;if($oldReady -and $safe -and $rehearsed){$handoff=HandoffReady}
  $decision=Get-SupervisorDecision $targetReady $oldReady $safe $rehearsed (Test-Path -LiteralPath $rehearsalMarker) $handoff (Test-Path -LiteralPath $cutoverMarker)
  switch($decision){
   'verify_only'{Write-Output 'Exact app release already ready locally and publicly; verify live release in A Time. No repeat.';return}
   'review_interrupted_cutover'{throw 'Previous cutover attempt exists; inspect the protected record and rollback state, never repeat blindly'}
   'review_interrupted_rehearsal'{throw 'Previous rehearsal attempt exists without complete evidence; inspect isolated state locally'}
   'rehearse'{New-OnceMarker $rehearsalMarker $PlanSha256;Invoke-Pinned $false;if(!(Rehearsed)){throw 'Rehearsal not verified; review locally'};Write-Output 'Protected rehearsal complete. Waiting for A Time operator handoff.'}
   'cutover'{New-OnceMarker $cutoverMarker $PlanSha256;Invoke-Pinned $true;if(!(Ready $local $TargetSha) -or !(Ready $public $TargetSha)){throw 'Live release not verified; inspect rollback and never repeat automatically'};Write-Output 'Exact new app ready. Verify live release in A Time.';return}
   default{Start-Sleep -Seconds 30}
  }
 }while((Get-Date)-lt$deadline)
 Write-Output 'Supervision window ended safely without starting another release. Inspect the stage before arming again.'
}finally{if($owned){$mutex.ReleaseMutex()};$mutex.Dispose();$role=$null}

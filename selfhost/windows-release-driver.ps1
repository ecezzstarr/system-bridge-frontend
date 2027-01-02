#requires -Version 5.1
<# One locally commissioned, pinned owner-approved job. No remote command,
   scheduler, new approval, backup creation, or general execution interface. #>
[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$BaseDirectory,
 [Parameter(Mandatory=$true)][ValidatePattern('^[a-f0-9]{40}$')][string]$TargetSha,
 [Parameter(Mandatory=$true)][ValidatePattern('^[a-fA-F0-9]{64}$')][string]$DriverPlanSha256,
 [Parameter(Mandatory=$true)][string]$Approve)
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
function Assert-DriverPlan($Plan,[string]$Target,[long]$Now){
 $fields=@('jobId','targetSha','previousSha','preparationPlanSha256','supervisorPlanSha256','preparationScriptSha256','supervisorScriptSha256','downloadScriptSha256','powershellSha256','expiresAtUnix')
 if($null-eq$Plan -or @($Plan.PSObject.Properties.Name).Count-ne$fields.Count -or @($Plan.PSObject.Properties.Name|Where-Object {$_ -cnotin $fields}).Count){throw 'Unknown driver plan fields'}
 foreach($field in @('jobId','targetSha','previousSha','preparationPlanSha256','supervisorPlanSha256','preparationScriptSha256','supervisorScriptSha256','downloadScriptSha256','powershellSha256')){
  if($Plan.$field-isnot[string]){throw 'Driver identity must be strings'}
 }
 if($Target-cnotmatch'^[a-f0-9]{40}$' -or $Plan.targetSha-cne$Target -or $Plan.previousSha-cnotmatch'^[a-f0-9]{40}$' -or $Plan.previousSha-ceq$Target -or $Plan.jobId-cnotmatch'^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$'){throw 'Invalid exact job identity'}
 foreach($field in @('preparationPlanSha256','supervisorPlanSha256','preparationScriptSha256','supervisorScriptSha256','downloadScriptSha256','powershellSha256')){
  if($Plan.$field-cnotmatch'^[a-fA-F0-9]{64}$'){throw 'Invalid driver digest'}
 }
 if(($Plan.expiresAtUnix-isnot[int] -and $Plan.expiresAtUnix-isnot[long]) -or $Plan.expiresAtUnix-le$Now -or $Plan.expiresAtUnix-gt($Now+86400)){throw 'Driver approval expired or too far in future'}
}
function Assert-DriverBinding($Driver,$Preparation,$Supervisor){
 if($Preparation.jobId-cne$Driver.jobId -or $Preparation.targetSha-cne$Driver.targetSha -or $Preparation.previousSha-cne$Driver.previousSha -or $Supervisor.targetSha-cne$Driver.targetSha -or $Supervisor.previousSha-cne$Driver.previousSha){throw 'Different exact release job'}
 foreach($field in @('workflowRun','artifactId','archiveBytes','manifestFiles')){
  if(($Preparation.$field-isnot[int] -and $Preparation.$field-isnot[long]) -or ($Supervisor.$field-isnot[int] -and $Supervisor.$field-isnot[long]) -or $Preparation.$field-ne$Supervisor.$field -or $Preparation.$field-le0 -or $Preparation.$field-gt9007199254740991){throw 'Exact staged package identities differ'}
 }
 if($Preparation.archiveSha256-cnotmatch'^[a-fA-F0-9]{64}$' -or $Preparation.archiveSha256-ine$Supervisor.archiveSha256 -or $Driver.powershellSha256-ine$Supervisor.powershellSha256 -or $Preparation.psqlSha256-ine$Supervisor.psqlSha256){throw 'Package/runtime pins differ'}
 if($Supervisor.powerPolicyVersion-cne'battery-40-runtime-v1' -or $Supervisor.powerPolicySha256-cnotmatch'^[a-fA-F0-9]{64}$'){throw 'Driver requires separately commissioned 40-percent supervisor policy'}
 if($Supervisor.rehearsalBackupDirectory-cnotmatch'^rehearsal-backup-[0-9]{8}$' -or $Supervisor.recoveryKeyDirectory-cnotmatch'^release-recovery-key-[a-f0-9]{7}$'){throw 'Invalid local backup/vault identity'}
 if($Preparation.expiresAtUnix-lt$Driver.expiresAtUnix){throw 'Preparation approval expires before driver'}
}
function Get-DriverQueuedQuery($Driver,$Preparation,$Supervisor){
 Assert-DriverPlan $Driver $Driver.targetSha ([DateTimeOffset]::UtcNow.ToUnixTimeSeconds())
 Assert-DriverBinding $Driver $Preparation $Supervisor
 return "SELECT count(*) FROM weave_release_jobs WHERE id='$($Driver.jobId)'::uuid AND server_key='weave-windows-origin' AND action='deploy_latest' AND status='queued' AND target_sha='$($Driver.targetSha)' AND previous_sha='$($Driver.previousSha)' AND started_at IS NULL AND finished_at IS NULL AND worker_key IS NULL AND lease_token IS NULL AND details->>'kind'='windows-operator-v1' AND details->>'runId'='$([long]$Preparation.workflowRun)' AND details->>'artifactId'='$([long]$Preparation.artifactId)' AND details->>'artifactName'='weave-windows-candidate-$($Driver.targetSha)' AND details->>'artifactDigest'='sha256:$($Preparation.archiveSha256.ToLowerInvariant())'"
}
function Test-DriverPower($Power){
 try{return ($null-ne$Power -and $Power.PowerLineStatus-eq'Online' -and $null-ne$Power.BatteryChargeStatus -and
  ($Power.BatteryLifePercent-is[double] -or $Power.BatteryLifePercent-is[single] -or $Power.BatteryLifePercent-is[int]) -and
  ![double]::IsNaN([double]$Power.BatteryLifePercent) -and ![double]::IsInfinity([double]$Power.BatteryLifePercent) -and
  $Power.BatteryLifePercent-ge0.40 -and $Power.BatteryLifePercent-le1 -and [int]$Power.BatteryChargeStatus-ge0 -and
  [int]$Power.BatteryChargeStatus-le255 -and !([int]$Power.BatteryChargeStatus-band246))}catch{return $false}
}
function Assert-DriverRegular([string]$Path,[switch]$Directory){
 if($Directory){if(!(Test-Path -LiteralPath $Path -PathType Container)){throw 'Driver directory missing'}}
 elseif(!(Test-Path -LiteralPath $Path -PathType Leaf)){throw 'Pinned file missing'}
 if((Get-Item -LiteralPath $Path -Force).Attributes-band[IO.FileAttributes]::ReparsePoint){throw 'Driver paths must not be reparse points'}
}
function Assert-DriverPrivate([string]$Path,[string]$Sid,[switch]$Directory){
 Assert-DriverRegular $Path -Directory:$Directory
 $acl=Get-Acl -LiteralPath $Path
 if(($Directory -and !$acl.AreAccessRulesProtected) -or $acl.GetOwner([Security.Principal.SecurityIdentifier]).Value-ne$Sid -or @($acl.Access|Where-Object {$_.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value-notin@($Sid,'S-1-5-18')}).Count){throw 'Driver input not owner-private'}
}
function Assert-DriverDigest([string]$Path,[string]$Digest){
 Assert-DriverRegular $Path
 if($Digest-cnotmatch'^[a-fA-F0-9]{64}$' -or (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash-ine$Digest){throw 'Pinned driver input changed'}
}
function Read-DriverJson([string]$Path){
 Assert-DriverRegular $Path
 if((Get-Item -LiteralPath $Path).Length-gt65536){throw 'Driver input too large'}
 return Get-Content -LiteralPath $Path -Raw|ConvertFrom-Json
}
function Ready-Driver([string]$Url,[string]$Sha){
 try{$r=Invoke-RestMethod -Uri $Url -TimeoutSec 10 -MaximumRedirection 0
  if($r.status-cne'ready' -or $r.releaseSha-cne$Sha){return $false}
  foreach($key in @('database','accounts','media','fileFolders')){if($r.checks.$key-isnot[bool] -or !$r.checks.$key){return $false}}
  return $true
 }catch{return $false}
}
function Get-DriverOutcome([bool]$TargetReady,[bool]$OldReady,[bool]$CutoverStarted,[bool]$RehearsalReceipt,[int]$ExitCode){
 if($TargetReady -and $ExitCode-eq0){return 'app_ready_workshop_verification_required'}
 if($ExitCode-ne0 -or $CutoverStarted -or !$OldReady){return 'inspect_interrupted_or_restored_state'}
 if($RehearsalReceipt){return 'rehearsal_receipt_present_handoff_pending'}
 return 'supervisor_window_ended_without_verified_release'
}
function Write-DriverOnce([string]$Path,$Record){
 $bytes=[Text.Encoding]::UTF8.GetBytes(($Record|ConvertTo-Json -Compress -Depth 4))
 $f=[IO.File]::Open($Path,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
 try{$f.Write($bytes,0,$bytes.Length);$f.Flush($true)}finally{$f.Dispose()}
}
if($env:OS-ne'Windows_NT'){throw 'Windows driver only'}
$identity=[Security.Principal.WindowsIdentity]::GetCurrent()
if(([Security.Principal.WindowsPrincipal]::new($identity)).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)){throw 'Normal commissioned Windows operator only'}
if($Approve-cne('RUN PINNED APP RELEASE '+$DriverPlanSha256.ToLowerInvariant())){throw 'Explicit exact local driver authorization required'}
Assert-DriverRegular $BaseDirectory -Directory
$base=(Resolve-Path -LiteralPath $BaseDirectory).Path
$local=(Resolve-Path -LiteralPath $env:LOCALAPPDATA).Path
if((Split-Path -Parent $base)-ine$local){throw 'Use reviewed local Weave installation only'}
$stage=Join-Path $base ('release-checkpoint-'+$TargetSha.Substring(0,7))
$worker=Join-Path $base 'eight-release-preparation'
foreach($dir in @($stage,$worker)){Assert-DriverPrivate $dir $identity.User.Value -Directory}
$driverFile=Join-Path $stage 'approved-eight-release-driver-plan.json'
$prepFile=Join-Path $stage 'approved-package-stage-plan.json'
$supervisorFile=Join-Path $stage 'approved-app-release-plan.json'
foreach($f in @($driverFile,$prepFile,$supervisorFile)){Assert-DriverPrivate $f $identity.User.Value}
Assert-DriverDigest $driverFile $DriverPlanSha256
$d=Read-DriverJson $driverFile
Assert-DriverPlan $d $TargetSha ([DateTimeOffset]::UtcNow.ToUnixTimeSeconds())
Assert-DriverDigest $prepFile $d.preparationPlanSha256
Assert-DriverDigest $supervisorFile $d.supervisorPlanSha256
$p=Read-DriverJson $prepFile;$s=Read-DriverJson $supervisorFile
Assert-DriverBinding $d $p $s
$prep=Join-Path $worker 'windows-release-preparation.ps1'
$supervisor=Join-Path $worker 'windows-release-supervisor.ps1'
$download=Join-Path $worker 'windows-release-artifact.cjs'
$pwsh=Join-Path $base 'powershell-weave-existing\pwsh.exe'
Assert-DriverRegular (Split-Path -Parent $pwsh) -Directory
$pg=Join-Path $base 'runtime-17.12\pgsql\bin\psql.exe'
foreach($dir in @((Join-Path $base 'runtime-17.12'),(Join-Path $base 'runtime-17.12\pgsql'),(Split-Path -Parent $pg))){Assert-DriverRegular $dir -Directory}
$roles=Join-Path $base 'local-db-roles.xml';Assert-DriverRegular $roles
function Assert-DriverQueuedApproval {
 Assert-DriverDigest $pg $s.psqlSha256
 $r=(Import-Clixml -LiteralPath $roles).weave_app
 if($r-isnot[PSCredential]){throw 'Existing local read role unavailable'}
 $env:PGPASSWORD=$r.GetNetworkCredential().Password
 $env:PGCONNECT_TIMEOUT='5';$env:PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=5000'
 try{
  $q=Get-DriverQueuedQuery $d $p $s
  $result=& $pg -X -w -h 127.0.0.1 -p 55439 -U weave_app -d weave_fresh_candidate -v ON_ERROR_STOP=1 -At -q -c $q
  if($LASTEXITCODE-ne0 -or $result-isnot[string] -or $result-cne'1'){throw 'Exact queued owner approval not verified'}
 }finally{Remove-Item Env:PGPASSWORD,Env:PGCONNECT_TIMEOUT,Env:PGOPTIONS -ErrorAction SilentlyContinue;$r=$null}
}
function Verify-DriverPins {
 Assert-DriverDigest $driverFile $DriverPlanSha256
 Assert-DriverDigest $prepFile $d.preparationPlanSha256;Assert-DriverDigest $supervisorFile $d.supervisorPlanSha256
 Assert-DriverDigest $prep $d.preparationScriptSha256;Assert-DriverDigest $supervisor $d.supervisorScriptSha256
 Assert-DriverDigest $download $d.downloadScriptSha256;Assert-DriverDigest $pwsh $d.powershellSha256
 Assert-DriverPlan $d $TargetSha ([DateTimeOffset]::UtcNow.ToUnixTimeSeconds())
}
Verify-DriverPins
# The actual backup creator and reviewed scripts are host-local. Never invent
# them or generate them from remote input. Validate pre-existing evidence.
$backup=Join-Path $stage $s.rehearsalBackupDirectory
$vault=Join-Path $base $s.recoveryKeyDirectory
Assert-DriverPrivate $backup $identity.User.Value -Directory;Assert-DriverPrivate $vault $identity.User.Value -Directory
$backupProof=Read-DriverJson (Join-Path $backup 'backup-evidence.json')
$backupTime=[DateTimeOffset]::Parse([string]$backupProof.time)
if($backupTime-gt[DateTimeOffset]::UtcNow.AddMinutes(5) -or $backupTime-lt[DateTimeOffset]::UtcNow.AddHours(-24) -or $backupProof.authenticated-isnot[bool] -or !$backupProof.authenticated -or $backupProof.encrypted-isnot[bool] -or !$backupProof.encrypted){throw 'Fresh authenticated encrypted backup required'}
Assert-DriverDigest (Join-Path $backup 'pre-switch-db.cms') $backupProof.db.ciphertextSha256
Assert-DriverDigest (Join-Path $backup 'pre-switch-media.cms') $backupProof.media.ciphertextSha256
Assert-DriverDigest (Join-Path $stage 'checked-app-only-rehearsal.ps1') $s.rehearsalSha256
Assert-DriverDigest (Join-Path $stage 'checked-app-only-cutover.ps1') $s.cutoverSha256
Add-Type -AssemblyName System.Windows.Forms
$marker=Join-Path $stage 'eight-driver-started.json'
$prepReceipt=Join-Path $stage 'eight-driver-preparation.json'
$outcome=Join-Path $stage 'eight-driver-outcome.json'
$mutex=[Threading.Mutex]::new($false,('Local\WeaveEightReleaseDriver-'+$identity.User.Value))
$owned=$false
try{
 try{$owned=$mutex.WaitOne(0)}catch [Threading.AbandonedMutexException]{$owned=$true}
 if(!$owned){throw 'Existing driver in progress'}
 foreach($item in @($marker,$prepReceipt,$outcome,(Join-Path $stage 'resident-rehearsal-started'),(Join-Path $stage 'resident-cutover-started'))){if(Test-Path -LiteralPath $item){throw 'Previous attempt requires local inspection; no replay'}}
 if(!(Test-DriverPower ([System.Windows.Forms.SystemInformation]::PowerStatus))){throw 'Stable AC and 40 percent required'}
 Start-Sleep -Seconds 5
 if(!(Test-DriverPower ([System.Windows.Forms.SystemInformation]::PowerStatus))){throw 'Power changed'}
 $loop='http://127.0.0.1:31920/api/health/ready';$public='https://weavingsystem.online/api/health/ready'
 if(!(Ready-Driver $loop $d.previousSha) -or !(Ready-Driver $public $d.previousSha)){throw 'Exact previous release not verified'}
 Verify-DriverPins
 Assert-DriverQueuedApproval
 Write-DriverOnce $marker @{jobId=$d.jobId;releaseSha=$TargetSha;planSha256=$DriverPlanSha256.ToLowerInvariant();phase='started'}
 try{
  $verified=Join-Path $stage 'verified-package.json'
  if(!(Test-Path -LiteralPath $verified)){
   $prepApprove='PREPARE AND FETCH PACKAGE '+$d.preparationPlanSha256.ToLowerInvariant()+' '+$d.downloadScriptSha256.ToLowerInvariant()
   & $pwsh -NoProfile -NonInteractive -File $prep -BaseDirectory $base -TargetSha $TargetSha -PlanSha256 $d.preparationPlanSha256 -DownloadSha256 $d.downloadScriptSha256 -Approve $prepApprove
   if($LASTEXITCODE-ne0){throw 'Protected preparation refused or interrupted'}
  }
  $r=Read-DriverJson $verified
  if($r.jobId-cne$d.jobId -or $r.releaseSha-cne$TargetSha -or $r.previousSha-cne$d.previousSha -or $r.archiveSha256-ine$p.archiveSha256 -or $r.artifactId-ne$p.artifactId -or $r.workflowRun-ne$p.workflowRun -or $r.archiveBytes-ne$p.archiveBytes -or $r.manifestFiles-ne$p.manifestFiles -or $r.stageOnly-isnot[bool] -or !$r.stageOnly){throw 'Exact preparation receipt required'}
  Write-DriverOnce $prepReceipt @{jobId=$d.jobId;releaseSha=$TargetSha;phase='package_staged';archiveSha256=$p.archiveSha256}
  Verify-DriverPins
  if(!(Test-DriverPower ([System.Windows.Forms.SystemInformation]::PowerStatus))){throw 'Power changed before rehearsal'}
  Assert-DriverQueuedApproval
  $remaining=[int][Math]::Floor(($d.expiresAtUnix-[DateTimeOffset]::UtcNow.ToUnixTimeSeconds())/60)
  if($remaining-lt5){throw 'Insufficient authorized supervision window'}
  $wait=[Math]::Min(120,$remaining)
  # Existing supervisor verifies fresh backup, exact rehearsed receipt, running
  # Release Workshop authorization, current power, and one-use cutover marker.
  # Do not kill it on timeout: rollback must finish if a cutover has started.
  & $pwsh -NoProfile -NonInteractive -File $supervisor -BaseDirectory $base -TargetSha $TargetSha -PlanSha256 $d.supervisorPlanSha256 -WaitMinutes $wait -Approve ('ARM APP RELEASE '+$d.supervisorPlanSha256.ToLowerInvariant())
  $exit=$LASTEXITCODE
  $targetReady=(Ready-Driver $loop $TargetSha) -and (Ready-Driver $public $TargetSha)
  $oldReady=(Ready-Driver $loop $d.previousSha) -and (Ready-Driver $public $d.previousSha)
  $state=Get-DriverOutcome $targetReady $oldReady (Test-Path -LiteralPath (Join-Path $stage 'resident-cutover-started')) (Test-Path -LiteralPath (Join-Path $stage 'candidate-loopback-evidence.json')) $exit
  Write-DriverOnce $outcome @{jobId=$d.jobId;releaseSha=$TargetSha;phase=$state;targetReady=$targetReady;previousReady=$oldReady;supervisorExit=$exit;workshopLedgerChanged=$false}
  Write-Output $state
  if($state-eq'inspect_interrupted_or_restored_state'){throw 'Review protected supervisor and recovery evidence before another attempt'}
 }catch{
  if(!(Test-Path -LiteralPath $outcome)){Write-DriverOnce $outcome @{jobId=$d.jobId;releaseSha=$TargetSha;phase='inspect_interrupted_or_refused';workshopLedgerChanged=$false}}
  throw
 }
}finally{if($owned){$mutex.ReleaseMutex()};$mutex.Dispose()}

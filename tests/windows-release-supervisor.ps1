$ErrorActionPreference='Stop'
$source=Join-Path $PSScriptRoot '../selfhost/windows-release-supervisor.ps1'
$tokens=$null;$errors=$null
$ast=[System.Management.Automation.Language.Parser]::ParseFile($source,[ref]$tokens,[ref]$errors)
if($errors.Count){throw ($errors.Message -join '; ')}
$decision=$ast.Find({param($node) $node -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $node.Name-eq'Get-SupervisorDecision'},$true)
. ([scriptblock]::Create($decision.Extent.Text))
# Simulate every one of the 128 possible gate states without touching a host.
for($x=0;$x-lt128;$x++){
 $bits=@(0..6|ForEach-Object { [bool]($x-band(1-shl$_)) })
 $r=Get-SupervisorDecision @bits
 $target,$old,$power,$rehearsed,$rehearsalStarted,$handoff,$cutoverStarted=$bits
 if($r-eq'cutover' -and ($target -or !$old -or !$power -or !$rehearsed -or !$handoff -or $cutoverStarted)){throw 'Unsafe cutover decision'}
 if($target -and $r-ne'verify_only'){throw 'Already-live target would repeat'}
 if(!$target -and $cutoverStarted -and $r-ne'review_interrupted_cutover'){throw 'Interrupted cutover would repeat'}
 if(!$target -and !$cutoverStarted -and $old -and $power -and !$rehearsed -and $rehearsalStarted -and $r-ne'review_interrupted_rehearsal'){throw 'Interrupted rehearsal would repeat'}
 if($r-eq'rehearse' -and ($target -or !$old -or !$power -or $rehearsed -or $rehearsalStarted -or $cutoverStarted)){throw 'Unsafe rehearsal decision'}
}
if((Get-SupervisorDecision $false $true $true $true $true $true $false)-ne'cutover'){throw 'Approved exact handoff cannot proceed'}
if((Get-SupervisorDecision $false $true $true $false $false $false $false)-ne'rehearse'){throw 'Locally armed rehearsal cannot proceed'}
$script=Get-Content -LiteralPath $source -Raw
foreach($guard in @('ARM APP RELEASE','approved-app-release-plan.json','checked-app-only-rehearsal.ps1','checked-app-only-cutover.ps1','default_transaction_read_only=on','status=''running''','artifactDigest','resident-cutover-started','FileMode]::CreateNew','Assert-FileDigest $cutover','review_interrupted_cutover','encryptedBackupSha256','candidate-loopback-evidence.json')){
 if(!$script.Contains($guard)){throw ('Missing supervisor guard: '+$guard)}
}
foreach($c in $ast.FindAll({param($node) $node -is [System.Management.Automation.Language.CommandAst]},$true)){
 if($c.GetCommandName() -in @('Invoke-Expression','Invoke-Command','Set-ExecutionPolicy','Restart-Computer','Stop-Process','New-NetFirewallRule','iex')){throw 'Supervisor must not bypass protected local scripts'}
}
Write-Output 'Windows release supervisor: all 128 pure gate combinations, interruption markers and fixed script boundaries passed (simulation only).'

# Test the existing exact live Ready predicate without network or real tasks.
$readyFunc=$ast.Find({param($n) $n-is[System.Management.Automation.Language.FunctionDefinitionAst] -and $n.Name-eq'Ready'},$true)
if(!$readyFunc){throw 'Release readiness helper missing'}
& {
 Set-StrictMode -Version Latest
 . ([scriptblock]::Create($readyFunc.Extent.Text))
 $sha='a'*40
 $script:health=[pscustomobject]@{status='ready';releaseSha=$sha;checks=[pscustomobject]@{database=$true;accounts=$true;media=$true;fileFolders=$true}}
 function Invoke-RestMethod {param($Uri,$TimeoutSec,$MaximumRedirection);return $script:health}
 if(!(Ready 'https://fixture.invalid/ready' $sha)){throw 'Exact four-check release fails verification'}
 $script:health.checks.fileFolders=$false
 if(Ready 'https://fixture.invalid/ready' $sha){throw 'False File Folder check allowed release'}
 $script:health.checks.fileFolders='true'
 if(Ready 'https://fixture.invalid/ready' $sha){throw 'Truthy string File Folder check allowed release'}
 $script:health.checks.PSObject.Properties.Remove('fileFolders')
 if(Ready 'https://fixture.invalid/ready' $sha){throw 'Missing File Folder check allowed release'}
}
Write-Output 'Release supervisor: File Folder entrance requires explicit true alongside all other booleans.'

# Power policy helpers are parsed and invoked exactly as used by the supervisor.
# No actual Windows power inspection, network call, deployment or rollback here.
$powerSource=Join-Path $PSScriptRoot '../selfhost/windows-release-power.ps1'
$powerTokens=$null;$powerErrors=$null
$powerAst=[System.Management.Automation.Language.Parser]::ParseFile($powerSource,[ref]$powerTokens,[ref]$powerErrors)
if($powerErrors.Count){throw ($powerErrors.Message -join '; ')}
foreach($name in @('Get-ReleasePlanPowerMode','Assert-RegularPath','Assert-FileDigest','Assert-BatteryCutoverContract','Test-SupervisorReleasePower')){
 $func=$ast.Find({param($n) $n-is[System.Management.Automation.Language.FunctionDefinitionAst] -and $n.Name-ceq$name},$true)
 if(!$func){throw ('Missing release policy helper '+$name)}
 . ([scriptblock]::Create($func.Extent.Text))
}
. $powerSource
function Expect-Throws([scriptblock]$Body,[string]$Label){
 $threw=$false
 try{& $Body}catch{$threw=$true}
 if(!$threw){throw ('Expected refusal: '+$Label)}
}
function Power-Sample($Source='Offline',$Fraction=0.4,$Remaining=7200,$Ms=0,$Mask=1){
 return [pscustomobject]@{Source=$Source;Fraction=$Fraction;RemainingSeconds=$Remaining;MonotonicMs=$Ms;ChargeMask=$Mask}
}
function Expect-Window($Label,$First,$Second,$Expected='safe',$Phase='Preflight',$Previous=$null,$Remaining=0){
 $actual=Test-WeaveReleasePowerWindow -Phase $Phase -First $First -Second $Second -Previous $Previous -ForwardSecondsRemaining $Remaining
 if($actual-cne$Expected){throw "$Label expected $Expected; got $actual"}
}
Expect-Window 'exact 40 and 60 minutes' (Power-Sample 'Offline' 0.4 3600 10000) (Power-Sample 'Offline' 0.4 3600 15000)
Expect-Window '39.9 percent refused' (Power-Sample 'Offline' 0.399 7200 10000) (Power-Sample 'Offline' 0.4 7200 15000) 'battery_below_floor_or_unknown'
Expect-Window 'second sample under floor' (Power-Sample 'Offline' 0.4 7200 10000) (Power-Sample 'Offline' 0.399 7200 15000) 'battery_below_floor_or_unknown'
Expect-Window 'unknown fraction' (Power-Sample 'Offline' ([double]::NaN) 7200 10000) (Power-Sample 'Offline' 0.4 7200 15000) 'battery_below_floor_or_unknown'
Expect-Window 'untrusted fraction string' (Power-Sample 'Offline' '0.9' 7200 10000) (Power-Sample 'Offline' 0.4 7200 15000) 'battery_below_floor_or_unknown'
Expect-Window 'invalid battery 101 percent' (Power-Sample 'Offline' 1.01 7200 10000) (Power-Sample 'Offline' 0.4 7200 15000) 'battery_below_floor_or_unknown'
Expect-Window 'insufficient 59m59s' (Power-Sample 'Offline' 0.4 3599 10000) (Power-Sample 'Offline' 0.4 3600 15000) 'battery_runtime_insufficient_or_unknown'
Expect-Window 'unknown estimate' (Power-Sample 'Offline' 0.9 -1 10000) (Power-Sample 'Offline' 0.9 7200 15000) 'battery_runtime_insufficient_or_unknown'
Expect-Window 'missing estimate' (Power-Sample 'Offline' 0.9 $null 10000) (Power-Sample 'Offline' 0.9 7200 15000) 'battery_runtime_insufficient_or_unknown'
Expect-Window 'numeric string estimate refused' (Power-Sample 'Offline' 0.9 '7200' 10000) (Power-Sample 'Offline' 0.9 7200 15000) 'battery_runtime_insufficient_or_unknown'
Expect-Window 'declining estimate' (Power-Sample 'Offline' 0.9 7300 10000) (Power-Sample 'Offline' 0.9 7200 15000) 'declining_runtime'
Expect-Window 'unstable increasing estimate' (Power-Sample 'Offline' 0.9 7200 10000) (Power-Sample 'Offline' 0.9 7300 15000) 'unstable_runtime'
Expect-Window 'unknown maximum estimate sentinel' (Power-Sample 'Offline' 0.9 ([long]4294967295) 10000) (Power-Sample 'Offline' 0.9 7200 15000) 'battery_runtime_insufficient_or_unknown'
Expect-Window 'rapid battery decline' (Power-Sample 'Offline' 0.95 7200 10000) (Power-Sample 'Offline' 0.9 7200 15000) 'declining_charge'
Expect-Window 'unknown source' (Power-Sample 'Unknown' 0.9 7200 10000) (Power-Sample 'Offline' 0.9 7200 15000) 'unknown_power_source'
Expect-Window 'unstable source' (Power-Sample 'Online' 0.9 -1 10000 9) (Power-Sample 'Offline' 0.9 7200 15000) 'unstable_power_source'
Expect-Window 'unknown charge state' (Power-Sample 'Offline' 0.9 7200 10000 255) (Power-Sample 'Offline' 0.9 7200 15000) 'unknown_or_unsafe_charge_state'
Expect-Window 'critical charge state' (Power-Sample 'Offline' 0.9 7200 10000 4) (Power-Sample 'Offline' 0.9 7200 15000) 'unknown_or_unsafe_charge_state'
Expect-Window 'no battery state' (Power-Sample 'Offline' 0.9 7200 10000 128) (Power-Sample 'Offline' 0.9 7200 15000) 'unknown_or_unsafe_charge_state'
Expect-Window 'offline charging contradiction' (Power-Sample 'Offline' 0.9 7200 10000 9) (Power-Sample 'Offline' 0.9 7200 15000) 'inconsistent_charge_state'
Expect-Window 'same instant refused' (Power-Sample 'Offline' 0.9 7200 10000) (Power-Sample 'Offline' 0.9 7200 10001) 'unstable_or_stale_samples'
Expect-Window 'stale second sample refused' (Power-Sample 'Offline' 0.9 7200 10000) (Power-Sample 'Offline' 0.9 7200 41000) 'unstable_or_stale_samples'
Expect-Window 'cross-phase decline' (Power-Sample 'Offline' 0.9 7200 10000) (Power-Sample 'Offline' 0.9 7200 15000) 'declining_runtime' 'BeforeQuiesce' (Power-Sample 'Offline' 0.9 7400 5000)
Expect-Window 'cross-phase source change' (Power-Sample 'Offline' 0.9 7200 10000) (Power-Sample 'Offline' 0.9 7200 15000) 'power_source_changed' 'BeforeQuiesce' (Power-Sample 'Online' 0.9 -1 5000 9)
Expect-Window 'AC known with no estimate' (Power-Sample 'Online' 0.4 -1 10000 9) (Power-Sample 'Online' 0.4 -1 15000 9)
Expect-Window 'AC below new floor' (Power-Sample 'Online' 0.399 -1 10000 9) (Power-Sample 'Online' 0.4 -1 15000 9) 'battery_below_floor_or_unknown'
Expect-Window 'quiesce 45 min' (Power-Sample 'Offline' 0.4 2700 10000) (Power-Sample 'Offline' 0.4 2700 15000) 'safe' 'BeforeQuiesce'
Expect-Window 'switch 30 min' (Power-Sample 'Offline' 0.4 1800 10000) (Power-Sample 'Offline' 0.4 1800 15000) 'safe' 'BeforeSwitch'
Expect-Window 'start 30 min minus one' (Power-Sample 'Offline' 0.4 1799 10000) (Power-Sample 'Offline' 0.4 1800 15000) 'battery_runtime_insufficient_or_unknown' 'BeforeStart'
Expect-Window 'reserve plus forward budget' (Power-Sample 'Offline' 0.4 3000 10000) (Power-Sample 'Offline' 0.4 2999 15000) 'battery_runtime_insufficient_or_unknown' 'BeforeCommit' $null 1200
Expect-Window 'reserve plus forward budget exact boundary' (Power-Sample 'Offline' 0.4 3000 10000) (Power-Sample 'Offline' 0.4 3000 15000) 'safe' 'BeforeCommit' $null 1200
$missing=Power-Sample;$missing.PSObject.Properties.Remove('RemainingSeconds')
Expect-Window 'absent property refused' $missing (Power-Sample 'Offline' 0.4 7200 5000) 'missing_power_sample'

# Legacy plan behavior and exact explicit new-mode opt-in.
$required=@('targetSha','previousSha','workflowRun','artifactId','archiveBytes','archiveSha256','manifestFiles','rehearsalSha256','cutoverSha256','recoveryKeyDirectory','rehearsalBackupDirectory','powershellSha256','psqlSha256')
$fields=[ordered]@{}
foreach($name in $required){$fields[$name]='synthetic'}
$legacy=[pscustomobject]$fields
if((Get-ReleasePlanPowerMode $legacy)-cne'legacy-ac'){throw 'Original plan compatibility broke'}
$legacyAC=[pscustomobject]@{PowerLineStatus='Online';BatteryLifePercent=0.30}
$legacyBattery=[pscustomobject]@{PowerLineStatus='Offline';BatteryLifePercent=0.95}
if(!(Test-SupervisorReleasePower 'legacy-ac' $false $legacyAC) -or !(Test-SupervisorReleasePower 'legacy-ac' $true $legacyAC)){throw 'Legacy AC 30% changed'}
if(Test-SupervisorReleasePower 'legacy-ac' $true $legacyBattery){throw 'Legacy plan unexpectedly supports battery'}
if(Test-SupervisorReleasePower 'battery-40-runtime-v1' $false $legacyBattery){throw 'Battery rehearsal unexpectedly supported'}
if(Test-SupervisorReleasePower 'battery-40-runtime-v1' $false $legacyAC){throw 'New rehearsal does not enforce 40%'}
$newAC=[pscustomobject]@{PowerLineStatus='Online';BatteryLifePercent=0.40}

$fields.powerPolicyVersion='battery-40-runtime-v1'
Expect-Throws {Get-ReleasePlanPowerMode ([pscustomobject]$fields)} 'missing policy digest'
$fields.powerPolicySha256='a'*64
if((Get-ReleasePlanPowerMode ([pscustomobject]$fields))-cne'battery-40-runtime-v1'){throw 'Explicit battery plan not recognized'}
$fields.powerPolicyVersion='battery-40-runtime-v2'
Expect-Throws {Get-ReleasePlanPowerMode ([pscustomobject]$fields)} 'unknown policy version'
$fields.powerPolicyVersion='battery-40-runtime-v1';$fields.powerPolicySha256='a'*63
Expect-Throws {Get-ReleasePlanPowerMode ([pscustomobject]$fields)} 'bad policy digest'
$fields.powerPolicySha256='a'*64;$fields.allowBattery=$true
Expect-Throws {Get-ReleasePlanPowerMode ([pscustomobject]$fields)} 'unexpected plan field'
$fields.Remove('allowBattery')
# Reuse actual exact file-digest and syntax gate against disposable fixtures.
$fixtureRoot=Join-Path ([IO.Path]::GetTempPath()) ('weave-release-power-fixture-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $fixtureRoot -ErrorAction Stop | Out-Null
try{
 $fixture=Join-Path $fixtureRoot 'cutover.ps1'
 $mock=@'
param([Parameter(Mandatory=$true)][string]$ReleasePowerPolicyPath,[Parameter(Mandatory=$true)][string]$ReleasePowerPolicySha256)
Assert-FileDigest $ReleasePowerPolicyPath $ReleasePowerPolicySha256
. $ReleasePowerPolicyPath
$tracker=New-WeaveReleasePowerTracker
Assert-WeaveReleasePower -Phase Preflight -Tracker $tracker
Get-WeaveReleaseForwardBudgetSeconds -Tracker $tracker
Assert-WeaveReleasePower -Phase BeforeQuiesce -Tracker $tracker
Assert-WeaveReleasePower -Phase BeforeSwitch -Tracker $tracker
Assert-WeaveReleasePower -Phase BeforeStart -Tracker $tracker
Assert-WeaveReleasePower -Phase BeforeCommit -Tracker $tracker
'@
 Set-Content -LiteralPath $fixture -Value $mock
 Assert-BatteryCutoverContract $fixture
 $originalHash=(Get-FileHash -LiteralPath $fixture -Algorithm SHA256).Hash
 Assert-FileDigest $fixture $originalHash
 Set-Content -LiteralPath $fixture -Value ($mock.Replace('Assert-WeaveReleasePower -Phase BeforeCommit -Tracker $tracker',''))
 Expect-Throws {Assert-BatteryCutoverContract $fixture} 'missing final phase'
 Expect-Throws {Assert-FileDigest $fixture $originalHash} 'exact reviewed cutover digest mismatch'
 Set-Content -LiteralPath $fixture -Value ($mock.Replace('Assert-FileDigest $ReleasePowerPolicyPath $ReleasePowerPolicySha256',''))
 Expect-Throws {Assert-BatteryCutoverContract $fixture} 'no digest verification in cutover'
 Set-Content -LiteralPath $fixture -Value ($mock.Replace('Get-WeaveReleaseForwardBudgetSeconds -Tracker $tracker',''))
 Expect-Throws {Assert-BatteryCutoverContract $fixture} 'no deadline integration'
 Set-Content -LiteralPath $fixture -Value 'param([string]$Sha); Write-Output "AC-only fixture"'
 Expect-Throws {Assert-BatteryCutoverContract $fixture} 'legacy script cannot run under battery plan'
}finally{
 if(Test-Path -LiteralPath (Join-Path $fixtureRoot 'cutover.ps1')){Remove-Item -LiteralPath (Join-Path $fixtureRoot 'cutover.ps1') -Force}
 Remove-Item -LiteralPath $fixtureRoot -Force
}

# Substitute only sample acquisition and sleep. Execute actual tracker/assertion
# and supervisor decision functions; simulate the local catch/rollback contract
# with booleans, never start/stop any process or invoke a release.
& {
 Set-StrictMode -Version Latest
 function Get-WeaveReleasePowerSample {return $script:syntheticPower.Dequeue()}
 function Start-Sleep {param([int]$Seconds)}
 function Queue-Window([long]$Ms,$Fraction=0.45,$Runtime=7200,[long]$SecondMs=-1){
  if($SecondMs-lt0){$SecondMs=$Ms+5000}
  $script:syntheticPower.Enqueue((Power-Sample 'Offline' $Fraction $Runtime $Ms))
  $script:syntheticPower.Enqueue((Power-Sample 'Offline' $Fraction $Runtime $SecondMs))
 }
 $script:syntheticPower=[System.Collections.Queue]::new()
 $script:syntheticPower.Enqueue((Power-Sample 'Online' 0.4 -1 10000 9))
 $script:syntheticPower.Enqueue((Power-Sample 'Online' 0.4 -1 15000 9))
 if(!(Test-SupervisorReleasePower 'battery-40-runtime-v1' $false $newAC)){throw 'New mode stable AC rehearsal at 40% stopped'}
 $script:syntheticPower.Enqueue((Power-Sample 'Online' 0.4 -1 10000 9))
 $script:syntheticPower.Enqueue((Power-Sample 'Offline' 0.4 7200 15000))
 if(Test-SupervisorReleasePower 'battery-40-runtime-v1' $false $newAC){throw 'New mode unstable AC rehearsal allowed'}
 Queue-Window 10000
 if(!(Test-SupervisorReleasePower 'battery-40-runtime-v1' $true $legacyBattery)){throw 'New battery plan cannot proceed with safe rehearsed samples'}
 Queue-Window 10000 0.399
 if(Test-SupervisorReleasePower 'battery-40-runtime-v1' $true $legacyBattery){throw 'Unsafe battery samples let supervisor advance'}
 $tracker=New-WeaveReleasePowerTracker
 Queue-Window 10000
 Assert-WeaveReleasePower -Phase Preflight -Tracker $tracker
 Expect-Throws {Assert-WeaveReleasePower -Phase BeforeSwitch -Tracker $tracker} 'cannot skip quiesce checkpoint'
 Queue-Window 20000
 Assert-WeaveReleasePower -Phase BeforeQuiesce -Tracker $tracker
 Queue-Window 30000
 Assert-WeaveReleasePower -Phase BeforeSwitch -Tracker $tracker
 Queue-Window 40000
 Assert-WeaveReleasePower -Phase BeforeStart -Tracker $tracker
 Queue-Window 50000
 Assert-WeaveReleasePower -Phase BeforeCommit -Tracker $tracker
 if($tracker.LastPhase-ne4){throw 'Forward checkpoints did not all pass'}
 # When a post-quiesce power check fails, the local rollback rule is still
 # entered. It must not ask permission from the forward battery helper.
 $tracker=New-WeaveReleasePowerTracker;$oldStopped=$false;$restored=$false
 Queue-Window 10000;Queue-Window 20000;Queue-Window 30000 0.399
 try{
  Assert-WeaveReleasePower -Phase Preflight -Tracker $tracker
  Assert-WeaveReleasePower -Phase BeforeQuiesce -Tracker $tracker
  $oldStopped=$true
  Assert-WeaveReleasePower -Phase BeforeSwitch -Tracker $tracker
  throw 'Unexpected unsafe switch'
 }catch{if($oldStopped){$restored=$true}}
 if(!$restored -or $tracker.LastPhase-ne1){throw 'Power failure did not withhold switch and reach simulated recovery'}
 $tracker=New-WeaveReleasePowerTracker
 Queue-Window 10000;Queue-Window 1810000
 Assert-WeaveReleasePower -Phase Preflight -Tracker $tracker
 Expect-Throws {Assert-WeaveReleasePower -Phase BeforeQuiesce -Tracker $tracker} 'maximum forward deadline'
 $now=[long]([System.Diagnostics.Stopwatch]::GetTimestamp()*1000.0/[System.Diagnostics.Stopwatch]::Frequency)
 $tracker=[pscustomobject]@{LastPhase=0;StartMs=$now;LastSample=$null}
 $budget=Get-WeaveReleaseForwardBudgetSeconds -Tracker $tracker
 if($budget-le0 -or $budget-gt1800){throw 'Forward budget estimate invalid'}
}
Write-Output 'Battery release: 32 power window cases, explicit plan pins, legacy AC, staged script contract, forward deadlines and simulated rollback passed.'

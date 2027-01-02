#requires -Version 5.1
<#
Battery-aware, locally reviewed app-only cutover guard. This file has no
top-level effects. A new approved plan pins its SHA-256 and the independently
reviewed cutover script. The latter must reverify and import this exact helper,
then call the forward checkpoints in order. Never gate rollback on this helper.
#>
function Test-WeavePowerNumber($Value){
 if($null-eq$Value -or ($Value-isnot[int] -and $Value-isnot[long] -and $Value-isnot[single] -and $Value-isnot[double] -and $Value-isnot[decimal])){return $false}
 return (![double]::IsNaN([double]$Value) -and ![double]::IsInfinity([double]$Value))
}
function Get-WeaveReleasePowerSample {
 $p=[System.Windows.Forms.SystemInformation]::PowerStatus
 return [pscustomobject]@{
  Source=[string]$p.PowerLineStatus
  Fraction=[double]$p.BatteryLifePercent
  RemainingSeconds=[long]$p.BatteryLifeRemaining
  ChargeMask=[int]$p.BatteryChargeStatus
  MonotonicMs=[long]([System.Diagnostics.Stopwatch]::GetTimestamp()*1000.0/[System.Diagnostics.Stopwatch]::Frequency)
 }
}
function New-WeaveReleasePowerTracker {
 return [pscustomobject]@{LastPhase=-1;StartMs=$null;LastSample=$null}
}
function Test-WeaveReleasePowerWindow {
 param(
  [Parameter(Mandatory=$true)][ValidateSet('Preflight','BeforeQuiesce','BeforeSwitch','BeforeStart','BeforeCommit')][string]$Phase,
  [Parameter(Mandatory=$true)]$First,
  [Parameter(Mandatory=$true)]$Second,
  $Previous=$null,
  [ValidateRange(0,1800)][int]$ForwardSecondsRemaining=0
 )
 # Minimum estimated remaining battery runtime, not a guarantee of runtime:
 # 30 minutes for bounded forward work, plus 30 minutes for recovery.
 $minimum=[math]::Max(@{Preflight=3600;BeforeQuiesce=2700;BeforeSwitch=1800;BeforeStart=1800;BeforeCommit=1800}[$Phase],$ForwardSecondsRemaining+1800)
 foreach($s in @($First,$Second)){
  if($null-eq$s){return 'missing_power_sample'}
  foreach($field in @('Source','Fraction','RemainingSeconds','ChargeMask','MonotonicMs')){
   if($null-eq$s.PSObject.Properties[$field]){return 'missing_power_sample'}
  }
  if($s.Source-isnot[string] -or $s.Source -cnotin @('Online','Offline')){return 'unknown_power_source'}
  if(!(Test-WeavePowerNumber $s.Fraction) -or [double]$s.Fraction-lt0.4 -or [double]$s.Fraction-gt1){return 'battery_below_floor_or_unknown'}
  # BatteryChargeStatus.High=1, Charging=8. Reject Low, Critical,
  # NoSystemBattery, Unknown or undefined flags (including combinations).
  if(($s.ChargeMask-isnot[int] -and $s.ChargeMask-isnot[long]) -or $s.ChargeMask-lt0 -or $s.ChargeMask-gt255 -or ([int]$s.ChargeMask-band246)){return 'unknown_or_unsafe_charge_state'}
  if(!(Test-WeavePowerNumber $s.MonotonicMs) -or $s.MonotonicMs-lt0){return 'unknown_sample_time'}
  if($s.Source-ceq'Offline'){
   if(([int]$s.ChargeMask-band8)-ne0){return 'inconsistent_charge_state'}
   if(($s.RemainingSeconds-isnot[int] -and $s.RemainingSeconds-isnot[long]) -or $s.RemainingSeconds-lt$minimum -or $s.RemainingSeconds-gt86400){return 'battery_runtime_insufficient_or_unknown'}
  }
 }
 if($First.Source-cne$Second.Source){return 'unstable_power_source'}
 $elapsed=([double]$Second.MonotonicMs-[double]$First.MonotonicMs)/1000
 if($elapsed-lt4 -or $elapsed-gt30){return 'unstable_or_stale_samples'}
 if($First.Source-ceq'Offline'){
  $change=[double]$First.RemainingSeconds-[double]$Second.RemainingSeconds
  if($change-gt($elapsed+60)){return 'declining_runtime'}
  if($change-lt-($elapsed+60)){return 'unstable_runtime'}
 }
 if([double]$First.Fraction-[double]$Second.Fraction-gt0.01){return 'declining_charge'}
 if($null-ne$Previous){
  # Track across checkpoints as well as within each newly sampled window.
  if($Previous.Source-cne$First.Source){return 'power_source_changed'}
  $since=([double]$First.MonotonicMs-[double]$Previous.MonotonicMs)/1000
  if($since-lt0){return 'sample_clock_invalid'}
  if($First.Source-ceq'Offline'){
   $change=[double]$Previous.RemainingSeconds-[double]$First.RemainingSeconds
   if($change-gt($since+60)){return 'declining_runtime'}
   if($change-lt-($since+60)){return 'unstable_runtime'}
  }
 }
 return 'safe'
}
function Assert-WeaveReleasePower {
 param(
  [Parameter(Mandatory=$true)][ValidateSet('Preflight','BeforeQuiesce','BeforeSwitch','BeforeStart','BeforeCommit')][string]$Phase,
  [Parameter(Mandatory=$true)]$Tracker
 )
 $sequence=@('Preflight','BeforeQuiesce','BeforeSwitch','BeforeStart','BeforeCommit')
 if($Tracker.LastPhase-isnot[int] -or $Tracker.LastPhase-lt-1 -or $Tracker.LastPhase-ge4 -or $sequence[($Tracker.LastPhase+1)]-cne$Phase){throw 'Invalid forward release power checkpoint order'}
 $first=Get-WeaveReleasePowerSample
 Start-Sleep -Seconds 5
 $second=Get-WeaveReleasePowerSample
 # Each fresh, stable estimate must cover the remaining forward-work window
 # plus 30 minutes of recovery reserve, not just the static phase floor.
 $remaining=1800
 if($Phase-cne'Preflight'){
  if($null-eq$Tracker.StartMs -or !(Test-WeavePowerNumber $first.MonotonicMs) -or !(Test-WeavePowerNumber $second.MonotonicMs)){throw 'Forward cutover budget is unknown; stop forward work and restore the previous release'}
  $remaining=[math]::Ceiling((1800000.0-([double]$first.MonotonicMs-[double]$Tracker.StartMs))/1000.0)
  if($remaining-le0 -or $remaining-gt1800 -or ([double]$second.MonotonicMs-[double]$Tracker.StartMs)-ge1800000){throw 'Forward cutover budget expired; stop forward work and restore the previous release'}
 }
 $result=Test-WeaveReleasePowerWindow -Phase $Phase -First $first -Second $second -Previous $Tracker.LastSample -ForwardSecondsRemaining $remaining
 if($result-cne'safe'){throw ('Protected battery-aware release cannot advance: '+$result)}
 # The independently reviewed cutover must separately bound every external
 # command to its forward deadline, so it never waits until another check
 # after a hung command. This helper never blocks or interrupts rollback.
 if($Phase-ceq'Preflight'){$Tracker.StartMs=[long]$first.MonotonicMs}
 $Tracker.LastPhase++
 $Tracker.LastSample=$second
}
function Get-WeaveReleaseForwardBudgetSeconds {
 param([Parameter(Mandatory=$true)]$Tracker)
 if($Tracker.LastPhase-lt0 -or $null-eq$Tracker.StartMs){throw 'Forward cutover budget is not initialized'}
 $now=[long]([System.Diagnostics.Stopwatch]::GetTimestamp()*1000.0/[System.Diagnostics.Stopwatch]::Frequency)
 $left=[math]::Floor((1800000.0-([double]$now-[double]$Tracker.StartMs))/1000.0)
 if($left-le0 -or $left-gt1800){throw 'Forward cutover budget expired or invalid; begin recovery'}
 return [int]$left
}

#requires -Version 5.1
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
$path=Join-Path (Split-Path -Parent $PSScriptRoot) 'selfhost\windows-release-driver.ps1'
$tokens=$null;$errors=$null
$ast=[System.Management.Automation.Language.Parser]::ParseFile($path,[ref]$tokens,[ref]$errors)
if($errors.Count){throw ('Driver parser error: '+$errors[0].Message)}
foreach($name in @('Assert-DriverPlan','Assert-DriverBinding','Get-DriverQueuedQuery','Test-DriverPower','Get-DriverOutcome','Write-DriverOnce')){
 $f=@($ast.FindAll({param($n)$n-is[System.Management.Automation.Language.FunctionDefinitionAst] -and $n.Name-ceq$name},$true))
 if($f.Count-ne1){throw ('Test function unavailable: '+$name)}
 . ([scriptblock]::Create($f[0].Extent.Text))
}
function Assert-True([bool]$Value,[string]$Case){if(!$Value){throw ('Failed: '+$Case)}}
function Assert-Throws([scriptblock]$Check,[string]$Case){$threw=$false;try{& $Check}catch{$threw=$true};if(!$threw){throw ('Expected refusal: '+$Case)}}
$sha='a'*40;$old='b'*40;$digest='c'*64;$now=[DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
$d=[pscustomobject]@{jobId='00000000-0000-4000-8000-000000000001';targetSha=$sha;previousSha=$old;preparationPlanSha256=$digest;supervisorPlanSha256=$digest;preparationScriptSha256=$digest;supervisorScriptSha256=$digest;downloadScriptSha256=$digest;powershellSha256=$digest;expiresAtUnix=$now+600}
$p=[pscustomobject]@{jobId=$d.jobId;targetSha=$sha;previousSha=$old;workflowRun=123;artifactId=456;archiveBytes=94480360;manifestFiles=12802;archiveSha256=$digest;psqlSha256=$digest;expiresAtUnix=$now+600}
$s=[pscustomobject]@{targetSha=$sha;previousSha=$old;workflowRun=123;artifactId=456;archiveBytes=94480360;manifestFiles=12802;archiveSha256=$digest;psqlSha256=$digest;powershellSha256=$digest;powerPolicyVersion='battery-40-runtime-v1';powerPolicySha256=$digest;rehearsalBackupDirectory='rehearsal-backup-20270102';recoveryKeyDirectory='release-recovery-key-aaaaaaa'}
Assert-DriverPlan $d $sha $now;Assert-DriverBinding $d $p $s
$q=Get-DriverQueuedQuery $d $p $s
foreach($need in @('SELECT count(*)','status=''queued''', "id='$($d.jobId)'::uuid","target_sha='$sha'","previous_sha='$old'","details->>'runId'='123'","details->>'artifactId'='456'","details->>'artifactDigest'='sha256:$digest'")){Assert-True ($q.Contains($need)) ('exact queue query '+$need)}
$bad=$d|ConvertTo-Json|ConvertFrom-Json;$bad.expiresAtUnix=$now-1
Assert-Throws {Assert-DriverPlan $bad $sha $now} 'expired driver'
$bad=$d|ConvertTo-Json|ConvertFrom-Json;$bad.jobId='anything else'
Assert-Throws {Get-DriverQueuedQuery $bad $p $s} 'invalid job cannot become SQL'
foreach($field in @('artifactId','archiveSha256','previousSha','powerPolicyVersion','rehearsalBackupDirectory','recoveryKeyDirectory','psqlSha256')){
 $bad=$s|ConvertTo-Json|ConvertFrom-Json;$bad.$field='changed'
 Assert-Throws {Assert-DriverBinding $d $p $bad} ('different '+$field)
}
foreach($n in @(0.40,0.75,1.0)){Assert-True (Test-DriverPower ([pscustomobject]@{PowerLineStatus='Online';BatteryLifePercent=$n;BatteryChargeStatus=1})) 'safe power'}
foreach($sample in @(@{PowerLineStatus='Offline';BatteryLifePercent=1.0;BatteryChargeStatus=1},@{PowerLineStatus='Online';BatteryLifePercent=0.399;BatteryChargeStatus=1},@{PowerLineStatus='Online';BatteryLifePercent=0.9;BatteryChargeStatus=255},@{PowerLineStatus='Online';BatteryLifePercent=0.9;BatteryChargeStatus=$null})){Assert-True (!(Test-DriverPower ([pscustomobject]$sample))) 'unsafe power refused'}
Assert-True ((Get-DriverOutcome $true $false $true $true 0)-ceq'app_ready_workshop_verification_required') 'exact app ready is not ledger verification'
Assert-True ((Get-DriverOutcome $false $true $false $true 0)-ceq'rehearsal_receipt_present_handoff_pending') 'handoff pending'
Assert-True ((Get-DriverOutcome $false $true $true $true 0)-ceq'inspect_interrupted_or_restored_state') 'cutover incomplete'
Assert-True ((Get-DriverOutcome $true $false $true $true 1)-ceq'inspect_interrupted_or_restored_state') 'unexpected ready after failed exit'
$temp=Join-Path ([IO.Path]::GetTempPath()) ('weave-driver-'+[guid]::NewGuid().ToString('N')+'.json')
try{
 Write-DriverOnce $temp @{phase='synthetic'}
 Assert-Throws {Write-DriverOnce $temp @{phase='repeat'}} 'marker no overwrite'
 Assert-True ((Get-Content -LiteralPath $temp -Raw|ConvertFrom-Json).phase-ceq'synthetic') 'marker bytes unchanged'
}finally{if(Test-Path -LiteralPath $temp){Remove-Item -LiteralPath $temp -Force}}
$commands=@($ast.FindAll({param($n)$n-is[System.Management.Automation.Language.CommandAst]},$true))
foreach($cmd in $commands){Assert-True ($cmd.GetCommandName()-notin@('Invoke-Expression','Start-Process','Register-ScheduledTask','Invoke-Command','Start-Service','Stop-Service')) 'no general command authority'}
$raw=Get-Content -LiteralPath $path -Raw
Assert-True ($raw.Contains('& $pwsh -NoProfile -NonInteractive -File $prep')) 'fixed prep path'
Assert-True ($raw.Contains('& $pwsh -NoProfile -NonInteractive -File $supervisor')) 'fixed supervisor path'
Assert-True ($raw.Contains('default_transaction_read_only=on')) 'read-only exact ledger'
Write-Output 'Synthetic driver parser, identity, power, marker and truthfulness checks passed; no host action invoked.'

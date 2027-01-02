$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
$source=Join-Path $PSScriptRoot '../selfhost/windows-network-continuity.ps1'
$tokens=$null;$errors=$null
$ast=[System.Management.Automation.Language.Parser]::ParseFile($source,[ref]$tokens,[ref]$errors)
if($errors.Count){throw ($errors.Message-join'; ')}
foreach($name in @('Get-NetworkRecoveryDecision','Read-NetworkHealthBody','Edge-TransportStatus','TextDigest','Parse-PlanInstant','Read-PinnedPlan','New-OnceReceipt')){
 $node=$ast.Find({param($n) $n-is[System.Management.Automation.Language.FunctionDefinitionAst] -and $n.Name-eq$name},$true)
 if(!$node){throw ('Missing function '+$name)}
 . ([scriptblock]::Create($node.Extent.Text))
}
$full=[pscustomobject]@{status='ready';releaseSha=('a'*40);checks=[pscustomobject]@{database=$true;accounts=$true;media=$true;fileFolders=$true}}
if((Read-NetworkHealthBody $full 200).status-ne'ready'){throw 'All four explicit network readiness booleans must pass'}
$full.status='blocked';$full.checks.fileFolders=$false
if((Read-NetworkHealthBody $full 503).status-ne'blocked'){throw 'False File Folder readiness must block'}
$full.status='ready';$full.checks.PSObject.Properties.Remove('fileFolders')
if((Read-NetworkHealthBody $full 200).status-ne'unverified'){throw 'Missing File Folder readiness must be unverified'}
$full.checks|Add-Member -NotePropertyName fileFolders -NotePropertyValue 'true'
if((Read-NetworkHealthBody $full 200).status-ne'unverified'){throw 'Non-boolean File Folder readiness must be unverified'}
$now=@{observedAt=[DateTimeOffset]'2027-01-01T19:50:00Z';localStatus='unreachable';localRelease=$null;publicStatus='tunnel_1033';publicRelease=$null;appListener=$false;dbListener=$true;routesKnown=$true;hasDefaultRoute=$true;routeHash=('a'*64);powerSafe=$true;taskRetryable=$true;taskOccurrence='fixture'}
$prior=$now.Clone();$prior.observedAt=$now.observedAt.AddSeconds(-65)
if((Get-NetworkRecoveryDecision $now $prior $true $false $false $true)-ne'start_pinned_existing_task'){throw 'Exact stable approved delayed startup could not recover'}
if((Get-NetworkRecoveryDecision $now @{} $true $false $false $true)-ne'startup_wait_stability'){throw 'Missing first observation must wait under strict mode'}
$previousNoDb=$prior.Clone();$previousNoDb.dbListener=$false
if((Get-NetworkRecoveryDecision $now $previousNoDb $true $false $false $true)-ne'startup_wait_stability'){throw 'A newly appeared DB listener must stabilize before a retry'}

# Every guard independently blocks execution, including battery and stale attempts.
foreach($mutation in @(
 @{localStatus='blocked'},@{localStatus='unverified'},@{localStatus='ready';localRelease=('a'*40)},@{appListener=$true},@{appListener=$null},
 @{dbListener=$false},@{dbListener=$null},@{routesKnown=$false},@{hasDefaultRoute=$false},@{powerSafe=$false},@{taskRetryable=$false},
 @{routeHash=('b'*64)},@{taskOccurrence='changed'},@{observedAt=$prior.observedAt.AddSeconds(10)}
)){
 $fixture=$now.Clone();foreach($key in $mutation.Keys){$fixture[$key]=$mutation[$key]}
 if((Get-NetworkRecoveryDecision $fixture $prior $true $false $false $true)-eq'start_pinned_existing_task'){throw 'A failed evidence guard allowed startup'}
}
foreach($case in @(@($false,$false,$false,$true),@($true,$true,$false,$true),@($true,$false,$true,$true),@($true,$false,$false,$false))){
 if((Get-NetworkRecoveryDecision $now $prior @case)-eq'start_pinned_existing_task'){throw 'Plan, marker, cooldown or release gate bypassed'}
}
$ready=$now.Clone();$ready.localStatus='ready';$ready.localRelease='a'*40
if((Get-NetworkRecoveryDecision $ready $prior $true $false $false $true)-ne'public_tunnel_reported_unavailable'){throw '1033 caused a healthy app startup retry'}
$ready.publicStatus='ready';$ready.publicRelease='a'*40
if((Get-NetworkRecoveryDecision $ready $prior $true $false $false $true)-ne'paths_ready'){throw 'Matching ready paths would repeat startup'}
$invalid=$ready.Clone();$invalid.localRelease=$null;$invalid.publicRelease=$null
if((Get-NetworkRecoveryDecision $invalid $prior $true $false $false $true)-ne'laptop_app_unverified'){throw 'Missing release evidence was declared ready'}
$ready.publicRelease='b'*40
if((Get-NetworkRecoveryDecision $ready $prior $true $false $false $true)-ne'release_mismatch'){throw 'Release mismatch would trigger recovery'}
if((Edge-TransportStatus 'tcp_reachable' 'tcp_unverified')-ne'ipv4_observed_ipv6_unverified'){throw 'IPv4-only reachability missed'}
if((Edge-TransportStatus 'unverified' 'tcp_reachable')-ne'ipv6_observed_ipv4_unverified'){throw 'IPv6-only reachability missed'}
if((Edge-TransportStatus 'tcp_reachable' 'tcp_reachable')-ne'both_observed'){throw 'Both-family result lost'}
if((Edge-TransportStatus 'dns_unverified' 'tcp_unverified')-ne'neither_verified'){throw 'Unknown transport claimed verified'}

# Pure synthetic task/action identity tests. No task actually read or started.
$taskName='Weave - Resume laptop server at sign-in';$taskPath='\'
$fakeSid='S-1-5-21-1234';$account='HOST\Owner'
$exe='C:\Weave\pwsh.exe';$file='C:\Weave\private-connector\Invoke-WeaveProductionRecovery.ps1'
$script:expectedExe=$exe;$script:expectedScript=$file
$argsString='-NoProfile -NonInteractive -File "'+$file+'"'
$script:plan=[pscustomobject]@{version=1;authorization='ARM ONE EXISTING STARTUP RETRY';taskName=$taskName;taskPath=$taskPath;principalSid=$fakeSid;approvedAt=[DateTimeOffset]::UtcNow.AddMinutes(-1).ToString('o');expiresAt=[DateTimeOffset]::UtcNow.AddHours(1).ToString('o');actionExecutablePath=$exe;actionExecutableSha256=('a'*64);scriptPath=$file;scriptSha256=('b'*64);actionArgumentsSha256=(TextDigest $argsString);actionWorkingDirectorySha256=(TextDigest 'C:\Weave')}
$script:task=[pscustomobject]@{State='Ready';Actions=@([pscustomobject]@{Execute=$exe;Arguments=$argsString;WorkingDirectory='C:\Weave'});Principal=[pscustomobject]@{UserId=$fakeSid;RunLevel='Limited';LogonType='Interactive'};Settings=[pscustomobject]@{MultipleInstances='IgnoreNew'}}
function Assert-ProtectedState {param($Path,$Sid,[switch]$File)}
function Assert-RegularPath {param($Path,[switch]$Directory)}
function Assert-FileDigest {param($Path,$Digest);if($Path-eq$script:expectedExe-and$Digest-ne('a'*64)){throw 'bad exe'};if($Path-eq$script:expectedScript-and$Digest-ne('b'*64)){throw 'bad script'}}
function Get-Item {param($LiteralPath) return @{Length=2000}}
function Get-Content {param($LiteralPath,[switch]$Raw);return ($script:plan|ConvertTo-Json)}
function Read-ExistingTask {return $script:task}
function Expect-Refusal {
 $refused=$false
 try{Read-PinnedPlan 'C:\Weave\plan.json' ('c'*64) $fakeSid $account|Out-Null}catch{$refused=$true}
 if(!$refused){throw 'Altered task/plan accepted'}
}
if((Read-PinnedPlan 'C:\Weave\plan.json' ('c'*64) $fakeSid $account).taskName-cne$taskName){throw 'Valid pinned owner action rejected'}
$script:task.State='Running';Expect-Refusal;$script:task.State='Ready'
$script:task.Principal.RunLevel='Highest';Expect-Refusal;$script:task.Principal.RunLevel='Limited'
$script:task.Settings.MultipleInstances='Parallel';Expect-Refusal;$script:task.Settings.MultipleInstances='IgnoreNew'
$script:task.Principal.UserId='S-1-5-21-9999';Expect-Refusal;$script:task.Principal.UserId=$fakeSid
$script:task.Actions[0].Arguments='-Command anything';Expect-Refusal
$script:plan.actionArgumentsSha256=TextDigest $script:task.Actions[0].Arguments;Expect-Refusal
$script:task.Actions[0].Arguments='-ExecutionPolicy Bypass '+$argsString;$script:plan.actionArgumentsSha256=TextDigest $script:task.Actions[0].Arguments;Expect-Refusal
$script:task.Actions[0].Arguments=$argsString;$script:plan.actionArgumentsSha256=TextDigest $argsString
$script:plan.scriptSha256='d'*64;Expect-Refusal;$script:plan.scriptSha256='b'*64
$script:plan.expiresAt=[DateTimeOffset]::UtcNow.AddMinutes(-1).ToString('o');Expect-Refusal
# Prove atomic marker refuses replacement, using only a synthetic temp file.
$temp=Join-Path ([IO.Path]::GetTempPath()) ('weave-network-fixture-'+[Guid]::NewGuid().ToString('N')+'.json')
try{
 New-OnceReceipt $temp @{state='attempt_started'}
 $refused=$false
 try{New-OnceReceipt $temp @{state='second_attempt'}}catch{$refused=$true}
 if(!$refused -or [IO.File]::ReadAllText($temp)-notmatch'attempt_started'){throw 'Interruption marker replayed'}
}finally{[IO.File]::Delete($temp)}
$commands=$ast.FindAll({param($n) $n-is[System.Management.Automation.Language.CommandAst]},$true)
$starts=@($commands|Where-Object {$_.GetCommandName()-eq'Start-ScheduledTask'})
if($starts.Count-ne1 -or $starts[0].Extent.Text-notmatch"'Weave - Resume laptop server at sign-in'"){throw 'Recovery dispatch not exact fixed task'}
foreach($command in $commands){
 if($command.GetCommandName()-in@('Invoke-Expression','Invoke-Command','Restart-Computer','Stop-Process','Stop-ScheduledTask','Register-ScheduledTask','Unregister-ScheduledTask','Set-ScheduledTask','Set-ExecutionPolicy','Set-NetRoute','Enable-NetAdapter','Disable-NetAdapter','Set-NetIPInterface','Start-Process')){throw 'Forbidden host mutation'}
}
Write-Output 'Windows continuity: real parser, synthetic readiness/route/power/identity/cooldown/interruption cases passed; no host task was run.'

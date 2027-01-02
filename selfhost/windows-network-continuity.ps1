#requires -Version 5.1
<#
Local Eight continuity supervisor. Read-only by default; no remotely callable
operation. An explicitly owner-pinned plan can request ONE run of the exact
already-installed, reviewed start-only sign-in task after delayed startup.
No stop/restart process, task changes, network changes or recovery on battery.
#>
[CmdletBinding()]
param([switch]$Apply,[ValidatePattern('^[a-fA-F0-9]{64}$')][string]$PlanSha256)
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'

function Get-NetworkRecoveryDecision([hashtable]$Now,[hashtable]$Prior,[bool]$PlanVerified,[bool]$AlreadyAttempted,[bool]$Cooldown,[bool]$ReleaseFree){
 if($Now.localStatus-eq'ready'){
  if($Now.localRelease-notmatch'^[a-f0-9]{40}$'){return 'laptop_app_unverified'}
  if($Now.publicStatus-eq'ready' -and $Now.localRelease-ceq$Now.publicRelease){return 'paths_ready'}
  if($Now.publicStatus-eq'tunnel_1033'){return 'public_tunnel_reported_unavailable'}
  if($Now.publicRelease -and $Now.localRelease-cne$Now.publicRelease){return 'release_mismatch'}
  return 'public_route_unverified'
 }
 if($Now.localStatus-eq'blocked'){return 'laptop_dependency_blocked'}
 if($Now.localStatus-ne'unreachable' -or $null-eq$Now.appListener -or $Now.appListener){return 'laptop_app_unverified'}
 if($null-eq$Now.dbListener -or !$Now.dbListener){return 'database_listener_unverified'}
 if(!$Now.routesKnown -or !$Now.hasDefaultRoute){return 'default_route_unverified'}
 if(!$Now.powerSafe){return 'startup_retry_blocked_power'}
 if(!$PlanVerified){return 'startup_retry_review_required'}
 if(!$Now.taskRetryable){return 'startup_task_not_retryable'}
 if($AlreadyAttempted){return 'startup_retry_already_attempted'}
 if($Cooldown){return 'startup_retry_cooldown'}
 if(!$ReleaseFree){return 'release_in_progress'}
 # Stable listener/route observations, at least 60 seconds apart. Last task
 # failure must be the same occurrence, not inferred database readiness.
 if($null-eq$Prior -or $Prior.Count-eq0 -or $Prior.localStatus-ne'unreachable' -or $null-eq$Prior.appListener -or $Prior.appListener -or !$Prior.dbListener -or !$Prior.routesKnown -or !$Prior.hasDefaultRoute -or !$Prior.powerSafe -or !$Prior.taskRetryable -or $Prior.routeHash-cne$Now.routeHash -or $Prior.taskOccurrence-cne$Now.taskOccurrence -or ($Now.observedAt-$Prior.observedAt).TotalSeconds-lt60 -or ($Now.observedAt-$Prior.observedAt).TotalSeconds-gt180){return 'startup_wait_stability'}
 return 'start_pinned_existing_task'
}
function TextDigest([string]$Text){
 $sha=[Security.Cryptography.SHA256]::Create()
 try{return ([BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($Text)))).Replace('-','').ToLowerInvariant()}
 finally{$sha.Dispose()}
}
function Assert-RegularPath([string]$Path,[switch]$Directory){
 if(![IO.Path]::IsPathRooted($Path)){throw 'Expected absolute local path.'}
 $full=[IO.Path]::GetFullPath($Path)
 if($full-notmatch'^[A-Za-z]:\\'){throw 'Expected local drive path.'}
 if(!(Test-Path -LiteralPath $full -PathType $(if($Directory){'Container'}else{'Leaf'}))){throw 'Pinned local path unavailable.'}
 $check=$full
 do{
  if((Get-Item -LiteralPath $check -Force).Attributes-band[IO.FileAttributes]::ReparsePoint){throw 'Pinned path must not traverse a link or junction.'}
  $parent=Split-Path -Parent $check
  if(!$parent -or $parent-eq$check){break};$check=$parent
 }while($true)
}
function Assert-FileDigest([string]$Path,[string]$Digest){
 Assert-RegularPath $Path
 if($Digest-notmatch'^[a-fA-F0-9]{64}$' -or (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash-ine$Digest){throw 'Pinned file digest differs.'}
}
function Assert-ProtectedState([string]$Path,[string]$Sid,[switch]$File){
 if($File){Assert-RegularPath $Path}else{Assert-RegularPath $Path -Directory}
 $acl=Get-Acl -LiteralPath $Path
 if($acl.GetOwner([Security.Principal.SecurityIdentifier]).Value-ne$Sid){throw 'Continuity state must belong to the local owner.'}
 $allowed=@($Sid,'S-1-5-18','S-1-5-32-544')
 foreach($rule in $acl.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])){
  if($rule.AccessControlType-eq[Security.AccessControl.AccessControlType]::Allow -and $rule.IdentityReference.Value-notin$allowed -and ($rule.FileSystemRights-band([Security.AccessControl.FileSystemRights]::Write-bor[Security.AccessControl.FileSystemRights]::DeleteSubdirectoriesAndFiles-bor[Security.AccessControl.FileSystemRights]::ChangePermissions-bor[Security.AccessControl.FileSystemRights]::TakeOwnership-bor[Security.AccessControl.FileSystemRights]::Delete))){throw 'Continuity state grants unexpected write access.'}
 }
}
function Read-NetworkHealthBody($Json,[int]$Code){
 $unknown=@{status='unverified';release=$null}
 try{
  if($Json.releaseSha-isnot[string] -or $Json.releaseSha-notmatch'^[a-fA-F0-9]{40}$'){return $unknown}
  $checks=@{}
  foreach($key in @('database','accounts','media','fileFolders')){
   $property=$Json.checks.PSObject.Properties[$key]
   if($null-eq$property -or $property.Value-isnot[bool]){return $unknown}
   $checks[$key]=$property.Value
  }
  $ready=$checks.database -and $checks.accounts -and $checks.media -and $checks.fileFolders
  $status=if($ready){'ready'}else{'blocked'}
  if($Json.status-cne$status -or ($ready -and $Code-ne200) -or (!$ready -and $Code-ne503)){return $unknown}
  return @{status=$status;release=$Json.releaseSha.ToLowerInvariant()}
 }catch{return $unknown}
}
function Read-Health([bool]$Public){
 $unknown=@{status='unverified';release=$null};$response=$null;$client=$null;$handler=$null;$deadline=$null;$stream=$null;$bytes=$null
 try{
  Add-Type -AssemblyName System.Net.Http
  $handler=[Net.Http.HttpClientHandler]::new();$handler.AllowAutoRedirect=$false;$handler.UseCookies=$false;$handler.UseProxy=$false
  $client=[Net.Http.HttpClient]::new($handler)
  $deadline=[Threading.CancellationTokenSource]::new([TimeSpan]::FromSeconds(8))
  $uri=if($Public){'https://weavingsystem.online/api/health/ready'}else{'http://127.0.0.1:31920/api/health/ready'}
  $response=$client.GetAsync($uri,[Net.Http.HttpCompletionOption]::ResponseHeadersRead,$deadline.Token).GetAwaiter().GetResult()
  $code=[int]$response.StatusCode;$media=$response.Content.Headers.ContentType
  $possible1033=$Public -and $code-eq530 -and $response.Headers.Contains('CF-Ray') -and $null-ne$media -and $media.MediaType-eq'text/html'
  if(!$possible1033 -and ($code-notin@(200,503) -or $null-eq$media -or $media.MediaType-cne'application/json')){return $unknown}
  $limit=if($possible1033){32768}else{8192}
  if($response.Content.Headers.ContentLength-gt$limit){return $unknown}
  $stream=$response.Content.ReadAsStreamAsync().GetAwaiter().GetResult()
  $bytes=[IO.MemoryStream]::new();$buffer=[byte[]]::new(1024)
  do{
   $n=$stream.ReadAsync($buffer,0,$buffer.Length,$deadline.Token).GetAwaiter().GetResult()
   if($bytes.Length+$n-gt$limit){return $unknown};$bytes.Write($buffer,0,$n)
  }while($n-gt0)
  $body=[Text.Encoding]::UTF8.GetString($bytes.ToArray())
  if($possible1033){
   $plain=($body-replace'<[^>]*>',' ')-replace'\s+',' '
   if($plain-match'\berror(?: code)?\s+1033\b' -and $plain-match'\bcloudflare tunnel error\b'){return @{status='tunnel_1033';release=$null}}
   return $unknown
  }
  return Read-NetworkHealthBody ($body|ConvertFrom-Json) $code
 }catch{if($null-eq$response){return @{status='unreachable';release=$null}};return $unknown}
 finally{foreach($item in @($stream,$response,$client,$handler,$deadline,$bytes)){if($null-ne$item){$item.Dispose()}}}
}
function Read-Routes {
 try{
  $routes=@(Get-NetRoute -ErrorAction Stop|Where-Object {$_.DestinationPrefix-in@('0.0.0.0/0','::/0')})
  $rows=@($routes|ForEach-Object{([string]$_.DestinationPrefix)+'|'+([string]$_.InterfaceIndex)+'|'+([string]$_.NextHop)+'|'+([string]$_.RouteMetric)}|Sort-Object -Unique)
  return @{known=$true;present=($rows.Count-gt0);hash=(TextDigest ($rows-join[Environment]::NewLine))}
 }catch{return @{known=$false;present=$false;hash=$null}}
}
# Test one address per family at the fixed observed tunnel edge and port.
# Results identify transport reachability only, not carrier/data balance/cause.
function Read-EdgeFamily([string]$Family){
 if($Family-notin@('A','AAAA')){return 'unverified'}
 $client=$null
 try{
  $record=Resolve-DnsName -Name 'region1.v2.argotunnel.com' -Type $Family -DnsOnly -QuickTimeout -ErrorAction Stop|Where-Object {$_.Type-eq$Family -and $_.IPAddress}|Select-Object -First 1
  if(!$record){return 'dns_unverified'}
  $ip=[Net.IPAddress]::Parse([string]$record.IPAddress)
  $expected=if($Family-eq'A'){[Net.Sockets.AddressFamily]::InterNetwork}else{[Net.Sockets.AddressFamily]::InterNetworkV6}
  if($ip.AddressFamily-ne$expected){return 'dns_unverified'}
  $client=[Net.Sockets.TcpClient]::new($expected)
  $connect=$client.ConnectAsync($ip,7844)
  if(!$connect.Wait(3500) -or !$client.Connected){return 'tcp_unverified'}
  return 'tcp_reachable'
 }catch{return 'unverified'}
 finally{if($null-ne$client){$client.Dispose()}}
}
function Edge-TransportStatus([string]$IPv4,[string]$IPv6){
 if($IPv4-eq'tcp_reachable' -and $IPv6-ne'tcp_reachable'){return 'ipv4_observed_ipv6_unverified'}
 if($IPv6-eq'tcp_reachable' -and $IPv4-ne'tcp_reachable'){return 'ipv6_observed_ipv4_unverified'}
 if($IPv4-eq'tcp_reachable' -and $IPv6-eq'tcp_reachable'){return 'both_observed'}
 return 'neither_verified'
}
function Read-Power {
 try{
  Add-Type -AssemblyName System.Windows.Forms
  $power=[System.Windows.Forms.SystemInformation]::PowerStatus
  return ($power.PowerLineStatus-eq'Online' -and $power.BatteryLifePercent-ge0.30)
 }catch{return $false}
}
$taskName='Weave - Resume laptop server at sign-in';$taskPath='\'
function Read-ExistingTask {
 return Get-ScheduledTask -TaskName 'Weave - Resume laptop server at sign-in' -TaskPath '\' -ErrorAction Stop
}
function Read-TaskEvidence {
 try{
  $task=Read-ExistingTask
  $info=Get-ScheduledTaskInfo -TaskName 'Weave - Resume laptop server at sign-in' -TaskPath '\' -ErrorAction Stop
  $last=[DateTimeOffset]$info.LastRunTime
  $age=([DateTimeOffset]::Now-$last).TotalMinutes
  # Exit 1 is failed startup, not proof of database/network cause.
  return @{retryable=($task.State-eq'Ready' -and [long]$info.LastTaskResult-eq1 -and $age-ge1 -and $age-le10);occurrence=$last.UtcDateTime.Ticks.ToString()}
 }catch{return @{retryable=$false;occurrence=$null}}
}
function Read-Observation {
 $local=Read-Health $false;$public=Read-Health $true
 $appListener=$null;$dbListener=$null
 try{
  $listeners=@(Get-NetTCPConnection -State Listen -ErrorAction Stop)
  $appListener=[bool]($listeners|Where-Object {$_.LocalPort-eq31920})
  $dbListener=[bool]($listeners|Where-Object {$_.LocalPort-eq55439})
 }catch{}
 $routes=Read-Routes;$task=Read-TaskEvidence
 $transport='not_tested'
 if($public.status-eq'tunnel_1033' -and $local.status-eq'ready'){$transport=Edge-TransportStatus (Read-EdgeFamily 'A') (Read-EdgeFamily 'AAAA')}
 return @{observedAt=[DateTimeOffset]::UtcNow;localStatus=$local.status;localRelease=$local.release;publicStatus=$public.status;publicRelease=$public.release;edgeTransport=$transport;appListener=$appListener;dbListener=$dbListener;routesKnown=$routes.known;hasDefaultRoute=$routes.present;routeHash=$routes.hash;powerSafe=(Read-Power);taskRetryable=$task.retryable;taskOccurrence=$task.occurrence}
}
function Parse-PlanInstant($Value){
 if($Value-is[DateTimeOffset]){return $Value}
 if($Value-is[DateTime] -and $Value.Kind-ne[DateTimeKind]::Unspecified){return [DateTimeOffset]$Value}
 if($Value-is[string] -and $Value-match'(?i)(?:Z|[+-]\d{2}:\d{2})$'){return [DateTimeOffset]::Parse($Value)}
 throw 'Plan time must have an explicit timezone.'
}
function Read-PinnedPlan([string]$File,[string]$Digest,[string]$Sid,[string]$Account){
 Assert-ProtectedState $File $Sid -File
 Assert-FileDigest $File $Digest
 if((Get-Item -LiteralPath $File).Length-gt8192){throw 'Plan too large.'}
 $plan=Get-Content -LiteralPath $File -Raw|ConvertFrom-Json
 $expectedFields=@('actionArgumentsSha256','actionExecutablePath','actionExecutableSha256','actionWorkingDirectorySha256','approvedAt','authorization','expiresAt','principalSid','scriptPath','scriptSha256','taskName','taskPath','version')
 if((@($plan.PSObject.Properties.Name|Sort-Object)-join',')-cne(@($expectedFields|Sort-Object)-join',')){throw 'Unexpected plan fields.'}
 foreach($key in $expectedFields){if($key-notin@('version','approvedAt','expiresAt') -and $plan.PSObject.Properties[$key].Value-isnot[string]){throw 'Plan fields must be strings.'}}
 if($plan.version-isnot[int] -and $plan.version-isnot[long]){throw 'Invalid plan version.'}
 if($plan.version-ne1 -or $plan.authorization-cne'ARM ONE EXISTING STARTUP RETRY' -or $plan.taskName-cne$taskName -or $plan.taskPath-cne$taskPath -or $plan.principalSid-cne$Sid){throw 'Plan scope or local owner differs.'}
 $approved=Parse-PlanInstant $plan.approvedAt;$expires=Parse-PlanInstant $plan.expiresAt
 $now=[DateTimeOffset]::UtcNow
 if($approved-gt$now -or $expires-le$now -or $expires-gt$approved.AddHours(24)){throw 'Plan expired or exceeded one day.'}
 if($plan.actionExecutablePath-notmatch'(?i)\\pwsh\.exe$' -or $plan.scriptPath-notmatch'(?i)\\private-connector\\Invoke-WeaveProductionRecovery\.ps1$'){throw 'Expected reviewed existing Weave startup script and pinned PowerShell 7.'}
 Assert-FileDigest $plan.actionExecutablePath $plan.actionExecutableSha256
 Assert-FileDigest $plan.scriptPath $plan.scriptSha256
 $task=Read-ExistingTask;$actions=@($task.Actions)
 if($actions.Count-ne1 -or $task.State-ne'Ready' -or $task.Principal.UserId-notin@($Sid,$Account) -or $task.Principal.RunLevel-ne'Limited' -or $task.Principal.LogonType-ne'Interactive' -or $task.Settings.MultipleInstances-ne'IgnoreNew'){throw 'Task is not the pinned interactive owner startup action.'}
 $action=$actions[0]
 if($action.Execute.Trim('"')-ine$plan.actionExecutablePath -or (TextDigest ([string]$action.Arguments))-cne$plan.actionArgumentsSha256 -or (TextDigest ([string]$action.WorkingDirectory))-cne$plan.actionWorkingDirectorySha256){throw 'Task action identity changed.'}
 # Digest-pinned action must point to exactly the reviewed file, never command
 # mode, encoded commands, an execution policy override or another script.
 $scriptArg=[regex]::Match([string]$action.Arguments,'(?i)^(?:(?:-NoProfile|-NoLogo|-NonInteractive|-WindowStyle\s+Hidden)\s+)*-File\s+(?:"([^"]+)"|([^\s"]+))(?:\s+.*)?$')
 if(!$scriptArg.Success){throw 'Task script was not specified as a file.'}
 $fileArg=if($scriptArg.Groups[1].Success){$scriptArg.Groups[1].Value}else{$scriptArg.Groups[2].Value}
 if($fileArg-ine$plan.scriptPath){throw 'Task action points to another script.'}
 if($action.WorkingDirectory){Assert-RegularPath $action.WorkingDirectory -Directory}
 return $plan
}
function New-OnceReceipt([string]$Path,[hashtable]$Receipt){
 $file=[IO.File]::Open($Path,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
 try{$data=[Text.Encoding]::UTF8.GetBytes(($Receipt|ConvertTo-Json -Compress));$file.Write($data,0,$data.Length);$file.Flush($true)}finally{$file.Dispose()}
}
function Public-Receipt([hashtable]$Evidence,[string]$Decision){
 [pscustomobject]@{observedAt=$Evidence.observedAt.ToString('o');status=$Decision;localStatus=$Evidence.localStatus;publicStatus=$Evidence.publicStatus;edgeTransport=$Evidence.edgeTransport;appListener=$Evidence.appListener;dbListener=$Evidence.dbListener;routesKnown=$Evidence.routesKnown;hasDefaultRoute=$Evidence.hasDefaultRoute;powerSafe=$Evidence.powerSafe;startupTaskRetryable=$Evidence.taskRetryable;limitations='Listeners are not proof of readiness. Error 1033 is a tunnel report, not a root cause. No database/schema/ledger mutation, deployment, route change or process-stop action is authorized.'}|ConvertTo-Json -Compress
}
if($env:OS-ne'Windows_NT'){throw 'Local continuity supervisor is for the Windows origin only.'}
$first=Read-Observation
if(!$Apply){Public-Receipt $first (Get-NetworkRecoveryDecision $first @{} $false $false $false $true);return}
if(!$PlanSha256){throw 'Explicit pinned local plan digest is required.'}
$identity=[Security.Principal.WindowsIdentity]::GetCurrent()
if(([Security.Principal.WindowsPrincipal]::new($identity)).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)){throw 'Run under normal owner account only.'}
$sid=$identity.User.Value
$state=Join-Path $env:LOCALAPPDATA 'Weave\NetworkContinuity'
Assert-ProtectedState $state $sid
$planFile=Join-Path $state 'approved-network-recovery.json'
$mutex=[Threading.Mutex]::new($false,('Local\WeaveNetworkContinuity-'+$sid))
$releaseMutex=[Threading.Mutex]::new($false,('Local\WeaveReleaseSupervisor-'+$sid))
$owned=$false;$releaseOwned=$false
try{
 try{$owned=$mutex.WaitOne(0)}catch [Threading.AbandonedMutexException]{$owned=$true;Public-Receipt $first 'review_interrupted_continuity';return}
 if(!$owned){throw 'Existing continuity supervisor active.'}
 $plan=Read-PinnedPlan $planFile $PlanSha256 $sid $identity.Name
 $marker=Join-Path $state ('attempt-'+$PlanSha256.ToLowerInvariant()+'.json')
 $attempted=Test-Path -LiteralPath $marker
 $cooldown=@(Get-ChildItem -LiteralPath $state -File -Filter 'attempt-*.json'|Where-Object {$_.Name-match'^attempt-[a-f0-9]{64}\.json$' -and $_.LastWriteTimeUtc-gt[DateTime]::UtcNow.AddMinutes(-15)}).Count-gt0
 $decision=Get-NetworkRecoveryDecision $first @{} $true $attempted $cooldown $true
 if($decision-ne'startup_wait_stability'){Public-Receipt $first $decision;return}
 Start-Sleep -Seconds 65
 try{$releaseOwned=$releaseMutex.WaitOne(0)}catch [Threading.AbandonedMutexException]{$releaseOwned=$true;Public-Receipt $first 'review_interrupted_release';return}
 $final=Read-Observation
 $decision=Get-NetworkRecoveryDecision $final $first $true (Test-Path -LiteralPath $marker) $cooldown $releaseOwned
 if($decision-ne'start_pinned_existing_task'){Public-Receipt $final $decision;return}
 # Last-moment identity and power validation; marker persists after interruption.
 $plan=Read-PinnedPlan $planFile $PlanSha256 $sid $identity.Name
 if(!(Read-Power)){Public-Receipt $final 'startup_retry_blocked_power';return}
 $latestTask=Read-TaskEvidence
 if(!$latestTask.retryable -or $latestTask.occurrence-cne$final.taskOccurrence){Public-Receipt $final 'startup_task_not_retryable';return}
 # Fail closed if the app appeared, the database listener disappeared, or
 # the default-route table changed during final pin validation.
 try{
  $latestListeners=@(Get-NetTCPConnection -State Listen -ErrorAction Stop)
  if(($latestListeners|Where-Object {$_.LocalPort-eq31920}) -or !($latestListeners|Where-Object {$_.LocalPort-eq55439})){Public-Receipt $final 'startup_listener_changed';return}
 }catch{Public-Receipt $final 'startup_listener_unverified';return}
 $latestRoutes=Read-Routes
 if(!$latestRoutes.known -or !$latestRoutes.present -or $latestRoutes.hash-cne$final.routeHash){Public-Receipt $final 'startup_route_changed';return}
 Assert-ProtectedState $state $sid
 if(@(Get-ChildItem -LiteralPath $state -File -Filter 'attempt-*.json'|Where-Object {$_.Name-match'^attempt-[a-f0-9]{64}\.json$' -and $_.LastWriteTimeUtc-gt[DateTime]::UtcNow.AddMinutes(-15)}).Count-gt0){Public-Receipt $final 'startup_retry_cooldown';return}
 New-OnceReceipt $marker @{time=[DateTimeOffset]::UtcNow.ToString('o');kind='existing-startup-task-request';state='attempt_started'}
 try{
  Start-ScheduledTask -TaskName 'Weave - Resume laptop server at sign-in' -TaskPath '\' -ErrorAction Stop
  New-OnceReceipt (Join-Path $state ('requested-'+$PlanSha256.ToLowerInvariant()+'.json')) @{time=[DateTimeOffset]::UtcNow.ToString('o');state='task_start_requested_not_verified'}
  Public-Receipt $final 'startup_retry_requested_not_verified'
 }catch{Public-Receipt $final 'startup_retry_attempt_unverified'}
}finally{
 if($releaseOwned){$releaseMutex.ReleaseMutex()};$releaseMutex.Dispose()
 if($owned){$mutex.ReleaseMutex()};$mutex.Dispose()
}

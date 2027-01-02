#requires -Version 5.1
<#
WEAVE laptop connection. Review before running on a company-owned Windows laptop.
Outbound HTTPS only. Fixed checks and optional Linux/Docker setup. No web shell.
Run with -Pair once; add -AllowSetup only to permit the two installation actions.
Add -OriginProbe only to permit fixed, read-only origin checks.
Keep this window running. Ctrl+C disconnects the running worker.
-Resident with -OriginProbe provides a bounded read-only reconnection mode.
#>
[CmdletBinding()]
param([switch]$Pair,[switch]$AllowSetup,[switch]$Once,[switch]$Training,[switch]$OriginProbe,[switch]$SourceRehearsal,[switch]$Resident)
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
if($env:OS -ne 'Windows_NT'){throw 'This worker is for a Windows laptop.'}
if($SourceRehearsal -and ($Pair -or $Training -or $AllowSetup -or $OriginProbe)){throw 'Source rehearsal uses an existing pair and must run alone.'}
if($Resident -and (-not $OriginProbe -or $Pair -or $AllowSetup -or $Once -or $Training -or $SourceRehearsal)){throw 'Resident mode requires an existing pair, -OriginProbe and no other operation modes.'}
$Api='https://weavingsystem.online/api/system/laptop-worker'
$Root=Join-Path $env:LOCALAPPDATA 'Weave\LaptopWorker'
$CredentialFile=Join-Path $Root 'connection.xml'
$script:Token=''
$script:ConnectionLost=$false
$Wsl=Join-Path $env:WINDIR 'System32\wsl.exe'

function Send-Weave([hashtable]$Body){
 $headers=@{}
 if($script:Token){$headers.Authorization='Bearer '+$script:Token}
 $response=Invoke-RestMethod -Uri $Api -Method Post -ContentType 'application/json' -Headers $headers `
  -Body ($Body|ConvertTo-Json -Depth 6 -Compress) -MaximumRedirection 0 -TimeoutSec 20
 if(-not $response.success){throw 'Weave refused the laptop request.'}
 return $response
}
function Is-Administrator {
 $identity=[Security.Principal.WindowsIdentity]::GetCurrent()
 return ([Security.Principal.WindowsPrincipal]::new($identity)).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}
function Protect-LocalDirectory {
 foreach($path in @((Split-Path -Parent $Root),$Root,$CredentialFile)){
  if(Test-Path -LiteralPath $path){
   if((Get-Item -LiteralPath $path -Force).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Connection paths must not be links or junctions.'}
  }
 }
 New-Item -ItemType Directory -Path $Root -Force|Out-Null
 $sid=[Security.Principal.WindowsIdentity]::GetCurrent().User
 # Preserve owner/audit state and persist only modified access rules. The
 # Set-Acl provider can request SeSecurityPrivilege for unrelated sections,
 # which is unavailable in a normal local worker session.
 $acl=Get-Acl -LiteralPath $Root
 $acl.SetAccessRuleProtection($true,$false)
 foreach($rule in @($acl.Access)){$acl.RemoveAccessRuleSpecific($rule)}
 foreach($principal in @($sid,[Security.Principal.SecurityIdentifier]::new('S-1-5-18'))){
  $rule=[Security.AccessControl.FileSystemAccessRule]::new($principal,'FullControl','ContainerInherit, ObjectInherit','None','Allow')
  $acl.AddAccessRule($rule)
 }
 if($PSVersionTable.PSEdition -eq 'Core'){
  [IO.FileSystemAclExtensions]::SetAccessControl([IO.DirectoryInfo]::new($Root),$acl)
 }else{
  [IO.Directory]::SetAccessControl($Root,$acl)
 }
}
# A low-frequency table observation, not a claim about the actual internet path.
# No addresses, interface names, SIM details, or raw route fingerprints leave the host.
$script:ResidentNetworkCache=$null
$script:ResidentNetworkPreviousHash=$null
$script:ResidentNetworkChangedUntil=[DateTime]::MinValue
function Resident-NetworkSummary {
 $now=[DateTime]::UtcNow
 if($null -ne $script:ResidentNetworkCache -and $script:ResidentNetworkCache.until -gt $now){return $script:ResidentNetworkCache.summary}
 $summary=@{networkRoutesChecked=$false}
 try{
  $defaults=@(Get-NetRoute -ErrorAction Stop|Where-Object {$_.DestinationPrefix -in @('0.0.0.0/0','::/0')})
  $observed=@($defaults|ForEach-Object {([string]$_.DestinationPrefix)+'|'+([string]$_.InterfaceIndex)+'|'+([string]$_.NextHop)+'|'+([string]$_.RouteMetric)}|Sort-Object -Unique)
  # Only a local ephemeral hash. The table can differ even when the network still works.
  $hash=[Security.Cryptography.SHA256]::Create()
  try{$fingerprint=[BitConverter]::ToString($hash.ComputeHash([Text.Encoding]::UTF8.GetBytes(($observed -join "`n"))))}finally{$hash.Dispose()}
  if($null -ne $script:ResidentNetworkPreviousHash -and $script:ResidentNetworkPreviousHash -cne $fingerprint){$script:ResidentNetworkChangedUntil=$now.AddMinutes(5)}
  $script:ResidentNetworkPreviousHash=$fingerprint
  $summary.networkRoutesChecked=$true
  $summary.ipv4DefaultRoutePresent=[bool]($defaults|Where-Object {$_.DestinationPrefix -eq '0.0.0.0/0'})
  $summary.ipv6DefaultRoutePresent=[bool]($defaults|Where-Object {$_.DestinationPrefix -eq '::/0'})
  $summary.defaultRouteTableChanged=($script:ResidentNetworkChangedUntil -gt $now)
 }catch{}
 try{
  Add-Type -AssemblyName System.Windows.Forms
  $power=[System.Windows.Forms.SystemInformation]::PowerStatus
  $summary.powerRecoverySafe=($power.PowerLineStatus-eq'Online' -and $power.BatteryLifePercent-ge0.30)
 }catch{}
 $script:ResidentNetworkCache=@{until=$now.AddSeconds(60);summary=$summary}
 return $summary
}
# Resident uses a cheap Windows-only snapshot. It never starts WSL or Docker.
function Resident-Snapshot {
 $memory=0.0;$disk=0.0
 try{$memory=[math]::Round((Get-CimInstance Win32_OperatingSystem).TotalVisibleMemorySize/1MB,1)}catch{}
 try{$drive=$env:SystemDrive.TrimEnd(':');$disk=[math]::Round((Get-PSDrive -Name $drive).Free/1GB,1)}catch{}
 $result=@{windows=$true;logicalProcessors=[Environment]::ProcessorCount;memoryGiB=$memory;freeDiskGiB=$disk;
  setupAllowed=$false;administrator=$false;originProbeAllowed=$true;residentWorker=$true}
 $network=Resident-NetworkSummary
 foreach($key in $network.Keys){$result[$key]=$network[$key]}
 return $result
}
function Resident-HttpStatus($Record){
 try{ return [int]$Record.Exception.Response.StatusCode }catch{return 0}
}
# The state contains only a local pending receipt and finite backoff.
# A lost response never dispatches the same operation again. An identical
# receipt may be retried; the server's existing one-use lease remains authoritative.
function Invoke-ResidentStep([hashtable]$State){
 try{
  if($null -ne $State.pending){
   $accepted=Send-Weave $State.pending
   if(!$accepted.accepted){throw 'Receipt was not acknowledged.'}
   $State.pending=$null
   $State.failures=0
   return @{stop=$false;delay=15;event='receipt_accepted'}
  }
  $response=Send-Weave @{action='poll';snapshot=(Resident-Snapshot)}
  $State.failures=0
  if($null -eq $response.job){return @{stop=$false;delay=15;event='heartbeat'}}
  $job=$response.job
  if($job.id -isnot [string] -or $job.id -notmatch '^[a-fA-F0-9-]{36}$' -or $job.lease -isnot [string] -or $job.lease -notmatch '^[a-f0-9]{64}$' -or $job.operation -notin @('inspect','inspect_origin','install_linux','install_docker')){
   return @{stop=$true;delay=0;event='protocol_refused'}
  }
  # Resident is restricted locally even if the server incorrectly sends a setup job.
  if($job.operation -in @('inspect','inspect_origin')){
   try{$outcome=Run-Operation $job.operation}catch{$outcome=@{status='failed';code='operation_failed'}}
  }else{$outcome=@{status='failed';code='local_setup_required'}}
  $receipt=@{action='result';jobId=$job.id;lease=$job.lease;status=$outcome.status;code=$outcome.code;snapshot=(Resident-Snapshot)}
  if($outcome.ContainsKey('originEvidence')){$receipt.originEvidence=$outcome.originEvidence}
  $State.pending=$receipt
  # Submit only this receipt on the next step; never poll while unresolved.
  return @{stop=$false;delay=0;event='receipt_pending'}
 }catch{
  $status=Resident-HttpStatus $_
  if($status -in @(401,403)){return @{stop=$true;delay=0;event='authorization_refused'}}
  if($status -eq 409 -and $null -ne $State.pending){
   # The server refused this lease. Do not claim that the check succeeded,
   # resubmit a different result or requeue the original operation.
   $State.pending=$null;$State.failures=0
   return @{stop=$false;delay=15;event='receipt_refused'}
  }
  if($status -ge 400 -and $status -lt 500 -and $status -notin @(408,429)){
   return @{stop=$true;delay=0;event='protocol_refused'}
  }
  $State.failures=[math]::Min(5,([int]$State.failures+1))
  $delay=[math]::Min(60,5*[math]::Pow(2,$State.failures-1))
  return @{stop=$false;delay=[int]$delay;event='connection_waiting'}
 }
}

function Read-Wsl([string]$FixedArguments){
 if(-not(Test-Path -LiteralPath $Wsl)){return @{ok=$false;text=''}}
 $start=[Diagnostics.ProcessStartInfo]::new()
 $start.FileName=$Wsl;$start.Arguments=$FixedArguments
 $start.UseShellExecute=$false;$start.CreateNoWindow=$true
 $start.RedirectStandardOutput=$true;$start.RedirectStandardError=$true
 $process=[Diagnostics.Process]::new();$process.StartInfo=$start
 try{
  [void]$process.Start()
  $output=$process.StandardOutput.ReadToEndAsync();$errors=$process.StandardError.ReadToEndAsync()
  if(-not $process.WaitForExit(8000)){$process.Kill();return @{ok=$false;text=''}}
  return @{ok=($process.ExitCode -eq 0);text=($output.GetAwaiter().GetResult() -replace "`0",'')}
 }finally{$process.Dispose()}
}
function Laptop-Snapshot {
 $memory=0.0;$disk=0.0
 try{$memory=[math]::Round((Get-CimInstance Win32_OperatingSystem).TotalVisibleMemorySize/1MB,1)}catch{}
 try{$drive=$env:SystemDrive.TrimEnd(':');$disk=[math]::Round((Get-PSDrive -Name $drive).Free/1GB,1)}catch{}
 $wslStatus=Read-Wsl '--status'
 $distros=Read-Wsl '--list --quiet'
 $ubuntu=$distros.ok -and [bool]($distros.text -split "`r?`n"|Where-Object {$_.Trim() -ceq 'Ubuntu'})
 $docker=$false;$compose=$false
 if($ubuntu){
  $docker=(Read-Wsl '--distribution Ubuntu --user root -- docker info --format {{.ServerVersion}}').ok
  $compose=(Read-Wsl '--distribution Ubuntu --user root -- docker compose version --short').ok
 }
 return @{windows=$true;logicalProcessors=[Environment]::ProcessorCount;memoryGiB=$memory;freeDiskGiB=$disk;
  wslInstalled=$wslStatus.ok;ubuntuInstalled=$ubuntu;dockerInstalled=$docker;composeInstalled=$compose;
  setupAllowed=[bool]$AllowSetup;administrator=(Is-Administrator);originProbeAllowed=[bool]$OriginProbe}
}
# This script is local and fixed. No server response supplies shell input,
# package names, filesystem paths, hostnames or executable arguments.
$DockerSetup=@'
set -eu
. /etc/os-release
[ "$ID" = ubuntu ]
if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
  exit 0
fi
if ! command -v docker >/dev/null 2>&1; then
  for package in docker.io docker-compose docker-compose-v2 podman-docker containerd runc; do
    if dpkg-query -W -f='${Status}' "$package" 2>/dev/null | grep -q 'install ok installed'; then
      echo 'Existing container packages require local operator review.' >&2
      exit 20
    fi
  done
  apt-get update
  DEBIAN_FRONTEND=noninteractive apt-get install -y ca-certificates curl
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  printf 'deb [arch=%s signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu %s stable\n' \
    "$(dpkg --print-architecture)" "$VERSION_CODENAME" > /etc/apt/sources.list.d/docker.list
  apt-get update
  DEBIAN_FRONTEND=noninteractive apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi
if [ -d /run/systemd/system ]; then
  systemctl enable --now docker
else
  service docker start
fi
docker info >/dev/null
docker compose version >/dev/null
'@
function Run-SetupProcess([string]$FixedArguments,[string]$InputScript=''){
 $start=[Diagnostics.ProcessStartInfo]::new()
 $start.FileName=$Wsl;$start.Arguments=$FixedArguments
 $start.UseShellExecute=$false;$start.CreateNoWindow=$true
 $start.RedirectStandardOutput=$true;$start.RedirectStandardError=$true;$start.RedirectStandardInput=$true
 $process=[Diagnostics.Process]::new();$process.StartInfo=$start
 try{
  [void]$process.Start()
  # Consume both pipes so native installation cannot deadlock on output.
  $output=$process.StandardOutput.ReadToEndAsync();$errors=$process.StandardError.ReadToEndAsync()
  if($InputScript){$process.StandardInput.Write($InputScript.Replace("`r`n","`n"))}
  $process.StandardInput.Close()
  $deadline=[DateTime]::UtcNow.AddMinutes(20);$nextBeat=[DateTime]::UtcNow
  while(-not $process.WaitForExit(1000)){
   if([DateTime]::UtcNow -gt $deadline){$process.Kill();return -2}
   if([DateTime]::UtcNow -ge $nextBeat -and -not $script:ConnectionLost){
    try{[void](Send-Weave @{action='heartbeat'})}catch{$script:ConnectionLost=$true}
    $nextBeat=[DateTime]::UtcNow.AddSeconds(20)
   }
  }
  # Native command output stays local and is never sent to the website.
  [void]$output.GetAwaiter().GetResult();[void]$errors.GetAwaiter().GetResult()
  return $process.ExitCode
 }finally{$process.Dispose()}
}
# Fixed read-only checks: no job-supplied paths, commands, headers or URLs.
function Read-OriginHealthBody($Json,[int]$Code){
 $unknown=@{status='unverified';release=$null;checks=$null}
 try{
  if($Json.releaseSha -isnot [string] -or $Json.releaseSha -notmatch '^[a-fA-F0-9]{40}$'){return $unknown}
  $checks=@{}
  foreach($key in @('database','accounts','media','fileFolders')){
   $property=$Json.checks.PSObject.Properties[$key]
   if($null -eq $property -or $property.Value -isnot [bool]){return $unknown}
   $checks[$key]=$property.Value
  }
  $ready=$checks.database -and $checks.accounts -and $checks.media -and $checks.fileFolders
  $status=if($ready){'ready'}else{'blocked'}
  if($Json.status -cne $status -or ($ready -and $Code -ne 200) -or (-not $ready -and $Code -ne 503)){return $unknown}
  return @{status=$status;release=$Json.releaseSha.ToLowerInvariant();checks=$checks}
 }catch{return $unknown}
}
function Read-WeaveOrigin([bool]$Canonical){
 $unknown=@{status='unverified';release=$null;checks=$null}
 $handler=$null;$client=$null;$response=$null;$stream=$null;$deadline=$null;$bytes=$null
 try{
  Add-Type -AssemblyName System.Net.Http
  $handler=[Net.Http.HttpClientHandler]::new();$handler.AllowAutoRedirect=$false;$handler.UseProxy=$false
  $client=[Net.Http.HttpClient]::new($handler);$client.Timeout=[TimeSpan]::FromSeconds(10)
  $deadline=[Threading.CancellationTokenSource]::new([TimeSpan]::FromSeconds(10))
  $uri=if($Canonical){'https://weavingsystem.online/api/health/ready'}else{'http://127.0.0.1:31920/api/health/ready'}
  $response=$client.GetAsync($uri,[Net.Http.HttpCompletionOption]::ResponseHeadersRead,$deadline.Token).GetAwaiter().GetResult()
  $code=[int]$response.StatusCode
  $media=$response.Content.Headers.ContentType
  $possible1033=$Canonical -and $code-eq530 -and $response.Headers.Contains('CF-Ray') -and $null-ne$media -and $media.MediaType-eq'text/html'
  if(!$possible1033 -and ($code -notin @(200,503) -or $null -eq $media -or $media.MediaType -cne 'application/json')){return $unknown}
  $limit=if($possible1033){32768}else{8192}
  if($response.Content.Headers.ContentLength -gt $limit){return $unknown}
  $stream=$response.Content.ReadAsStreamAsync().GetAwaiter().GetResult()
  $bytes=[IO.MemoryStream]::new();$buffer=[byte[]]::new(1024)
  do{
   $n=$stream.ReadAsync($buffer,0,$buffer.Length,$deadline.Token).GetAwaiter().GetResult()
   if($bytes.Length+$n -gt $limit){return $unknown}
   $bytes.Write($buffer,0,$n)
  }while($n -gt 0)
  $body=[Text.Encoding]::UTF8.GetString($bytes.ToArray())
  if($possible1033){
   $plain=($body -replace '<[^>]*>',' ') -replace '\s+',' '
   if($plain-match'\berror(?: code)?\s+1033\b' -and $plain-match'\bcloudflare tunnel error\b'){return @{status='tunnel_1033';release=$null;checks=$null}}
   return $unknown
  }
  return Read-OriginHealthBody ($body|ConvertFrom-Json) $code
 }catch{
  if($null -eq $response){return @{status='unreachable';release=$null;checks=$null}}
  return $unknown
 }finally{
  foreach($item in @($stream,$response,$client,$handler,$deadline,$bytes)){if($null -ne $item){$item.Dispose()}}
 }
}

function Run-Operation([string]$Operation){
 if($Operation -ceq 'inspect'){return @{status='succeeded';code='checked'}}
 if($Operation -ceq 'inspect_origin'){
  if(-not $OriginProbe){return @{status='failed';code='origin_probe_disabled'}}
  return @{status='succeeded';code='origin_checked';originEvidence=@{loopback=(Read-WeaveOrigin $false);canonical=(Read-WeaveOrigin $true)}}
 }
 if(-not $AllowSetup){return @{status='failed';code='local_setup_required'}}
 if($Operation -ceq 'install_linux'){
  if(-not(Is-Administrator)){return @{status='failed';code='local_admin_required'}}
  $exitCode=Run-SetupProcess '--install --distribution Ubuntu --no-launch'
  if($exitCode -eq 3010){return @{status='succeeded';code='restart_required'}}
  if($exitCode -eq 0){return @{status='succeeded';code='linux_installed'}}
 }elseif($Operation -ceq 'install_docker'){
  $exitCode=Run-SetupProcess '--distribution Ubuntu --user root -- bash -s' $DockerSetup
  if($exitCode -eq 0){return @{status='succeeded';code='docker_installed'}}
 }else{throw 'Unsupported local operation.'}
 if($exitCode -eq -2){return @{status='failed';code='operation_timeout'}}
 return @{status='failed';code='operation_failed'}
}

if($Pair){
 Write-Output 'Connect this Windows account to the Weave Administrations laptop workshop for 30 days.'
 Write-Output 'Scope: report capacity and runtime status; run checks. -AllowSetup additionally permits fixed Ubuntu and Docker installation.'
 Write-Output 'No remote command prompt, Windows firewall exception, production data copy, DNS change or automatic startup task is created.'
 if((Read-Host 'Type CONNECT to approve this local connection') -cne 'CONNECT'){throw 'Connection cancelled locally.'}
 # Verify private storage before consuming the one-use server grant.
 Protect-LocalDirectory
 $code=Read-Host 'Paste the one-time code from Weave' -AsSecureString
 $plainCode=[Net.NetworkCredential]::new('pairing',$code).Password.Trim()
 try{$paired=Send-Weave @{action='pair';code=$plainCode}}finally{$plainCode='';$code=$null}
 $secureToken=ConvertTo-SecureString $paired.token -AsPlainText -Force
 [PSCredential]::new($paired.deviceId,$secureToken)|Export-Clixml -LiteralPath $CredentialFile
 $paired=$null;$secureToken=$null
 Write-Output 'Laptop paired. Its device credential is protected by this Windows account.'
}
if($Resident){
 if(Is-Administrator){throw 'Resident mode runs only under the paired normal Windows account.'}
 if(-not(Test-Path -LiteralPath $CredentialFile)){throw 'Resident connection must be paired locally first.'}
 Protect-LocalDirectory
}
if(-not(Test-Path -LiteralPath $CredentialFile)){throw 'Run once with -Pair and a fresh connection code from Weave.'}
$connection=Import-Clixml -LiteralPath $CredentialFile
if($connection -isnot [PSCredential]){throw 'Invalid local connection file.'}
$script:Token=$connection.GetNetworkCredential().Password
$connection=$null
if($SourceRehearsal){
 if($Training -or $AllowSetup -or $OriginProbe -or (Is-Administrator)){throw 'Source rehearsal must run alone as a normal Windows account, without elevated setup, training or origin modes.'}
 # Fixed local installation. Owner reviews these two adjacent JS files and
 # local config before opt-in. The server never supplies paths or commands.
 $rehearsalRoot=Join-Path $Root 'Rehearsal'
 $adapter=Join-Path $rehearsalRoot 'eight-source-worker.cjs'
 $runner=Join-Path $rehearsalRoot 'eight-source-rehearsal.cjs'
 $config=Join-Path $rehearsalRoot 'config.json'
 if(-not(Test-Path -LiteralPath $adapter) -or -not(Test-Path -LiteralPath $runner) -or -not(Test-Path -LiteralPath $config)){throw 'Install reviewed source worker, runner and local configuration first.'}
 foreach($item in @($rehearsalRoot,$adapter,$runner,$config)){
  if((Get-Item -LiteralPath $item -Force).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Source worker installation must use regular owner-local files, not links.'}
 }
 $node=(Get-Command node.exe -CommandType Application -ErrorAction Stop).Source
 $start=[Diagnostics.ProcessStartInfo]::new()
 $start.FileName=$node
 $start.Arguments='"'+$adapter+'" "'+$config+'"'
 $start.UseShellExecute=$false;$start.CreateNoWindow=$true;$start.RedirectStandardInput=$true
 $start.WorkingDirectory=$rehearsalRoot
 $start.EnvironmentVariables.Clear()
 $start.EnvironmentVariables['SystemRoot']=$env:SystemRoot
 $start.EnvironmentVariables['PATH']=(Split-Path -Parent $node)
 $process=[Diagnostics.Process]::new();$process.StartInfo=$start;$started=$false
 try{
  $started=$process.Start();if(-not $started){throw 'Source worker did not start.'}
  $process.StandardInput.WriteLine($script:Token);$process.StandardInput.Close();$script:Token=''
  $process.WaitForExit()
  if($process.ExitCode -ne 0){throw 'Source rehearsal worker stopped; inspect local state and workshop.'}
 }finally{if($started -and -not $process.HasExited){$process.Kill()};$process.Dispose();$script:Token=''}
 return
}
if($Training){
 # Installation is local and separate. The web queue cannot choose this path,
 # Python arguments, dependencies or code. Credential never enters argv/env.
 $trainingRoot=Join-Path $Root 'Training'
 $python=Join-Path $trainingRoot 'venv\Scripts\python.exe'
 $adapter=Join-Path $trainingRoot 'engine\laptop_training.py'
 if(-not(Test-Path -LiteralPath $python) -or -not(Test-Path -LiteralPath $adapter)){throw 'Install the reviewed native training engine locally first.'}
 $start=[Diagnostics.ProcessStartInfo]::new()
 $start.FileName=$python
 $start.Arguments='"'+$adapter+'" --root "'+(Join-Path $trainingRoot 'data')+'"'
 $start.UseShellExecute=$false;$start.CreateNoWindow=$true;$start.RedirectStandardInput=$true
 $process=[Diagnostics.Process]::new();$process.StartInfo=$start
 try{
  [void]$process.Start()
  $process.StandardInput.WriteLine($script:Token);$process.StandardInput.Close();$script:Token=''
  $process.WaitForExit()
  if($process.ExitCode -ne 0){throw 'Private training worker stopped. Inspect its local status.'}
 }finally{if(-not $process.HasExited){$process.Kill()};$process.Dispose();$script:Token=''}
 return
}
if($Resident){
 $sid=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value
 $mutex=[Threading.Mutex]::new($false,('Local\WeaveEightResident-'+$sid))
 $owned=$false
 try{
  try{$owned=$mutex.WaitOne(0)}catch [Threading.AbandonedMutexException]{$owned=$true}
  if(!$owned){throw 'A resident worker is already running in this Windows session.'}
  $state=@{pending=$null;failures=0}
  Write-Output 'Eight resident worker: authorized checks only; automatically reconnects after temporary network failure.'
  do{
   $step=Invoke-ResidentStep $state
   if($step.event -in @('authorization_refused','protocol_refused','receipt_refused')){
    Write-Warning ('Eight resident: '+$step.event+'. Review the Computer Workshop; no operation is repeated.')
   }
   if(-not $step.stop -and $step.delay -gt 0){Start-Sleep -Seconds $step.delay}
  }while(-not $step.stop)
 }finally{
  if($owned){$mutex.ReleaseMutex()};$mutex.Dispose();$script:Token=''
 }
 return
}

Write-Output 'Weave laptop worker is running. Keep this window open. Ctrl+C stops it.'
if($AllowSetup){Write-Output 'Linux and Docker setup permitted for this run.'}
if($OriginProbe){Write-Output 'Read-only origin inspection permitted; no release or host change authorized.'}
try{
 do{
  try{
   $response=Send-Weave @{action='poll';snapshot=(Laptop-Snapshot)}
   if($response.job){
    $job=$response.job
    try{$outcome=Run-Operation $job.operation}catch{$outcome=@{status='failed';code='operation_failed'}}
    $receipt=@{action='result';jobId=$job.id;lease=$job.lease;status=$outcome.status;code=$outcome.code;snapshot=(Laptop-Snapshot)}
    if($outcome.ContainsKey('originEvidence')){$receipt.originEvidence=$outcome.originEvidence}
    $sent=$false
    for($attempt=0;$attempt -lt 3 -and -not $sent;$attempt++){
     try{[void](Send-Weave $receipt);$sent=$true}catch{Start-Sleep -Seconds 2}
    }
    if(-not $sent){throw 'Result not acknowledged. Review operation history before retrying setup.'}
    Write-Output ('Weave operation: '+$job.operation+' / '+$outcome.code)
   }
  }catch{
   Write-Warning 'Laptop exchange unavailable. Check the connection in Weave; no operation will be retried automatically.'
   break
  }
  if(-not $Once -and -not $script:ConnectionLost){Start-Sleep -Seconds 15}
 }while(-not $Once -and -not $script:ConnectionLost)
}finally{$script:Token=''}

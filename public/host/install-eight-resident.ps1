#requires -Version 5.1
<#
WEAVE owner-local resident installation. Review this file and the worker digest.
No server-supplied command, elevated service, password, firewall opening or
execution-policy override. The local owner may stop or unregister the named task.
#>
[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$WorkerPath,
 [Parameter(Mandatory=$true)][ValidatePattern('^[a-fA-F0-9]{64}$')][string]$ExpectedWorkerSha256)
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
if($env:OS -ne 'Windows_NT'){throw 'This installer is for Windows only.'}
$identity=[Security.Principal.WindowsIdentity]::GetCurrent()
$principal=[Security.Principal.WindowsPrincipal]::new($identity)
if($principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)){throw 'Use the paired normal Windows account, without elevation.'}
$root=Join-Path $env:LOCALAPPDATA 'Weave\LaptopWorker'
$credential=Join-Path $root 'connection.xml'
$dir=Join-Path $root 'Resident'
$worker=Join-Path $dir 'weave-laptop-worker.ps1'
$taskName='Weave - Eight Resident Connection'
$src=(Resolve-Path -LiteralPath $WorkerPath).Path
if(!(Test-Path -LiteralPath $src -PathType Leaf) -or (Get-Item -LiteralPath $src -Force).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Use a regular reviewed worker file.'}
if((Get-FileHash -LiteralPath $src -Algorithm SHA256).Hash -ine $ExpectedWorkerSha256){throw 'Worker digest mismatch.'}
foreach($path in @((Split-Path -Parent $root),$root,$credential)){
 if(!(Test-Path -LiteralPath $path) -or (Get-Item -LiteralPath $path -Force).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Pair this local account first; connection paths must not be links.'}
}
if(!(Test-Path -LiteralPath $credential -PathType Leaf)){throw 'Existing paired credential not found.'}
$allowed=@($identity.User.Value,'S-1-5-18')
$acl=Get-Acl -LiteralPath $root
if(!$acl.AreAccessRulesProtected -or @($acl.Access|Where-Object {$_.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value -notin $allowed}).Count){throw 'The paired connection directory is not account-only.'}
if((Get-Acl -LiteralPath $credential).Access|Where-Object {$_.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value -notin $allowed}){throw 'The paired credential has unexpected access.'}
if(Test-Path -LiteralPath $dir){throw 'Resident installation already exists. Inspect it locally; do not overwrite.'}
if(Get-ScheduledTask -TaskName $taskName -TaskPath '\' -ErrorAction SilentlyContinue){throw 'Resident task already exists. Inspect it locally; do not replace.'}
Write-Output 'Stop other laptop workers first. This installs a limited task to reconnect Eight and report fixed read-only checks while this Windows account is signed in. It cannot deploy, install software, or restart Windows.'
if((Read-Host 'Type INSTALL EIGHT RESIDENT to authorize local startup') -cne 'INSTALL EIGHT RESIDENT'){throw 'Local installation cancelled.'}
New-Item -ItemType Directory -Path $dir|Out-Null
Copy-Item -LiteralPath $src -Destination $worker
if((Get-FileHash -LiteralPath $worker -Algorithm SHA256).Hash -ine $ExpectedWorkerSha256){throw 'Copied worker digest mismatch; no task created.'}
# Pin the reviewed worker on each startup; no arbitrary remote executable or argument.
$launcher=Join-Path $dir 'start-resident.ps1'
$launcherText=@'
$ErrorActionPreference='Stop'
$worker=Join-Path $PSScriptRoot 'weave-laptop-worker.ps1'
if((Get-Item -LiteralPath $worker -Force).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Resident worker must be a regular file.'}
if((Get-FileHash -LiteralPath $worker -Algorithm SHA256).Hash -ine 'WORKER_DIGEST'){throw 'Resident worker digest changed; review locally.'}
& $worker -OriginProbe -Resident
'@
$launcherText=$launcherText.Replace('WORKER_DIGEST',$ExpectedWorkerSha256.ToUpperInvariant())
[IO.File]::WriteAllText($launcher,$launcherText,[Text.UTF8Encoding]::new($false))
$ps=Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe'
$action=New-ScheduledTaskAction -Execute $ps -Argument ('-NoProfile -NonInteractive -WindowStyle Hidden -File "'+$launcher+'"') -WorkingDirectory $dir
$trigger=New-ScheduledTaskTrigger -AtLogOn -User $identity.Name
$runAs=New-ScheduledTaskPrincipal -UserId $identity.Name -LogonType Interactive -RunLevel Limited
$settings=New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero)
Register-ScheduledTask -TaskName $taskName -TaskPath '\' -Action $action -Trigger $trigger -Principal $runAs -Settings $settings -Description 'Owner-approved read-only Eight connection. No remote shell or deployment.'|Out-Null
Start-ScheduledTask -TaskName $taskName -TaskPath '\'
Write-Output 'Resident task registered and start requested. Verify the fresh worker heartbeat in Computer Workshop, not merely the task registration.'

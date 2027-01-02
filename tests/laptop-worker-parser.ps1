$ErrorActionPreference='Stop'
$source=Join-Path $PSScriptRoot '../public/host/weave-laptop-worker.ps1'
$tokens=$null;$parseErrors=$null
$ast=[System.Management.Automation.Language.Parser]::ParseFile($source,[ref]$tokens,[ref]$parseErrors)
if($parseErrors.Count){throw ($parseErrors.Message -join '; ')}
$commands=$ast.FindAll({param($node) $node -is [System.Management.Automation.Language.CommandAst]},$true)
foreach($command in $commands){
 if($command.GetCommandName() -in @('Invoke-Expression','Invoke-Command','Set-ExecutionPolicy','Restart-Computer','iex')){throw 'Forbidden worker command'}
 if($command.GetCommandName() -eq 'Run-SetupProcess' -and
    $command.CommandElements[1] -isnot [System.Management.Automation.Language.StringConstantExpressionAst]){throw 'Setup executable arguments must be fixed local strings'}
}
$dispatch=$ast.Find({param($node) $node -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq 'Run-Operation'},$true)
. ([scriptblock]::Create($dispatch.Extent.Text))
function Is-Administrator {return $script:TestAdministrator}
function Run-SetupProcess([string]$FixedArguments,[string]$InputScript=''){$script:TestArguments=$FixedArguments;return $script:TestExit}
$script:TestAdministrator=$false;$script:TestExit=0;$script:TestArguments=''
$DockerSetup='fixed test script';$AllowSetup=$false;$OriginProbe=$false
function Read-WeaveOrigin([bool]$Canonical){return @{status='unverified';release=$null;checks=$null}}
if((Run-Operation 'inspect_origin').code -ne 'origin_probe_disabled'){throw 'Origin opt-in bypassed'}
$OriginProbe=$true
$origin=Run-Operation 'inspect_origin'
if($origin.code -ne 'origin_checked' -or $origin.originEvidence.loopback.status -ne 'unverified'){throw 'Origin unknown observation lost'}
if((Run-Operation 'inspect').code -ne 'checked'){throw 'Inspection dispatch failed'}
if((Run-Operation 'install_linux').code -ne 'local_setup_required'){throw 'Setup opt-in was bypassed'}
$AllowSetup=$true
if((Run-Operation 'install_linux').code -ne 'local_admin_required'){throw 'Administrator check was bypassed'}
$script:TestAdministrator=$true
if((Run-Operation 'install_linux').code -ne 'linux_installed' -or $script:TestArguments -ne '--install --distribution Ubuntu --no-launch'){throw 'Linux dispatch changed'}
if((Run-Operation 'install_docker').code -ne 'docker_installed' -or $script:TestArguments -ne '--distribution Ubuntu --user root -- bash -s'){throw 'Docker dispatch changed'}
$script:TestExit=3010
if((Run-Operation 'install_linux').code -ne 'restart_required'){throw 'Restart status lost'}
$script:TestExit=-2
if((Run-Operation 'install_docker').code -ne 'operation_timeout'){throw 'Timeout status lost'}
$refused=$false
try{Run-Operation 'run_anything'|Out-Null}catch{$refused=$true}
if(-not $refused){throw 'Unknown operation accepted'}
Write-Output 'Laptop PowerShell: parser, fixed dispatch, local opt-in, administrator gate, restart and timeout checks passed'

# Exercise the actual resident state machine with synthetic exchange failures.
$residentStep=$ast.Find({param($node) $node -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq 'Invoke-ResidentStep'},$true)
if(!$residentStep){throw 'Resident connection step missing'}
. ([scriptblock]::Create($residentStep.Extent.Text))
$script:Mode='offline';$script:HttpStatus=0;$script:Sent=@();$script:RunCount=0
$script:TestJob=[pscustomobject]@{id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';lease=('a'*64);operation='inspect_origin'}
function Resident-Snapshot {return @{windows=$true;residentWorker=$true;setupAllowed=$false;administrator=$false;originProbeAllowed=$true}}
function Resident-HttpStatus($Record){return $script:HttpStatus}
function Run-Operation([string]$Operation){
 $script:RunCount++
 if($Operation -notin @('inspect','inspect_origin')){throw 'Resident dispatched setup'}
 return @{status='succeeded';code='origin_checked';originEvidence=@{loopback=@{status='unverified';release=$null;checks=$null};canonical=@{status='unverified';release=$null;checks=$null}}}
}
function Send-Weave([hashtable]$Body){
 $script:Sent+=@(($Body|ConvertTo-Json -Depth 8 -Compress))
 if($script:Mode -eq 'offline'){throw 'Synthetic connection failure'}
 if($script:Mode -eq 'reject'){throw 'Synthetic server refusal'}
 if($script:Mode -eq 'job'){return [pscustomobject]@{success=$true;job=$script:TestJob}}
 if($Body.action -eq 'result'){return [pscustomobject]@{success=$true;accepted=$true}}
 return [pscustomobject]@{success=$true;job=$null}
}
$state=@{pending=$null;failures=0}
foreach($delay in @(5,10,20,40,60,60)){
 $step=Invoke-ResidentStep $state
 if($step.stop -or $step.delay -ne $delay -or $step.event-ne'connection_waiting'){throw 'Resident retry delay/cap differs'}
}
$script:Mode='idle';$step=Invoke-ResidentStep $state
if($step.event-ne'heartbeat' -or $state.failures-ne0){throw 'Resident failed to reconnect or reset backoff'}
$script:Mode='job';$step=Invoke-ResidentStep $state
if($step.event-ne'receipt_pending' -or $script:RunCount-ne1 -or $null-eq$state.pending){throw 'Read-only operation not dispatched exactly once'}
$script:Mode='offline'
$step=Invoke-ResidentStep $state;$first=$script:Sent[-1]
$step=Invoke-ResidentStep $state
if($script:Sent[-1]-cne$first -or $script:RunCount-ne1 -or $null-eq$state.pending){throw 'Lost receipt retried an operation or changed receipt'}
$script:Mode='idle';$step=Invoke-ResidentStep $state
if($step.event-ne'receipt_accepted' -or $null-ne$state.pending -or $script:RunCount-ne1){throw 'Receipt did not recover'}
$script:Mode='job';$script:TestJob.operation='install_linux';$step=Invoke-ResidentStep $state
if($state.pending.code-ne'local_setup_required' -or $script:RunCount-ne1){throw 'Resident accepted setup'}
$script:Mode='reject';$script:HttpStatus=409;$step=Invoke-ResidentStep $state
if($step.event-ne'receipt_refused' -or $null-ne$state.pending -or $step.stop -or $script:RunCount-ne1){throw 'Expired receipt was retried or counted as success'}
$script:HttpStatus=401;$step=Invoke-ResidentStep $state
if(!$step.stop -or $step.event-ne'authorization_refused'){throw 'Revoked pairing keeps retrying'}
$script:HttpStatus=403;$step=Invoke-ResidentStep $state
if(!$step.stop){throw 'Forbidden pairing keeps retrying'}
$script:HttpStatus=400;$step=Invoke-ResidentStep $state
if(!$step.stop){throw 'Permanent protocol error keeps retrying'}
$script:HttpStatus=429;$step=Invoke-ResidentStep $state
if($step.stop -or $step.event-ne'connection_waiting'){throw 'Temporary throttling cannot recover'}
# Parse the local startup installer without registering any task.
$installer=Join-Path $PSScriptRoot '../public/host/install-eight-resident.ps1'
$installerTokens=$null;$installerErrors=$null
$installerAst=[System.Management.Automation.Language.Parser]::ParseFile($installer,[ref]$installerTokens,[ref]$installerErrors)
if($installerErrors.Count){throw ($installerErrors.Message -join '; ')}
$installerSource=Get-Content -LiteralPath $installer -Raw
foreach($required in @('INSTALL EIGHT RESIDENT','-RunLevel Limited','-LogonType Interactive','-AtLogOn','-OriginProbe -Resident','Worker digest mismatch','Get-ScheduledTask','-MultipleInstances IgnoreNew','Resident worker digest changed','Resident interpreter digest changed','ExpectedPowerShellSha256','Get-AuthenticodeSignature','-Execute $runtime.path')){
 if(!$installerSource.Contains($required)){throw ('Resident installer guard missing: '+$required)}
}
foreach($command in $installerAst.FindAll({param($node) $node -is [System.Management.Automation.Language.CommandAst]},$true)){
 if($command.GetCommandName() -in @('Invoke-Expression','Invoke-Command','Set-ExecutionPolicy','Restart-Computer','iex','New-NetFirewallRule')){throw 'Forbidden resident installer command'}
}
# Execute only the pure interpreter validation function with local synthetic
# mocks. No task registration, executable, policy change or Windows operation.
$resolveInterpreter=$installerAst.Find({param($node) $node -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq 'Resolve-ResidentInterpreter'},$true)
if(!$resolveInterpreter){throw 'Resident interpreter resolver missing'}
& {
 . ([scriptblock]::Create($resolveInterpreter.Extent.Text))
 function Test-Path {param($LiteralPath,$PathType) return $script:RuntimePresent}
 function Get-Item {param($LiteralPath,[switch]$Force) return @{Attributes=$script:RuntimeAttributes}}
 function Get-FileHash {param($LiteralPath,$Algorithm) return @{Hash=$script:RuntimeHash}}
 function Get-AuthenticodeSignature {param($LiteralPath) return @{Status=$script:RuntimeSignature;SignerCertificate=@{Subject=$script:RuntimePublisher}}}
 function Get-ExecutionPolicy {param($Scope) if($Scope -eq 'Process'){return $script:ProcessPolicy};return $script:EffectivePolicy}
 $script:RuntimePresent=$true
 $script:RuntimeAttributes=[IO.FileAttributes]::Normal
 $script:RuntimeHash='a'*64
 $script:RuntimeSignature='Valid'
 $script:RuntimePublisher='CN=Microsoft Corporation, O=Microsoft Corporation, C=US'
 $script:ProcessPolicy='Undefined'
 $script:EffectivePolicy='RemoteSigned'
 $runtimeHome=Join-Path $PSScriptRoot 'synthetic-ps7'
 $ps7=Join-Path $runtimeHome 'pwsh.exe'
 $winps=Join-Path $runtimeHome 'powershell.exe'
 $good=Resolve-ResidentInterpreter $runtimeHome Core 7 $ps7 ('a'*64)
 if($good.path-ne$ps7 -or $good.digest-ne('A'*64)){throw 'Reviewed PS7 interpreter was not selected and pinned'}
 if((Resolve-ResidentInterpreter $runtimeHome Desktop 5 $winps '').path-ne$winps){throw 'Reviewed Windows PowerShell interpreter path changed'}
 function Assert-Refused([scriptblock]$Action){$refused=$false;try{& $Action|Out-Null}catch{$refused=$true};if(!$refused){throw 'Unsafe runtime accepted'}}
 Assert-Refused {Resolve-ResidentInterpreter $runtimeHome Core 7 $ps7 ''}
 Assert-Refused {Resolve-ResidentInterpreter $runtimeHome Core 7 $winps ('a'*64)}
 Assert-Refused {Resolve-ResidentInterpreter $runtimeHome Core 7 $ps7 ('b'*64)}
 Assert-Refused {Resolve-ResidentInterpreter $runtimeHome Core 6 $ps7 ('a'*64)}
 $script:RuntimePublisher='CN=Not Microsoft Corporation, O=Other Company'
 Assert-Refused {Resolve-ResidentInterpreter $runtimeHome Core 7 $ps7 ('a'*64)}
 $script:RuntimePublisher='CN=Microsoft Corporation, O=Microsoft Corporation, C=US'
 $script:RuntimeSignature='NotSigned'
 Assert-Refused {Resolve-ResidentInterpreter $runtimeHome Core 7 $ps7 ('a'*64)}
 $script:RuntimeSignature='Valid';$script:RuntimeAttributes=[IO.FileAttributes]::ReparsePoint
 Assert-Refused {Resolve-ResidentInterpreter $runtimeHome Core 7 $ps7 ('a'*64)}
 $script:RuntimeAttributes=[IO.FileAttributes]::Normal;$script:ProcessPolicy='RemoteSigned'
 Assert-Refused {Resolve-ResidentInterpreter $runtimeHome Core 7 $ps7 ('a'*64)}
 $script:ProcessPolicy='Undefined';$script:EffectivePolicy='Restricted'
 Assert-Refused {Resolve-ResidentInterpreter $runtimeHome Core 7 $ps7 ('a'*64)}
 $script:EffectivePolicy='AllSigned'
 Assert-Refused {Resolve-ResidentInterpreter $runtimeHome Desktop 5 $winps ''}
}
Write-Output 'Eight resident: reviewed interpreter pin and policy/refusal fixtures passed.'
Write-Output 'Eight resident: reconnect/backoff, exact receipt replay, setup refusal, expiry, revocation and local installer parser passed.'

# The actual resident snapshot helper is read-only and caches a table
# fingerprint locally. Extract just the AST function, stub Windows discovery.
$routeSummary=$ast.Find({param($node) $node -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq 'Resident-NetworkSummary'},$true)
if(!$routeSummary){throw 'Resident route summary missing'}
& {
 . ([scriptblock]::Create($routeSummary.Extent.Text))
 $script:ResidentNetworkCache=$null;$script:ResidentNetworkPreviousHash=$null;$script:ResidentNetworkChangedUntil=[DateTime]::MinValue
 $script:routes=@([pscustomobject]@{DestinationPrefix='0.0.0.0/0';InterfaceIndex=4;NextHop='192.0.2.1';RouteMetric=25})
 $script:reads=0
 function Get-NetRoute {param($ErrorAction);$script:reads++;return $script:routes}
 function Add-Type {param($AssemblyName);throw 'Power unknown in synthetic fixture'}
 $r=Resident-NetworkSummary
 if(!$r.networkRoutesChecked -or !$r.ipv4DefaultRoutePresent -or $r.ipv6DefaultRoutePresent -or $r.defaultRouteTableChanged){throw 'Initial route observation incorrect'}
 if(($r|ConvertTo-Json)-match'192\.0\.2\.1|fingerprint|routeHash'){throw 'Private route was exposed'}
 $r=Resident-NetworkSummary;if($script:reads-ne1){throw 'Route polling not bounded'}
 $script:routes=@([pscustomobject]@{DestinationPrefix='::/0';InterfaceIndex=8;NextHop='2001:db8::1';RouteMetric=10})
 $script:ResidentNetworkCache.until=[DateTime]::MinValue
 $r=Resident-NetworkSummary
 if($r.ipv4DefaultRoutePresent -or !$r.ipv6DefaultRoutePresent -or !$r.defaultRouteTableChanged){throw 'Route change was not recognized'}
 if(($r|ConvertTo-Json)-match'2001:db8|routeHash'){throw 'Private route was exposed'}
}
Write-Output 'Resident route telemetry: cached read-only table changes, no addresses or fingerprint, unknown power preserved.'

# Parse the actual bounded origin body helper; no HTTP request is made.
$healthBody=$ast.Find({param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq 'Read-OriginHealthBody'},$true)
if(!$healthBody){throw 'Origin body helper missing'}
& {
 Set-StrictMode -Version Latest
 . ([scriptblock]::Create($healthBody.Extent.Text))
 $full=[pscustomobject]@{status='ready';releaseSha=('a'*40);checks=[pscustomobject]@{database=$true;accounts=$true;media=$true;fileFolders=$true}}
 $r=Read-OriginHealthBody $full 200
 if($r.status-ne'ready' -or $r.checks.fileFolders-ne$true){throw 'Four-check origin readiness failed'}
 $full.status='blocked';$full.checks.fileFolders=$false;$r=Read-OriginHealthBody $full 503
 if($r.status-ne'blocked' -or $r.checks.fileFolders-ne$false){throw 'False File Folder check did not block origin'}
 $full.status='ready';$full.checks.PSObject.Properties.Remove('fileFolders')
 if((Read-OriginHealthBody $full 200).status-ne'unverified'){throw 'Old three-check origin cannot certify readiness'}
 $full.checks|Add-Member -NotePropertyName fileFolders -NotePropertyValue 'true'
 if((Read-OriginHealthBody $full 200).status-ne'unverified'){throw 'Non-boolean File Folder check was accepted'}
}
Write-Output 'Origin receipt: four strict booleans, false blocked, missing/wrong-type fourth unverified.'

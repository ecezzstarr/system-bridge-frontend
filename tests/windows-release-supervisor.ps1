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

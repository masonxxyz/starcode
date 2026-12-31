# Starcode for Windows: https://github.com/masonxxyz/starcode
#
#   irm https://raw.githubusercontent.com/masonxxyz/starcode/main/install.ps1 | iex
#
# This one file is both the installer and the command it leaves in
# %LOCALAPPDATA%\Starcode. It writes only to that folder. It never edits T3 Code,
# its data, the registry or your PATH. Keep it ASCII and working in PowerShell 5.1.
param(
  [string]$Command = '',
  [string]$Channel = '',
  [string]$Version = '',
  [switch]$Force
)

& {
  $ErrorActionPreference = 'Stop'
  $ProgressPreference = 'SilentlyContinue' # the progress bar makes downloads many times slower
  $repo = 'masonxxyz/starcode'
  # A pasted `irm | iex` runs in your own window, where `exit` would close it.
  $asFile = [bool]$PSCommandPath
  $root = if ($env:STARCODE_HOME) { $env:STARCODE_HOME } elseif ($env:LOCALAPPDATA) { Join-Path $env:LOCALAPPDATA 'Starcode' } else { '' }
  $feedUrl = if ($env:STARCODE_FEED_URL) { $env:STARCODE_FEED_URL } else { "https://raw.githubusercontent.com/$repo/channels/builds.txt" }
  $downloadBase = if ($env:STARCODE_DOWNLOAD_BASE) { $env:STARCODE_DOWNLOAD_BASE } else { "https://github.com/$repo/releases/download" }
  $work = $null
  $lock = $null

  function Get-BuildField($folder, $name) {
    $file = Join-Path $folder 'starcode.json'
    if (Test-Path -LiteralPath $file) { (Get-Content -LiteralPath $file -Raw | ConvertFrom-Json).$name }
  }

  function Get-T3Versions {
    if ($env:STARCODE_T3_VERSION) { return @($env:STARCODE_T3_VERSION) }
    $keys = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
      'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*'
    @(Get-ItemProperty $keys -ErrorAction SilentlyContinue |
      Where-Object { $_.PSObject.Properties['DisplayName'] -and $_.DisplayName -like 'T3 Code*' -and $_.PSObject.Properties['DisplayVersion'] } |
      ForEach-Object { $_.DisplayVersion })
  }

  # A key that sorts as text: numbers padded, and a release after its own nightlies.
  function Get-VersionKey($value) {
    if ($value -notmatch '^(\d+)\.(\d+)\.(\d+)(?:-nightly\.(\d+)\.(\d+))?(?:-starcode\.(\d+))?$') { return $null }
    $isRelease = if ($Matches[4]) { 0 } else { 1 }
    '{0:D6}{1:D6}{2:D6}{3}{4:D10}{5:D10}{6:D6}' -f [int]$Matches[1], [int]$Matches[2], [int]$Matches[3], $isRelease,
      [long]('0' + $Matches[4]), [long]('0' + $Matches[5]), [int]('0' + $Matches[6])
  }

  function Get-NewestOf($channelName, $versions) {
    $versions | Where-Object { (Get-VersionKey $_) -and (($_ -like '*-nightly.*') -eq ($channelName -eq 'nightly')) } |
      Sort-Object { Get-VersionKey $_ } | Select-Object -Last 1
  }

  # The newest build of the channel that is not newer than T3 Code itself. If every build is
  # newer, the oldest one is the closest fit.
  function Select-Build($lines, $channelName, $t3, $wanted) {
    $builds = foreach ($line in $lines) {
      $part = $line.Trim() -split "`t"
      if ($line.StartsWith('#') -or $part.Count -lt 5) { continue }
      # These end up in a URL and in file names, so accept only the exact shapes we publish.
      if (-not (Get-VersionKey $part[1]) -or $part[1] -notmatch '-starcode\.\d+$' -or $part[4] -notmatch '^[0-9a-f]{64}$') {
        throw 'the list of builds is damaged'
      }
      [pscustomobject]@{ Channel = $part[0]; Version = $part[1]; T3 = $part[2]; Sha256 = $part[4]; Key = Get-VersionKey $part[1]; Ahead = $false }
    }
    if ($wanted) { return $builds | Where-Object { $_.Version -eq $wanted } | Select-Object -First 1 }
    $ours = @($builds | Where-Object { $_.Channel -eq $channelName } | Sort-Object Key)
    if ($ours.Count -eq 0) { return }
    if (-not $t3) { return $ours[-1] }
    $limit = Get-VersionKey "$t3-starcode.999999"
    $fits = @($ours | Where-Object { [string]::CompareOrdinal($_.Key, $limit) -le 0 })
    if ($fits.Count) { return $fits[-1] }
    $ours[0].Ahead = $true
    $ours[0]
  }

  function Remove-Folder($path) {
    if (Test-Path -LiteralPath $path) { Remove-Item -LiteralPath $path -Recurse -Force }
  }

  # Puts $new in place of the current build. T3 Code reloads its window once the new
  # index.html is there.
  function Set-Build($new) {
    $app = Join-Path $root 'app'
    $old = Join-Path $root '.old'
    $previous = Join-Path $root 'previous'
    (Get-Item -LiteralPath (Join-Path $new 'index.html')).LastWriteTime = Get-Date
    if ((Test-Path -LiteralPath $old) -and (Test-Path -LiteralPath $app)) {
      # The reload closed the terminal of the last update before it was done here.
      Remove-Folder $previous
      [IO.Directory]::Move($old, $previous)
    }
    Remove-Folder $old
    if (Test-Path -LiteralPath $app) {
      $moved = $false
      foreach ($try in 1..5) {
        try { [IO.Directory]::Move($app, $old); $moved = $true; break } catch { Start-Sleep -Milliseconds 300 }
      }
      if (-not $moved) {
        # Windows will not rename a folder while a program has a file in it open. Copy over it
        # instead, with index.html last so the page never points at files that are not there yet.
        Copy-Item -LiteralPath $app -Destination $old -Recurse
        Get-ChildItem -LiteralPath $new -Force | Where-Object { $_.Name -ne 'index.html' } |
          Copy-Item -Destination $app -Recurse -Force
        Copy-Item -LiteralPath (Join-Path $new 'index.html') -Destination $app -Force
        Remove-Folder $previous
        [IO.Directory]::Move($old, $previous)
        return
      }
    }
    try { [IO.Directory]::Move($new, $app) } catch {
      if (Test-Path -LiteralPath $old) { [IO.Directory]::Move($old, $app) }
      throw "could not put the new build in $root"
    }
    if (Test-Path -LiteralPath $old) {
      Remove-Folder $previous
      [IO.Directory]::Move($old, $previous)
    }
  }

  function Get-AppPath {
    $app = Join-Path $root 'app'
    if (-not (Test-Path -LiteralPath $app)) { throw 'Starcode is not installed' }
    (Get-Item -LiteralPath $app).FullName
  }

  function Write-NextSteps {
    $path = Get-AppPath
    $copied = ''
    if ($env:OS -eq 'Windows_NT') { try { Set-Clipboard -Value $path; $copied = ' (it is on your clipboard)' } catch { $copied = '' } }
    Write-Host @"

One last step, only this once. In the T3 Code desktop app:
  1. Press Alt to see the menu, open View and choose Use Custom Frontend...
  2. Paste this folder${copied}:

     $path

  3. Choose Trust and Use.

Starcode then tells you in the app when there is an update.
To go back at any time: View > Restore Bundled Frontend.
To update, roll back or remove it from PowerShell: & "$(Join-Path $root 'starcode.cmd')" help
"@
  }

  function Install-Build($firstInstall) {
    $channelFile = Join-Path $root 'channel'
    $versions = @(Get-T3Versions)
    $name = $Channel
    if (-not $name -and (Test-Path -LiteralPath $channelFile)) { $name = (Get-Content -LiteralPath $channelFile -Raw).Trim() }
    if (-not $name) {
      # Follow the app that is installed. With both, or none we can see, stable is the safe pick.
      $name = if ((Get-NewestOf 'nightly' $versions) -and -not (Get-NewestOf 'stable' $versions)) { 'nightly' } else { 'stable' }
      if ($name -eq 'stable' -and (Get-NewestOf 'nightly' $versions)) {
        Write-Host 'You have both T3 Code and T3 Code Nightly. They share one Starcode, which now follows T3 Code.'
        Write-Host "To follow T3 Code Nightly instead: & `"$(Join-Path $root 'starcode.cmd')`" update -Channel nightly"
      }
      if (-not $versions.Count) {
        Write-Host 'Could not see which T3 Code you have, so this takes the stable channel.'
        Write-Host "For T3 Code Nightly, run this afterwards: & `"$(Join-Path $root 'starcode.cmd')`" update -Channel nightly"
      }
    }
    if ($name -cnotin 'stable', 'nightly') { throw 'the channel must be stable or nightly' }
    $t3 = Get-NewestOf $name $versions
    $wanted = $Version -replace '^v', ''
    if ($versions.Count -and -not $t3 -and -not $Channel -and -not $wanted) {
      $other = if ($name -eq 'stable') { 'nightly' } else { 'stable' }
      Write-Host "Your T3 Code is $(Get-NewestOf $other $versions), but Starcode follows the $name channel."
      Write-Host "To follow your app: & `"$(Join-Path $root 'starcode.cmd')`" update -Channel $other"
    }

    $list = Join-Path $script:work 'builds.txt'
    try { Invoke-WebRequest -UseBasicParsing -Uri $feedUrl -OutFile $list }
    catch { throw 'could not reach the list of builds. Check your connection and try again' }
    $build = Select-Build (Get-Content -LiteralPath $list) $name $t3 $wanted
    if (-not $build) { throw "Starcode $(if ($wanted) { $wanted } else { "for the $name channel" }) is not published. See https://github.com/masonxxyz/starcode/releases" }
    if ($build.Ahead) {
      Write-Host "Your T3 Code app is $t3. The oldest $name Starcode build is made for $($build.T3), so update T3 Code too."
    }

    $current = Get-BuildField (Join-Path $root 'app') 'version'
    if ($current -eq $build.Version -and -not $Force) {
      Set-Content -LiteralPath $channelFile -Value $build.Channel
      Write-Host 'starcode: up-to-date' # the app looks for this exact line
      $newest = if ($build.Ahead -or $wanted) { '' } elseif ($t3) { " It is the newest build for your T3 Code ($t3)." } else { " It is the newest $name build." }
      Write-Host "Starcode $current is already installed.$newest"
      if ($firstInstall) { Write-NextSteps }
      return
    }

    # The app runs this command and shows lines with this prefix as progress.
    Write-Host "starcode: Downloading $($build.Version) for T3 Code $($build.T3)"
    $zip = Join-Path $script:work 'build.zip'
    try { Invoke-WebRequest -UseBasicParsing -Uri "$downloadBase/v$($build.Version)/starcode-$($build.Version).zip" -OutFile $zip }
    catch { throw "could not download Starcode $($build.Version)" }
    $stream = [IO.File]::OpenRead($zip)
    try { $hash = [BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash($stream)) -replace '-' }
    finally { $stream.Dispose() }
    if ($hash -ne $build.Sha256) {
      throw 'the download does not match its checksum. Nothing was changed'
    }
    Write-Host "starcode: Installing $($build.Version)"
    $new = Join-Path $script:work 'new'
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    try { [IO.Compression.ZipFile]::ExtractToDirectory($zip, $new) } catch { throw 'could not unpack the download' }
    $newApp = Join-Path $new 'app'
    $newCli = Join-Path (Join-Path $new 'cli') 'starcode.ps1'
    if (-not (Test-Path -LiteralPath (Join-Path $newApp 'index.html')) -or -not (Test-Path -LiteralPath $newCli) -or
      (Get-BuildField $newApp 'version') -ne $build.Version) {
      throw 'the download is not a complete Starcode build. Nothing was changed'
    }

    # The command first: if anything stops here, the old build still works with it.
    Copy-Item -LiteralPath $newCli -Destination (Join-Path $root 'starcode.ps1') -Force
    # Windows blocks .ps1 files by default. This makes the command work without a policy change.
    # Started from PowerShell 7, Windows PowerShell would inherit module folders it cannot use.
    Set-Content -LiteralPath (Join-Path $root 'starcode.cmd') -Encoding Ascii -Value @(
      '@setlocal', '@set "PSModulePath="',
      '@powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0starcode.ps1" %*')
    Set-Content -LiteralPath $channelFile -Value $build.Channel
    Set-Build $newApp
    if ($current) { Write-Host "Updated Starcode from $current to $($build.Version)." }
    else { Write-Host "Installed Starcode $($build.Version)." }
    if ($firstInstall) { Write-NextSteps }
    else { Write-Host 'T3 Code reloads its window by itself if it is using Starcode.' }
  }

  function Restore-Previous {
    $previous = Join-Path $root 'previous'
    if (-not (Test-Path -LiteralPath (Join-Path $previous 'index.html'))) { throw 'there is no earlier build to go back to' }
    $new = Join-Path $script:work 'app'
    [IO.Directory]::Move($previous, $new)
    # The channel comes back too, or the next update would undo this.
    $before = Get-BuildField $new 'channel'
    if ($before) { Set-Content -LiteralPath (Join-Path $root 'channel') -Value $before }
    Set-Build $new
    Write-Host "Back on Starcode $(Get-BuildField (Join-Path $root 'app') 'version'). Run rollback again to undo."
  }

  function Write-Status {
    $path = Get-AppPath
    $channelFile = Join-Path $root 'channel'
    $found = @(Get-T3Versions) -join ' '
    Write-Host "Starcode:     $(Get-BuildField $path 'version')"
    Write-Host "Made for:     T3 Code $(Get-BuildField $path 't3Version')"
    Write-Host "Channel:      $(if (Test-Path -LiteralPath $channelFile) { (Get-Content -LiteralPath $channelFile -Raw).Trim() } else { 'stable' })"
    Write-Host "Your T3 Code: $(if ($found) { $found } else { 'not found' })"
    Write-Host "Folder:       $path"
    $previous = Join-Path $root 'previous'
    if (Test-Path -LiteralPath $previous) { Write-Host "Rollback to:  $(Get-BuildField $previous 'version')" }
  }

  function Uninstall-Starcode {
    Get-AppPath | Out-Null
    # Only what we put there, in case the folder holds something else.
    foreach ($name in 'app', 'previous', '.old', 'channel', 'starcode.cmd', 'starcode.ps1') { Remove-Folder (Join-Path $root $name) }
    Write-Host 'Starcode is removed. In T3 Code, choose View > Restore Bundled Frontend.'
  }

  function Invoke-Locked($action) {
    New-Item -ItemType Directory -Path $root -Force | Out-Null
    # Windows drops this lock by itself if the process dies.
    try { $script:lock = [IO.File]::Open((Join-Path $root '.lock'), 'OpenOrCreate', 'ReadWrite', 'None') }
    catch { throw 'another Starcode update is running' }
    # Left by a run that was killed halfway.
    Get-ChildItem -LiteralPath $root -Force -Filter '.work.*' | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    $script:work = Join-Path $root ('.work.' + [guid]::NewGuid().ToString('N').Substring(0, 8))
    New-Item -ItemType Directory -Path $script:work | Out-Null
    try { & $action }
    finally {
      Remove-Folder $script:work
      $script:lock.Dispose()
      Remove-Item -LiteralPath (Join-Path $root '.lock') -Force -ErrorAction SilentlyContinue
      if (-not (Get-ChildItem -LiteralPath $root -Force)) { Remove-Item -LiteralPath $root }
    }
  }

  $failed = $false
  try {
    if (-not $root -or -not [IO.Path]::IsPathRooted($root)) { throw 'the Starcode folder must be an absolute path' }
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    $name = $Command
    if (-not $name) { $name = if ($asFile -and (Split-Path -Leaf $PSCommandPath) -eq 'starcode.ps1') { 'help' } else { 'install' } }
    switch ($name) {
      'install' { Invoke-Locked { Install-Build $true } }
      'update' { Invoke-Locked { Install-Build $false } }
      'rollback' { Invoke-Locked { Restore-Previous } }
      'uninstall' { Get-AppPath | Out-Null; Invoke-Locked { Uninstall-Starcode } }
      'status' { Write-Status }
      'path' { Get-AppPath }
      'help' {
        Write-Host @'
Starcode, an unofficial frontend for T3 Code.

  starcode update [-Channel stable|nightly] [-Version <version>] [-Force]
                      Install the newest build that fits your T3 Code app
  starcode status     Show the installed build and where it is
  starcode rollback   Go back to the build before the last update
  starcode path       Print the folder to give to T3 Code
  starcode uninstall  Remove Starcode from this computer
'@
      }
      default { throw "unknown command: $name" }
    }
  } catch {
    # The app reads this prefix to show the reason. Keep it.
    Write-Host "starcode: error: $($_.Exception.Message)"
    $failed = $true
  }
  if ($asFile) { exit [int]$failed }
}

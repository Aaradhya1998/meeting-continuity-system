param(
  [string]$BaseUrl = "http://localhost:3000"
)

$ErrorActionPreference = "Stop"

# Edit this to the organizer account email matching your signed-in DEMO_COOKIE.
$DEMO_ORGANIZER_EMAIL = "aaradhy.shek@gmail.com"

# Predefined demo team memberships added during seeding.
$DEMO_TEAM_MEMBERS = @(
  @{ TeamName = "Tech"; Email = "tech.member@example.com"; Role = "member" },
  @{ TeamName = "Management"; Email = "mgmt.member@example.com"; Role = "member" }
)

$BaseUrl = $BaseUrl.TrimEnd("/")

if ([string]::IsNullOrWhiteSpace($env:DEMO_COOKIE)) {
  Write-Error "Set DEMO_COOKIE to the Cookie header from a signed-in browser session. See README."
  exit 1
}

if ([string]::IsNullOrWhiteSpace($DEMO_ORGANIZER_EMAIL) -or $DEMO_ORGANIZER_EMAIL -eq "you@example.com") {
  Write-Error "Edit DEMO_ORGANIZER_EMAIL at the top of scripts/seed-demo.ps1 before running."
  exit 1
}

$script:TempFiles = New-Object System.Collections.Generic.List[string]
$utf8NoBom = [System.Text.UTF8Encoding]::new($false)
$projectRoot = Split-Path -Parent $PSScriptRoot

function New-TempFilePath {
  $path = Join-Path $env:TEMP ("mce-seed-" + [guid]::NewGuid().ToString("N") + ".tmp")
  $script:TempFiles.Add($path)
  return $path
}

function Invoke-ApiRaw {
  param(
    [string]$Method,
    [string]$Path,
    [object]$BodyObject = $null
  )

  $url = "$BaseUrl$Path"
  $respFile = New-TempFilePath
  $args = @(
    "-sS",
    "-X", $Method,
    "-H", "Cookie: $($env:DEMO_COOKIE)",
    "-o", $respFile,
    "-w", "%{http_code}"
  )

  if ($null -ne $BodyObject) {
    $bodyFile = New-TempFilePath
    $json = $BodyObject | ConvertTo-Json -Depth 10 -Compress
    [System.IO.File]::WriteAllText($bodyFile, $json, $utf8NoBom)
    $args += @("-H", "Content-Type: application/json; charset=utf-8", "--data-binary", "@$bodyFile")
  }

  $args += $url

  $statusText = & curl.exe @args
  if ($LASTEXITCODE -ne 0) {
    return @{ Status = 0; Body = "" }
  }

  $statusCode = 0
  [void][int]::TryParse(($statusText.Trim()), [ref]$statusCode)
  $rawBody = ""
  if (Test-Path $respFile) {
    $rawBody = [System.IO.File]::ReadAllText($respFile, [System.Text.Encoding]::UTF8)
  }

  return @{ Status = $statusCode; Body = $rawBody }
}

function Invoke-ApiStep {
  param(
    [string]$StepName,
    [string]$Method,
    [string]$Path,
    [object]$BodyObject = $null
  )

  $res = Invoke-ApiRaw -Method $Method -Path $Path -BodyObject $BodyObject
  if ($res.Status -eq 401) {
    throw "Session expired or missing. Copy a fresh Cookie header from the browser and set DEMO_COOKIE again."
  }
  if ($res.Status -lt 200 -or $res.Status -ge 300) {
    throw "Step '$StepName' failed with HTTP status $($res.Status)."
  }

  if ([string]::IsNullOrWhiteSpace($res.Body)) {
    return $null
  }
  return ($res.Body | ConvertFrom-Json)
}

function Invoke-ExtractWithRetry {
  param(
    [string]$StepName,
    [string]$SeriesId,
    [string]$MeetingId
  )

  $path = "/api/series/$SeriesId/meetings/$MeetingId/extract"
  $res = Invoke-ApiRaw -Method "POST" -Path $path -BodyObject @{}
  if ($res.Status -eq 401) {
    throw "Session expired or missing. Copy a fresh Cookie header from the browser and set DEMO_COOKIE again."
  }

  if ($res.Status -lt 200 -or $res.Status -ge 300) {
    Start-Sleep -Seconds 3
    $res = Invoke-ApiRaw -Method "POST" -Path $path -BodyObject @{}
    if ($res.Status -eq 401) {
      throw "Session expired or missing. Copy a fresh Cookie header from the browser and set DEMO_COOKIE again."
    }
    if ($res.Status -lt 200 -or $res.Status -ge 300) {
      throw "Step '$StepName' failed after retry with HTTP status $($res.Status)."
    }
  }

  return ($res.Body | ConvertFrom-Json)
}

function Seed-Series {
  param(
    [string]$SeriesName,
    [array]$MeetingsSpec
  )

  $createdSeries = Invoke-ApiStep -StepName "Create series '$SeriesName'" -Method "POST" -Path "/api/series" -BodyObject @{ name = $SeriesName }
  $seriesId = $createdSeries.series.id

  Invoke-ApiStep -StepName "Add organizer to '$SeriesName'" -Method "POST" -Path "/api/series/$seriesId/members" -BodyObject @{
    email = $DEMO_ORGANIZER_EMAIL
    role = "organizer"
  } | Out-Null

  $meetingSummaries = @()
  foreach ($m in $MeetingsSpec) {
    $createdMeeting = Invoke-ApiStep -StepName "Add meeting '$($m.Title)'" -Method "POST" -Path "/api/series/$seriesId/meetings" -BodyObject @{
      title = $m.Title
      date = $m.Date
    }
    $meetingId = $createdMeeting.meeting.id

    $sampleFullPath = Join-Path $projectRoot $m.SamplePath
    $lines = [System.IO.File]::ReadAllLines($sampleFullPath, [System.Text.Encoding]::UTF8)
    $transcriptText = $lines -join "`n"

    Invoke-ApiStep -StepName "Upload transcript '$($m.Title)'" -Method "PUT" -Path "/api/series/$seriesId/meetings/$meetingId/transcript" -BodyObject @{
      text = $transcriptText
    } | Out-Null

    $extracted = Invoke-ExtractWithRetry -StepName "Extract '$($m.Title)'" -SeriesId $seriesId -MeetingId $meetingId
    $meetingObj = $extracted.meeting
    $meetingSummaries += [PSCustomObject]@{
      Id = $meetingId
      Title = $m.Title
      Status = $meetingObj.status
      ItemCount = $meetingObj.items.Count
    }
  }

  return [PSCustomObject]@{
    Id = $seriesId
    Name = $SeriesName
    Meetings = $meetingSummaries
  }
}

try {
  $productSeries = Seed-Series -SeriesName "Product Weekly (demo)" -MeetingsSpec @(
    @{ Title = "Meeting 1"; Date = "2026-11-03"; SamplePath = "samples/meeting-1.txt" },
    @{ Title = "Meeting 2"; Date = "2026-11-10"; SamplePath = "samples/meeting-2.txt" },
    @{ Title = "Meeting 3"; Date = "2026-11-17"; SamplePath = "samples/meeting-3.txt" }
  )

  $techSeries = Seed-Series -SeriesName "Tech logs (demo)" -MeetingsSpec @(
    @{ Title = "Tech-1"; Date = "2026-11-05"; SamplePath = "samples/tech-1.txt" },
    @{ Title = "Tech-2"; Date = "2026-11-12"; SamplePath = "samples/tech-2.txt" }
  )

  $teamsListRes = Invoke-ApiStep -StepName "List teams" -Method "GET" -Path "/api/teams"
  $existingTeams = @{}
  foreach ($t in $teamsListRes.teams) {
    $existingTeams[$t.name] = $t.id
  }

  $teamIds = @{}
  foreach ($teamName in @("Management", "Tech")) {
    if ($existingTeams.ContainsKey($teamName)) {
      $teamIds[$teamName] = $existingTeams[$teamName]
    } else {
      $createdTeam = Invoke-ApiStep -StepName "Create team '$teamName'" -Method "POST" -Path "/api/teams" -BodyObject @{ name = $teamName }
      $teamIds[$teamName] = $createdTeam.team.id
    }
  }

  foreach ($entry in $DEMO_TEAM_MEMBERS) {
    $tId = $teamIds[$entry.TeamName]
    Invoke-ApiStep -StepName "Add member to team '$($entry.TeamName)'" -Method "POST" -Path "/api/teams/$tId/members" -BodyObject @{
      email = $entry.Email
      role = $entry.Role
    } | Out-Null
  }

  $techTeamId = $teamIds["Tech"]
  $linkRes = Invoke-ApiStep -StepName "Link Tech team to Tech logs (demo)" -Method "POST" -Path "/api/series/$($techSeries.Id)/teams" -BodyObject @{
    teamId = $techTeamId
    role = "member"
  }

  Write-Output "=== Demo Seed Complete ==="
  Write-Output "Product Weekly (demo) Series ID: $($productSeries.Id)"
  foreach ($m in $productSeries.Meetings) {
    Write-Output "  Meeting $($m.Id) [$($m.Title)]: status=$($m.Status), items=$($m.ItemCount)"
  }
  Write-Output "Tech logs (demo) Series ID: $($techSeries.Id)"
  foreach ($m in $techSeries.Meetings) {
    Write-Output "  Meeting $($m.Id) [$($m.Title)]: status=$($m.Status), items=$($m.ItemCount)"
  }
  Write-Output "Team IDs: Management=$($teamIds['Management']), Tech=$($teamIds['Tech'])"
  Write-Output "Series link count on Tech logs (demo): $($linkRes.teamLinks.Count)"
  Write-Output ""
  Write-Output "=== Manual Verification Checklist ==="
  Write-Output "- Tech logs reconcile view: $BaseUrl/series/$($techSeries.Id)"
  Write-Output "- Product Weekly agenda:    $BaseUrl/series/$($productSeries.Id)/agenda"
  Write-Output "- $DEMO_ORGANIZER_EMAIL (organizer): sees both series and both teams"
  Write-Output "- tech.member@example.com (Tech team member): sees Tech logs (demo) via Tech team as member; cannot see Product Weekly (demo)"
  Write-Output "- mgmt.member@example.com (Management team member): sees Management team only; neither series is visible"
} catch {
  Write-Error $_.Exception.Message
  exit 1
} finally {
  foreach ($tmp in $script:TempFiles) {
    if (Test-Path $tmp) {
      Remove-Item -Force $tmp -ErrorAction SilentlyContinue
    }
  }
}

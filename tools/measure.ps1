param([int]$RootProcess,[string]$AgentRoots)
$ErrorActionPreference = 'Stop'
$roots = @($AgentRoots.Split(',') | Where-Object { $_ -and $_ -ne '0' } | ForEach-Object { [int]$_ })
$tree = Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,Name
$set = @{}
$set[$RootProcess] = 'ui'
foreach ($root in $roots) { $set[$root] = 'agents' }
do {
  $before = $set.Count
  foreach ($proc in $tree) {
    $parent = [int]$proc.ParentProcessId
    $childId = [int]$proc.ProcessId
    if ($set.ContainsKey($parent) -and !$set.ContainsKey($childId)) {
      $set[$childId] = $set[$parent]
    }
  }
} while ($set.Count -gt $before)
# Private working set counts resident private pages, summed working sets can count shared pages repeatedly.
$rows = foreach ($index in 1..5) {
  $data = Get-CimInstance Win32_PerfRawData_PerfProc_Process -Property IDProcess,WorkingSetPrivate,WorkingSet,PrivateBytes,PercentProcessorTime
  $sample = @{}
  foreach ($group in 'ui','agents') {
    $subset = @($data | Where-Object { $set[[int]$_.IDProcess] -eq $group })
    $sample[$group] = $subset.Count
    $sample[$group+"Ticks"] = ($subset | Measure-Object -Property PercentProcessorTime -Sum).Sum
    $sample["time"] = [DateTime]::UtcNow.Ticks
    $sample["cores"] = [Environment]::ProcessorCount
    foreach ($metric in 'WorkingSetPrivate','WorkingSet','PrivateBytes') {
      $sample[$group+$metric] = [Math]::Round(($subset | Measure-Object -Property $metric -Sum).Sum / 1MB,2)
    }
  }
  $sample
  Start-Sleep -Milliseconds 1000
}
$rows | ConvertTo-Json -Compress

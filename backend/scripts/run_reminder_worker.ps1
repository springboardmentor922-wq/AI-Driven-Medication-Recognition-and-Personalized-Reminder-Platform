$ErrorActionPreference = "Stop"

$Backend = Split-Path -Parent $PSScriptRoot
$Python = Join-Path $Backend "venv\Scripts\python.exe"

$LogDirectory = Join-Path (Split-Path -Parent $Backend) "PillSync_Logs"
$LogFile = Join-Path $LogDirectory "reminder_worker.log"

$StdOut = Join-Path $env:TEMP "pillsync_worker_stdout_$PID.log"
$StdErr = Join-Path $env:TEMP "pillsync_worker_stderr_$PID.log"

try {
    if (-not (Test-Path $Python)) {
        throw "Backend Python executable not found."
    }

    New-Item -ItemType Directory -Path $LogDirectory -Force | Out-Null

    Set-Location $Backend

    "[$(Get-Date -Format o)] Starting PillSync reminder worker LIVE MODE." |
        Out-File -FilePath $LogFile -Append -Encoding utf8

    Remove-Item $StdOut, $StdErr -Force -ErrorAction SilentlyContinue

    $Arguments = @(
        "-m",
        "app.services.reminder_worker",
        "--once",
        "--hours",
        "48"
    )

    $Process = Start-Process `
        -FilePath $Python `
        -ArgumentList $Arguments `
        -WorkingDirectory $Backend `
        -RedirectStandardOutput $StdOut `
        -RedirectStandardError $StdErr `
        -NoNewWindow `
        -Wait `
        -PassThru

    if (Test-Path $StdOut) {
        Get-Content $StdOut |
            Out-File -FilePath $LogFile -Append -Encoding utf8
    }

    if (Test-Path $StdErr) {
        Get-Content $StdErr |
            Out-File -FilePath $LogFile -Append -Encoding utf8
    }

    if ($Process.ExitCode -ne 0) {
        throw "Python worker exited with code $($Process.ExitCode)."
    }

    "[$(Get-Date -Format o)] LIVE worker completed successfully. Exit code: 0" |
        Out-File -FilePath $LogFile -Append -Encoding utf8
}
catch {
    "[$(Get-Date -Format o)] LAUNCHER ERROR: $($_.Exception.Message)" |
        Out-File -FilePath $LogFile -Append -Encoding utf8
    exit 1
}
finally {
    Remove-Item $StdOut, $StdErr -Force -ErrorAction SilentlyContinue
}

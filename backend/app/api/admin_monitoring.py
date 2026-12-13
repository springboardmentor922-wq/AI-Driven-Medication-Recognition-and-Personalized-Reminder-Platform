import json
import re
import subprocess
import time
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.api.deps import require_role
from app.core.database import get_db
from app.models import User


router = APIRouter(
    prefix="/api/admin",
    tags=["Admin Monitoring"],
)

require_admin = require_role("admin")
APP_STARTED_AT = time.monotonic()


def get_scheduler_status():
    script = r"""
    $task = Get-ScheduledTask -TaskName 'PillSyncReminderWorker' -ErrorAction Stop
    $info = Get-ScheduledTaskInfo -TaskName 'PillSyncReminderWorker' -ErrorAction Stop

    [pscustomobject]@{
        Name = $task.TaskName
        State = [string]$task.State
        Enabled = ($task.State -ne 'Disabled')
        LastRunTime = $info.LastRunTime.ToString('o')
        NextRunTime = $info.NextRunTime.ToString('o')
        LastTaskResult = $info.LastTaskResult
    } | ConvertTo-Json -Compress
    """

    try:
        result = subprocess.run(
            [
                "powershell.exe",
                "-NoProfile",
                "-NonInteractive",
                "-Command",
                script,
            ],
            capture_output=True,
            text=True,
            timeout=8,
            check=False,
        )

        if result.returncode != 0:
            return {
                "available": False,
                "status": "unknown",
                "message": "Task Scheduler information could not be retrieved.",
            }

        data = json.loads(result.stdout.strip())

        return {
            "available": True,
            "name": data.get("Name"),
            "state": data.get("State"),
            "enabled": data.get("Enabled"),
            "last_run_time": data.get("LastRunTime"),
            "next_run_time": data.get("NextRunTime"),
            "last_task_result": data.get("LastTaskResult"),
            "last_run_successful": data.get("LastTaskResult") == 0,
        }

    except subprocess.TimeoutExpired:
        return {
            "available": False,
            "status": "timeout",
            "message": "Task Scheduler query timed out.",
        }
    except Exception:
        return {
            "available": False,
            "status": "unknown",
            "message": "Task Scheduler information is unavailable.",
        }


def get_worker_log():
    backend_dir = Path(__file__).resolve().parents[2]
    project_dir = backend_dir.parent
    log_file = project_dir / "PillSync_Logs" / "reminder_worker.log"

    if not log_file.exists():
        return {
            "exists": False,
            "status": "unavailable",
            "message": "Reminder worker log was not found.",
            "last_modified": None,
            "size_bytes": 0,
            "recent_events": [],
        }

    try:
        stat = log_file.stat()

        with log_file.open("r", encoding="utf-8", errors="replace") as file:
            lines = file.readlines()[-300:]

        success_pattern = re.compile(
            r"\[(.*?)\] LIVE worker completed successfully\. Exit code: 0"
        )
        error_pattern = re.compile(
            r"\[(.*?)\] LAUNCHER ERROR:"
        )

        successes = []
        errors = []

        for line in lines:
            success = success_pattern.search(line)
            error = error_pattern.search(line)

            if success:
                successes.append(success.group(1))

            if error:
                errors.append(error.group(1))

        recent_events = [
            line.strip()[-500:]
            for line in lines
            if (
                "Starting PillSync reminder worker" in line
                or "LIVE worker completed successfully" in line
                or "LAUNCHER ERROR:" in line
                or "Worker result:" in line
            )
        ][-12:]

        last_success = successes[-1] if successes else None
        last_error = errors[-1] if errors else None

        status = "unknown"
        if last_success and (not last_error or last_success >= last_error):
            status = "success"
        elif last_error:
            status = "error"

        return {
            "exists": True,
            "status": status,
            "last_modified": datetime.fromtimestamp(
                stat.st_mtime, timezone.utc
            ).isoformat(),
            "size_bytes": stat.st_size,
            "last_successful_run": last_success,
            "last_launcher_error": last_error,
            "recent_events": recent_events,
        }

    except OSError:
        return {
            "exists": True,
            "status": "unavailable",
            "message": "Worker log could not be read.",
            "last_modified": None,
            "size_bytes": 0,
            "recent_events": [],
        }


@router.get("/system-monitoring")
def get_system_monitoring(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    generated_at = datetime.now(timezone.utc).isoformat()

    database = {
        "status": "healthy",
        "connected": False,
    }

    try:
        db.execute(text("SELECT 1"))
        database["connected"] = True
    except SQLAlchemyError:
        database["status"] = "unhealthy"

    scheduler = get_scheduler_status()
    worker = get_worker_log()

    uptime_seconds = max(
        0,
        int(time.monotonic() - APP_STARTED_AT),
    )

    api_status = "healthy"

    overall_status = (
        "healthy"
        if database["connected"]
        and scheduler.get("available")
        and scheduler.get("enabled")
        and worker.get("exists")
        else "degraded"
    )

    return {
        "generated_at": generated_at,
        "overall_status": overall_status,
        "api": {
            "status": api_status,
            "version": "1.0.0",
            "uptime_seconds": uptime_seconds,
        },
        "database": database,
        "scheduler": scheduler,
        "worker": worker,
    }

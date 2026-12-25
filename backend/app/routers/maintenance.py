import hmac
import threading
import time

from fastapi import APIRouter, Header, HTTPException

from app.core.config import settings
from app.services.cleanup_service import CleanupService

router = APIRouter()

# None until the first run. Not 0: time.monotonic() can be small on a new server.
_last_run: float | None = None
_lock = threading.Lock()


@router.get("/cron/cleanup")
def cron_cleanup(authorization: str | None = Header(default=None)):
    """Called by Vercel Cron. Vercel sends 'Authorization: Bearer <CRON_SECRET>'."""
    if not settings.cron_secret:
        raise HTTPException(status_code=403, detail="Cleanup endpoint is disabled (CRON_SECRET not set).")
    expected = f"Bearer {settings.cron_secret}"
    if not authorization or not hmac.compare_digest(authorization, expected):
        raise HTTPException(status_code=401, detail="Unauthorized")
    return {"removed": CleanupService().run_cleanup()}


@router.post("/cleanup")
def public_cleanup():
    """Called every 30 minutes by .github/workflows/cleanup.yml. Needs no secret: it only
    deletes what has already expired, and runs at most once per CLEANUP_INTERVAL_MINUTES."""
    if not settings.serverless:
        return {"ran": False}  # a background thread does it
    return {"ran": _cleanup_if_due()}


def _cleanup_if_due() -> bool:
    """Run cleanup unless this instance already did within CLEANUP_INTERVAL_MINUTES."""
    global _last_run
    with _lock:
        now = time.monotonic()
        if _last_run is not None and now - _last_run < settings.cleanup_interval_minutes * 60:
            return False
        _last_run = now
    CleanupService().run_cleanup()
    return True


def maybe_cleanup() -> None:
    """Serverless only: also clean up during uploads, so busy periods don't wait for the schedule."""
    if not settings.serverless:
        return
    try:
        _cleanup_if_due()
    except Exception:  # never fail the user's request because of cleanup
        import logging
        logging.getLogger(__name__).exception("Opportunistic cleanup failed")

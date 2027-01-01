import os
from pathlib import Path
try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass
BASE = Path(__file__).resolve().parents[1]
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{BASE / 'pillsync.db'}")
SECRET = os.getenv("JWT_SECRET", "")
if not SECRET:
    # Persist a random development secret; provide JWT_SECRET in deployments.
    path = BASE / ".jwt-secret"
    if not path.exists():
        import secrets
        try:
            fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
            with os.fdopen(fd, "w") as f: f.write(secrets.token_urlsafe(48))
        except FileExistsError: pass
    SECRET = path.read_text().strip()
if len(SECRET) < 32:
    raise RuntimeError("JWT_SECRET must be at least 32 characters")
ORIGINS = os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")

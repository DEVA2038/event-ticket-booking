"""Starts a throw-away backend for Playwright: fresh SQLite file, admin + demo data, then uvicorn."""

import os
import subprocess
import sys
from pathlib import Path

import uvicorn

# Locate the backend directory
BACKEND_DIR = Path(__file__).resolve().parents[1]

# Make backend the working directory and Python import path
os.chdir(BACKEND_DIR)
sys.path.insert(0, str(BACKEND_DIR))

# Configure isolated E2E environment
os.environ.update(
    DATABASE_URL="sqlite:///./e2e.db",
    JWT_SECRET="e2e-only-secret-0123456789abcdef0123456789",
    ADMIN_EMAIL="admin@example.com",
    ADMIN_PASSWORD="E2e-admin-pass-1",
    AUTH_RATE_LIMIT="1000",
)

# Remove previous E2E database
for suffix in ("", "-wal", "-shm"):
    Path(f"e2e.db{suffix}").unlink(missing_ok=True)

# Run migrations and seed test data
subprocess.run(
    [sys.executable, "-m", "alembic", "upgrade", "head"],
    check=True,
)
subprocess.run(
    [sys.executable, "-m", "app.seed", "admin"],
    check=True,
)
subprocess.run(
    [sys.executable, "-m", "app.seed", "demo"],
    check=True,
)

uvicorn.run("app.main:app", host="127.0.0.1", port=8000)

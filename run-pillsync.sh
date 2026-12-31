#!/usr/bin/env bash
# Mac / Linux launcher: ./run-pillsync.sh
set -e
cd "$(dirname "$0")"
[ -f backend/.env ] || cp backend/.env.example backend/.env
[ -f frontend/.env ] || cp frontend/.env.example frontend/.env
[ -d backend/.venv ] || python3 -m venv backend/.venv
backend/.venv/bin/pip install -q -r backend/requirements.txt
[ -d frontend/node_modules ] || (cd frontend && npm install)
(cd backend && .venv/bin/python -m uvicorn app.main:app --reload --port 8000) &
trap 'kill 0' EXIT
cd frontend && npm run dev

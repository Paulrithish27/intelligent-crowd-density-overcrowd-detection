#!/bin/bash
# ─────────────────────────────────────────────────────────────
#  Crowd Density Monitor — Quick Start Script
# ─────────────────────────────────────────────────────────────
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$SCRIPT_DIR/backend"

echo ""
echo "╔══════════════════════════════════════════════╗"
echo "║       Crowd Density Monitor — Startup        ║"
echo "╚══════════════════════════════════════════════╝"
echo ""

# ── Check Python ──────────────────────────────────────────────
if ! command -v python3 &>/dev/null; then
  echo "❌  Python 3 not found. Please install Python 3.9+"
  exit 1
fi

# ── Check video files ─────────────────────────────────────────
CAM1="${VIDEO_CAM1:-$BACKEND_DIR/videos/cam1.mp4}"
CAM2="${VIDEO_CAM2:-$BACKEND_DIR/videos/cam2.mp4}"

if [ ! -f "$CAM1" ] || [ ! -f "$CAM2" ]; then
  echo "⚠  Video files not found!"
  echo ""
  echo "   Expected locations:"
  echo "   Camera 1: $CAM1"
  echo "   Camera 2: $CAM2"
  echo ""
  echo "   Option A — Place .mp4 files at the above paths."
  echo "   Option B — Set env vars before running:"
  echo "     export VIDEO_CAM1=/path/to/your/cam1.mp4"
  echo "     export VIDEO_CAM2=/path/to/your/cam2.mp4"
  echo "     ./start.sh"
  echo ""
  echo "   The dashboard will still launch but cameras will show offline."
  echo ""
fi

# ── Virtual env ────────────────────────────────────────────────
VENV="$SCRIPT_DIR/.venv"
if [ ! -d "$VENV" ]; then
  echo "→  Creating virtual environment…"
  python3 -m venv "$VENV"
fi

source "$VENV/bin/activate"

# ── Install deps ───────────────────────────────────────────────
echo "→  Installing dependencies (first run may take a few minutes)…"
pip install -q -r "$BACKEND_DIR/requirements.txt"

# ── YOLOv8 model download notice ──────────────────────────────
echo "→  YOLOv8 model will auto-download on first run (~6 MB)…"

# ── Start backend ─────────────────────────────────────────────
echo ""
echo "→  Starting FastAPI backend on http://localhost:8000"
echo "→  Open frontend/index.html in your browser"
echo ""
echo "   Press Ctrl+C to stop."
echo ""

cd "$BACKEND_DIR"
VIDEO_CAM1="$CAM1" VIDEO_CAM2="$CAM2" \
  uvicorn app:app --host 0.0.0.0 --port 8000 --reload

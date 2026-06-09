import os
import csv
import json
import asyncio
from pathlib import Path
from datetime import datetime
from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import StreamingResponse, JSONResponse, FileResponse
from fastapi.middleware.cors import CORSMiddleware

from detector_yolo import CameraProcessor, CSV_PATH, init_csv, classify_crowd

# ─── Configuration ────────────────────────────────────────────────────────────
# UPDATE THESE PATHS to your actual video files
VIDEO_PATHS = {
    "camera1": os.environ.get("VIDEO_CAM1", "videos/cam1.mp4"),
    "camera2": os.environ.get("VIDEO_CAM2", "videos/cam2.mp4"),
}

app = FastAPI(title="Crowd Density Monitor API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── Camera processors ────────────────────────────────────────────────────────
processors: dict[str, CameraProcessor] = {}


@app.on_event("startup")
async def startup():
    init_csv()
    for cam_id, path in VIDEO_PATHS.items():
        abs_path = Path(__file__).parent / path
        if abs_path.exists():
            proc = CameraProcessor(cam_id, str(abs_path))
            proc.start()
            processors[cam_id] = proc
            print(f"[startup] Started {cam_id} → {abs_path}")
        else:
            print(f"[startup] WARNING: Video not found for {cam_id}: {abs_path}")
            print(f"          Place your video at: {abs_path}")


@app.on_event("shutdown")
async def shutdown():
    for proc in processors.values():
        proc.stop()


# ─── Video stream endpoints ───────────────────────────────────────────────────
def generate_mjpeg(cam_id: str):
    proc = processors.get(cam_id)
    if not proc:
        return

    boundary = b"--frame"
    while True:
        frame_bytes = proc.get_frame_jpeg()
        if frame_bytes:
            yield (
                boundary + b"\r\n"
                b"Content-Type: image/jpeg\r\n\r\n"
                + frame_bytes
                + b"\r\n"
            )
        # ~20 fps
        import time; time.sleep(0.05)


@app.get("/stream/{cam_id}")
def video_stream(cam_id: str):
    if cam_id not in VIDEO_PATHS:
        raise HTTPException(404, f"Camera {cam_id} not found")
    return StreamingResponse(
        generate_mjpeg(cam_id),
        media_type="multipart/x-mixed-replace; boundary=frame",
    )


# ─── Stats endpoints ──────────────────────────────────────────────────────────
@app.get("/stats")
def get_all_stats():
    stats_list = []
    for cam_id, proc in processors.items():
        stats_list.append(proc.get_stats())

    # Overall crowd level
    counts = [s["people_count"] for s in stats_list]
    total = sum(counts)
    overall_status, _ = classify_crowd(max(counts) if counts else 0)
    highest = max(counts) if counts else 0

    return {
        "cameras": stats_list,
        "active_cameras": len(processors),
        "highest_people_count": highest,
        "overall_crowd_level": overall_status,
        "timestamp": datetime.now().strftime("%I:%M:%S %p"),
    }


@app.get("/stats/{cam_id}")
def get_camera_stats(cam_id: str):
    proc = processors.get(cam_id)
    if not proc:
        raise HTTPException(404, f"Camera {cam_id} not found")
    return proc.get_stats()


# ─── CSV export ───────────────────────────────────────────────────────────────
@app.get("/export/csv")
def export_csv():
    if not os.path.exists(CSV_PATH):
        raise HTTPException(404, "No CSV data yet")
    return FileResponse(
        CSV_PATH,
        media_type="text/csv",
        filename=f"crowd_data_{datetime.now().strftime('%Y%m%d_%H%M%S')}.csv",
    )


@app.get("/analytics/data")
def analytics_data(hours: int = Query(default=24)):
    rows = []
    if os.path.exists(CSV_PATH):
        with open(CSV_PATH, newline="") as f:
            reader = csv.DictReader(f)
            for row in reader:
                rows.append(row)

    # Aggregate by camera + hour
    summary: dict[str, list] = {}
    for row in rows[-500:]:  # last 500 rows
        cam = row.get("camera", "unknown")
        if cam not in summary:
            summary[cam] = []
        summary[cam].append({
            "timestamp": row.get("timestamp"),
            "zone": row.get("zone_id"),
            "count": int(row.get("people_count", 0)),
            "status": row.get("crowd_status"),
        })

    return {"data": summary, "total_events": len(rows)}


@app.get("/thresholds")
def get_thresholds():
    from detector_yolo import THRESHOLDS
    return THRESHOLDS


@app.post("/thresholds")
async def set_thresholds(body: dict):
    from detector_yolo import THRESHOLDS
    for key in ("low", "medium", "high"):
        if key in body:
            THRESHOLDS[key] = int(body[key])
    return {"updated": THRESHOLDS}


@app.get("/health")
def health():
    return {"status": "ok", "cameras": list(processors.keys())}

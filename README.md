# 🎯 Crowd Density Monitor

A professional real-time crowd management dashboard using **YOLOv8**, **FastAPI**, **OpenCV**, and a browser-based frontend — no React required.

---

## 📁 Project Structure

```
crowd-yolo-dashboard/
├── backend/
│   ├── app.py              ← FastAPI server (REST + MJPEG streams)
│   ├── detector_yolo.py    ← YOLOv8 person detection + zone logic
│   ├── requirements.txt
│   ├── crowd_data.csv      ← Auto-generated event log
│   └── videos/
│       ├── cam1.mp4        ← ⬅ Place your Camera 1 video here
│       └── cam2.mp4        ← ⬅ Place your Camera 2 video here
│
├── frontend/
│   ├── index.html          ← Live Monitor page
│   ├── analytics.html      ← Analytics + CSV history page
│   ├── css/style.css
│   └── js/
│       ├── live.js
│       └── analytics.js
│
├── start.sh                ← One-command startup script
└── README.md
```

---

## 🚀 Quick Start

### 1. Add your videos

Create the `backend/videos/` folder and place your `.mp4` files:

```bash
mkdir -p backend/videos
cp /path/to/your/video1.mp4 backend/videos/cam1.mp4
cp /path/to/your/video2.mp4 backend/videos/cam2.mp4
```

Or point to any path using environment variables:

```bash
export VIDEO_CAM1=/absolute/path/to/cam1.mp4
export VIDEO_CAM2=/absolute/path/to/cam2.mp4
```

### 2. Run the startup script

```bash
chmod +x start.sh
./start.sh
```

This will:
- Create a Python virtual environment
- Install all dependencies
- Auto-download YOLOv8n model (~6 MB, first run only)
- Start the FastAPI backend on `http://localhost:8000`

### 3. Open the frontend

Open `frontend/index.html` directly in your browser.

> **Tip:** For best results, serve it via a local HTTP server:
> ```bash
> cd frontend && python3 -m http.server 3000
> # Then visit http://localhost:3000
> ```

---

## ⚙️ Manual Setup (without start.sh)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt

# Set video paths (optional)
export VIDEO_CAM1=videos/cam1.mp4
export VIDEO_CAM2=videos/cam2.mp4

uvicorn app:app --host 0.0.0.0 --port 8000 --reload
```

---

## 🎛️ Features

| Feature | Details |
|---|---|
| **Live Video Feeds** | MJPEG streams for both cameras with bounding boxes |
| **Person Detection** | YOLOv8n (nano) — fast & accurate |
| **Predefined Zones** | 2 zones per camera (Zone-A left half, Zone-B right half) |
| **Crowd Classification** | Low / Medium / High / OVERCROWDING |
| **Overcrowding Alert** | Red animated border + alert banner |
| **Dashboard Cards** | Active cameras, highest count, overall level |
| **CSV Logging** | All events saved to `backend/crowd_data.csv` |
| **Export CSV** | One-click download from the dashboard |
| **Analytics Page** | Trend chart, distribution donut, event history |
| **Configurable Thresholds** | Edit via Analytics page — live effect |
| **Video Looping** | Videos loop automatically for continuous demo |

---

## 📊 Crowd Thresholds (Configurable)

| Level | Default Range |
|---|---|
| **Low Crowd** | 0 – 10 people |
| **Medium Crowd** | 11 – 30 people |
| **High Crowd** | 31 – 50 people |
| **OVERCROWDING** | 51+ people |

Adjust these in the **Analytics → Threshold Configuration** panel or via the API:

```bash
curl -X POST http://localhost:8000/thresholds \
  -H "Content-Type: application/json" \
  -d '{"low": 15, "medium": 40, "high": 60}'
```

---

## 🔌 API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/stream/camera1` | MJPEG video stream for Camera 1 |
| `GET` | `/stream/camera2` | MJPEG video stream for Camera 2 |
| `GET` | `/stats` | All cameras + dashboard summary |
| `GET` | `/stats/camera1` | Single camera stats |
| `GET` | `/export/csv` | Download crowd_data.csv |
| `GET` | `/analytics/data` | Event history for charts |
| `GET` | `/thresholds` | Current threshold values |
| `POST` | `/thresholds` | Update threshold values |
| `GET` | `/health` | Health check |

---

## 📦 Dependencies

```
fastapi          # Web framework
uvicorn          # ASGI server
opencv-python    # Video processing
ultralytics      # YOLOv8
numpy            # Array operations
python-multipart # File uploads
```

---

## 🐛 Troubleshooting

**Camera shows "Offline"**  
→ Check that your video files exist at the configured paths.  
→ Run `curl http://localhost:8000/health` to verify the backend is running.

**No detections**  
→ YOLOv8 model downloads on first run — check the terminal for download progress.  
→ Ensure the video contains people visible from above or at an angle.

**CSV is empty**  
→ Wait for at least one detection cycle (~2 seconds after startup).

**CORS errors in browser**  
→ Serve the frontend via `python3 -m http.server 3000` instead of opening the file directly.

---

## 📝 CSV Format

```csv
timestamp,camera,zone_id,people_count,crowd_status
2026-03-30 20:19:28,camera1,Zone-A,22,MEDIUM CROWD
2026-03-30 20:19:28,camera1,Zone-B,16,MEDIUM CROWD
2026-03-30 20:19:28,camera2,Zone-A,4,LOW CROWD
```

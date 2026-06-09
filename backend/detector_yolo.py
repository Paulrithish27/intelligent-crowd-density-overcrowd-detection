import cv2
import numpy as np
import csv
import os
import threading
from datetime import datetime
from collections import deque

try:
    from ultralytics import YOLO
    YOLO_AVAILABLE = True
except ImportError:
    YOLO_AVAILABLE = False

CSV_PATH = os.path.join(os.path.dirname(__file__), "crowd_data.csv")

# Crowd thresholds (configurable)
THRESHOLDS = {
    "low": 10,
    "medium": 30,
    "high": 50,  # above this = OVERCROWDING
}

def classify_crowd(count: int) -> tuple[str, bool]:
    """Returns (status_label, is_overcrowding)"""
    if count <= THRESHOLDS["low"]:
        return "LOW CROWD", False
    elif count <= THRESHOLDS["medium"]:
        return "MEDIUM CROWD", False
    elif count <= THRESHOLDS["high"]:
        return "HIGH CROWD", False
    else:
        return "HIGH CROWD — OVERCROWDING!", True

def get_crowd_color(status: str, overcrowding: bool) -> tuple:
    if overcrowding:
        return (0, 0, 255)   # Red BGR
    if "HIGH" in status:
        return (0, 165, 255)  # Orange
    if "MEDIUM" in status:
        return (0, 255, 255)  # Yellow
    return (0, 255, 0)        # Green

def init_csv():
    if not os.path.exists(CSV_PATH):
        with open(CSV_PATH, "w", newline="") as f:
            writer = csv.writer(f)
            writer.writerow(["timestamp", "camera", "zone_id", "people_count", "crowd_status"])

def log_event(camera: str, zone_id: str, count: int, status: str):
    with open(CSV_PATH, "a", newline="") as f:
        writer = csv.writer(f)
        writer.writerow([datetime.now().strftime("%Y-%m-%d %H:%M:%S"), camera, zone_id, count, status])

def define_zones(frame_w: int, frame_h: int) -> list[dict]:
    """Define two zones per frame as percentage-based rectangles."""
    zones = [
        {
            "id": "Zone-A",
            "rect": (
                int(frame_w * 0.0),
                int(frame_h * 0.0),
                int(frame_w * 0.5),
                int(frame_h * 1.0),
            ),
            "color": (255, 200, 0),
        },
        {
            "id": "Zone-B",
            "rect": (
                int(frame_w * 0.5),
                int(frame_h * 0.0),
                int(frame_w * 1.0),
                int(frame_h * 1.0),
            ),
            "color": (0, 200, 255),
        },
    ]
    return zones

def point_in_rect(cx: int, cy: int, rect: tuple) -> bool:
    x1, y1, x2, y2 = rect
    return x1 <= cx <= x2 and y1 <= cy <= y2


class CameraProcessor:
    def __init__(self, camera_id: str, video_path: str):
        self.camera_id = camera_id
        self.video_path = video_path
        self.cap = None
        self.model = None
        self.lock = threading.Lock()
        self.latest_frame = None
        self.latest_stats = {
            "camera": camera_id,
            "people_count": 0,
            "status": "LOW CROWD",
            "overcrowding": False,
            "zones": [],
        }
        self.running = False
        self._thread = None
        self._frame_history = deque(maxlen=30)

    def _load_model(self):
        if YOLO_AVAILABLE:
            try:
                self.model = YOLO("yolov8n.pt")
                return True
            except Exception as e:
                print(f"[{self.camera_id}] YOLO load failed: {e}")
        return False

    def _open_video(self):
        self.cap = cv2.VideoCapture(self.video_path)
        if not self.cap.isOpened():
            raise RuntimeError(f"Cannot open video: {self.video_path}")

    def start(self):
        init_csv()
        self._load_model()
        self._open_video()
        self.running = True
        self._thread = threading.Thread(target=self._process_loop, daemon=True)
        self._thread.start()

    def stop(self):
        self.running = False
        if self.cap:
            self.cap.release()

    def _process_loop(self):
        while self.running:
            ret, frame = self.cap.read()
            if not ret:
                # Loop video
                self.cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
                ret, frame = self.cap.read()
                if not ret:
                    break

            frame = cv2.resize(frame, (640, 480))
            h, w = frame.shape[:2]
            zones = define_zones(w, h)

            detections = []
            if self.model:
                results = self.model(frame, classes=[0], verbose=False)[0]  # class 0 = person
                for box in results.boxes:
                    x1, y1, x2, y2 = map(int, box.xyxy[0])
                    conf = float(box.conf[0])
                    detections.append((x1, y1, x2, y2, conf))

            # Count people per zone
            zone_counts = {z["id"]: 0 for z in zones}
            for (x1, y1, x2, y2, conf) in detections:
                cx, cy = (x1 + x2) // 2, (y1 + y2) // 2
                for zone in zones:
                    if point_in_rect(cx, cy, zone["rect"]):
                        zone_counts[zone["id"]] += 1

                # Draw bounding box
                color = (0, 255, 0)
                cv2.rectangle(frame, (x1, y1), (x2, y2), color, 2)
                cv2.putText(frame, f"{conf:.2f}", (x1, y1 - 4),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.45, color, 1)

            # Draw zones
            for zone in zones:
                x1, y1, x2, y2 = zone["rect"]
                cv2.rectangle(frame, (x1, y1), (x2 - 1, y2 - 1), zone["color"], 2)
                cv2.putText(frame, zone["id"], (x1 + 5, y1 + 20),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.6, zone["color"], 2)

            total_count = len(detections)
            status, overcrowding = classify_crowd(total_count)
            overlay_color = get_crowd_color(status, overcrowding)

            # Overlay info box
            overlay_bg = (0, 0, 0) if not overcrowding else (20, 0, 0)
            cv2.rectangle(frame, (5, 5), (330, 80), overlay_bg, -1)
            cv2.putText(frame, f"Camera: {self.camera_id.replace('camera', '')}",
                        (12, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2)
            cv2.putText(frame, f"People Count: {total_count}",
                        (12, 50), cv2.FONT_HERSHEY_SIMPLEX, 0.7, overlay_color, 2)
            cv2.putText(frame, f"Status: {status}",
                        (12, 72), cv2.FONT_HERSHEY_SIMPLEX, 0.55, overlay_color, 2)

            # Log zone events
            for zone in zones:
                zcount = zone_counts[zone["id"]]
                zstatus, _ = classify_crowd(zcount)
                log_event(self.camera_id, zone["id"], zcount, zstatus)

            zone_stats = [
                {"id": z["id"], "count": zone_counts[z["id"]]}
                for z in zones
            ]

            with self.lock:
                self.latest_frame = frame.copy()
                self.latest_stats = {
                    "camera": self.camera_id,
                    "people_count": total_count,
                    "status": status,
                    "overcrowding": overcrowding,
                    "zones": zone_stats,
                }

    def get_frame_jpeg(self) -> bytes | None:
        with self.lock:
            if self.latest_frame is None:
                return None
            _, buf = cv2.imencode(".jpg", self.latest_frame, [cv2.IMWRITE_JPEG_QUALITY, 80])
            return buf.tobytes()

    def get_stats(self) -> dict:
        with self.lock:
            return dict(self.latest_stats)

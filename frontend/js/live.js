const API = "http://localhost:8000";
const CAMERAS = ["camera1", "camera2"];

let alertActive = false;
let updateInterval = null;

// ── Init ──────────────────────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", () => {
  initStreams();
  fetchStats();
  updateInterval = setInterval(fetchStats, 1500);

  document.getElementById("btn-refresh")?.addEventListener("click", () => {
    fetchStats();
    CAMERAS.forEach(resetStream);
  });

  document.getElementById("btn-export")?.addEventListener("click", exportCSV);
});

// ── MJPEG Streams ─────────────────────────────────────────────────────────────
function initStreams() {
  CAMERAS.forEach(camId => {
    const img = document.getElementById(`feed-${camId}`);
    if (!img) return;
    const src = `${API}/stream/${camId}`;
    img.src = src;
    img.onerror = () => showOffline(camId);
    img.onload = () => hideOffline(camId);
  });
}

function resetStream(camId) {
  const img = document.getElementById(`feed-${camId}`);
  if (!img) return;
  img.src = "";
  setTimeout(() => { img.src = `${API}/stream/${camId}?t=${Date.now()}`; }, 200);
}

function showOffline(camId) {
  const wrapper = document.getElementById(`wrapper-${camId}`);
  if (wrapper) {
    wrapper.innerHTML = `
      <div class="camera-offline">
        <span class="icon">📷</span>
        <span>Camera Offline</span>
        <span style="font-size:10px;color:#999">Check video path in backend/app.py</span>
      </div>
    `;
  }
}

function hideOffline(camId) {
  // feed is showing, do nothing
}

// ── Stats Polling ─────────────────────────────────────────────────────────────
async function fetchStats() {
  try {
    const res = await fetch(`${API}/stats`);
    if (!res.ok) throw new Error("API unreachable");
    const data = await res.json();
    renderDashboard(data);
  } catch (err) {
    showApiError();
  }
}

function renderDashboard(data) {
  // Stat cards
  setText("stat-active-cameras", data.active_cameras ?? 0);
  setText("stat-highest-count", data.highest_people_count ?? 0);

  const overallEl = document.getElementById("stat-overall");
  if (overallEl) {
    overallEl.textContent = data.overall_crowd_level ?? "—";
    overallEl.className = "stat-value " + crowdClass(data.overall_crowd_level);
  }

  // Per-camera
  let anyAlert = false;
  (data.cameras || []).forEach(cam => {
    const camId = cam.camera;
    const panel = document.getElementById(`panel-${camId}`);
    const footerCount = document.getElementById(`count-${camId}`);
    const footerStatus = document.getElementById(`status-${camId}`);

    if (footerCount) footerCount.textContent = `Count: ${cam.people_count}`;
    if (footerStatus) {
      footerStatus.textContent = `Status: ${cam.status}`;
      footerStatus.className = "footer-status " + crowdClass(cam.status);
    }

    if (panel) {
      if (cam.overcrowding) {
        panel.classList.add("alert");
        anyAlert = true;
      } else {
        panel.classList.remove("alert");
      }
    }

    // Zone table
    renderZones(camId, cam.zones || []);
  });

  // Alert section
  const alertSection = document.getElementById("alert-section");
  const alertMsg = document.getElementById("alert-message");
  if (alertSection) {
    if (anyAlert) {
      alertSection.classList.add("has-alert");
      if (alertMsg) alertMsg.textContent = "⚠ OVERCROWDING DETECTED — Immediate action required!";
    } else {
      alertSection.classList.remove("has-alert");
      if (alertMsg) alertMsg.textContent = "";
    }
  }

  // Timestamp
  const tsEl = document.getElementById("update-timestamp");
  if (tsEl) {
    const now = new Date();
    tsEl.textContent = `Updated: ${formatTime(now)} / ${data.timestamp || formatTime(now)}`;
  }
}

function renderZones(camId, zones) {
  const tbody = document.getElementById(`zones-${camId}`);
  if (!tbody || !zones.length) return;
  tbody.innerHTML = zones.map(z => {
    const statusLabel = zoneStatus(z.count);
    const pillClass = z.count <= 10 ? "pill-green" : z.count <= 30 ? "pill-yellow" : "pill-red";
    return `
      <tr>
        <td>${camId.replace("camera", "Camera ")}</td>
        <td>${z.id}</td>
        <td><strong>${z.count}</strong></td>
        <td><span class="pill ${pillClass}">${statusLabel}</span></td>
      </tr>
    `;
  }).join("");
}

// ── CSV Export ────────────────────────────────────────────────────────────────
async function exportCSV() {
  try {
    const res = await fetch(`${API}/export/csv`);
    if (!res.ok) throw new Error("No data");
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `crowd_data_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  } catch {
    alert("No CSV data available yet. Detections will populate it shortly.");
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

function crowdClass(status = "") {
  const s = status.toLowerCase();
  if (s.includes("overcrowd") || s.includes("high")) return "crowd-high status-high";
  if (s.includes("medium")) return "crowd-medium status-medium";
  return "crowd-low status-low";
}

function zoneStatus(count) {
  if (count <= 10) return "LOW";
  if (count <= 30) return "MEDIUM";
  return "HIGH";
}

function formatTime(d) {
  return d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function showApiError() {
  const overallEl = document.getElementById("stat-overall");
  if (overallEl && overallEl.textContent === "—") {
    overallEl.textContent = "OFFLINE";
    overallEl.className = "stat-value crowd-high";
  }
}

const API = "http://localhost:8000";
let trendChart = null;
let distChart = null;

document.addEventListener("DOMContentLoaded", () => {
  loadThresholds();
  fetchAnalytics();
  setInterval(fetchAnalytics, 5000);

  document.getElementById("btn-save-thresholds")?.addEventListener("click", saveThresholds);
  document.getElementById("btn-export")?.addEventListener("click", exportCSV);
});

// ── Analytics Data ────────────────────────────────────────────────────────────
async function fetchAnalytics() {
  try {
    const res = await fetch(`${API}/analytics/data`);
    const data = await res.json();
    renderAnalytics(data);
  } catch (err) {
    console.error("Analytics fetch error:", err);
  }
}

function renderAnalytics(data) {
  const allEvents = Object.values(data.data || {}).flat();

  setText("total-events", data.total_events || 0);

  // Count by status
  const counts = { "LOW CROWD": 0, "MEDIUM CROWD": 0, "HIGH CROWD": 0 };
  allEvents.forEach(e => {
    const s = e.status || "";
    if (s.includes("HIGH")) counts["HIGH CROWD"]++;
    else if (s.includes("MEDIUM")) counts["MEDIUM CROWD"]++;
    else counts["LOW CROWD"]++;
  });

  const maxCount = Math.max(...allEvents.map(e => parseInt(e.count) || 0), 1);
  setText("peak-count", maxCount);

  // Trend chart (last 30 events, counts over time)
  const recent = allEvents.slice(-30);
  renderTrendChart(recent);
  renderDistChart(counts);
  renderHistoryTable(allEvents.slice(-50).reverse());
}

function renderTrendChart(events) {
  const ctx = document.getElementById("trend-chart")?.getContext("2d");
  if (!ctx) return;

  const labels = events.map((_, i) => i + 1);
  const cam1Data = events.filter(e => e.camera === "camera1" || !e.camera).map(e => parseInt(e.count) || 0);
  const cam2Data = events.filter(e => e.camera === "camera2").map(e => parseInt(e.count) || 0);

  // Use all events per label
  const allCounts = events.map(e => parseInt(e.count) || 0);
  const cam1Counts = events.map(e => (e.camera === "camera1" ? parseInt(e.count) || 0 : null));
  const cam2Counts = events.map(e => (e.camera === "camera2" ? parseInt(e.count) || 0 : null));

  if (trendChart) trendChart.destroy();
  trendChart = new Chart(ctx, {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label: "Camera 1",
          data: cam1Counts,
          borderColor: "#0A0A0A",
          backgroundColor: "rgba(10,10,10,0.08)",
          tension: 0.4,
          fill: true,
          pointRadius: 3,
          borderWidth: 2,
        },
        {
          label: "Camera 2",
          data: cam2Counts,
          borderColor: "#E65100",
          backgroundColor: "rgba(230,81,0,0.08)",
          tension: 0.4,
          fill: true,
          pointRadius: 3,
          borderWidth: 2,
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: "bottom", labels: { font: { family: "Space Mono", size: 10 } } }
      },
      scales: {
        x: { display: false },
        y: {
          beginAtZero: true,
          grid: { color: "rgba(0,0,0,0.05)" },
          ticks: { font: { family: "Space Mono", size: 10 } }
        }
      }
    }
  });
}

function renderDistChart(counts) {
  const ctx = document.getElementById("dist-chart")?.getContext("2d");
  if (!ctx) return;

  if (distChart) distChart.destroy();
  distChart = new Chart(ctx, {
    type: "doughnut",
    data: {
      labels: ["Low Crowd", "Medium Crowd", "High Crowd"],
      datasets: [{
        data: [counts["LOW CROWD"], counts["MEDIUM CROWD"], counts["HIGH CROWD"]],
        backgroundColor: ["#00C853", "#FF6D00", "#E53935"],
        borderColor: ["#FAFFD6", "#FAFFD6", "#FAFFD6"],
        borderWidth: 3,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: "bottom", labels: { font: { family: "Space Mono", size: 10 }, padding: 12 } }
      },
      cutout: "65%"
    }
  });
}

function renderHistoryTable(events) {
  const tbody = document.getElementById("history-tbody");
  if (!tbody) return;
  tbody.innerHTML = events.slice(0, 50).map(e => {
    const pillClass = (e.status || "").includes("HIGH") ? "pill-red"
      : (e.status || "").includes("MEDIUM") ? "pill-yellow" : "pill-green";
    return `
      <tr>
        <td>${e.timestamp || "—"}</td>
        <td>${(e.camera || "—").replace("camera", "Camera ")}</td>
        <td>${e.zone || "—"}</td>
        <td><strong>${e.count}</strong></td>
        <td><span class="pill ${pillClass}">${e.status || "—"}</span></td>
      </tr>
    `;
  }).join("") || `<tr><td colspan="5" style="text-align:center;color:#999;font-size:12px;padding:20px">No events yet — start the backend and process a video.</td></tr>`;
}

// ── Thresholds ─────────────────────────────────────────────────────────────────
async function loadThresholds() {
  try {
    const res = await fetch(`${API}/thresholds`);
    const data = await res.json();
    document.getElementById("th-low").value = data.low ?? 10;
    document.getElementById("th-medium").value = data.medium ?? 30;
    document.getElementById("th-high").value = data.high ?? 50;
  } catch {}
}

async function saveThresholds() {
  const body = {
    low: parseInt(document.getElementById("th-low").value),
    medium: parseInt(document.getElementById("th-medium").value),
    high: parseInt(document.getElementById("th-high").value),
  };
  try {
    await fetch(`${API}/thresholds`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const btn = document.getElementById("btn-save-thresholds");
    if (btn) { btn.textContent = "✓ Saved"; setTimeout(() => { btn.textContent = "Save Thresholds"; }, 2000); }
  } catch {}
}

// ── Export ─────────────────────────────────────────────────────────────────────
async function exportCSV() {
  try {
    const res = await fetch(`${API}/export/csv`);
    if (!res.ok) throw new Error();
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `crowd_data_${Date.now()}.csv`; a.click();
    URL.revokeObjectURL(url);
  } catch {
    alert("No CSV data available yet.");
  }
}

function setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

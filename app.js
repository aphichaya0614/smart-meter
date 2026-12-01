// ลิงก์ Firebase Realtime Database ของโปรเจกต์ Smart-meter
const FIREBASE_DB_URL = "https://smart-meter-753ab-default-rtdb.asia-southeast1.firebasedatabase.app";
const DEVICE_ENDPOINT = `${FIREBASE_DB_URL}/device.json`;

let state = {
  vibration: 0,
  flowRate: 0,
  totalLiters: 0,
  threshold: 350,
  awayMode: false,
  battery: 94,
  sessionPeak: 0,
  history: Array(60).fill(0)
};

const canvas = document.getElementById('waveCanvas');
const ctx = canvas.getContext('2d');

function resizeCanvas() {
  const rect = canvas.parentElement.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.scale(dpr, dpr);
  drawWaveform();
}
window.addEventListener('resize', resizeCanvas);

function drawWaveform() {
  const width = canvas.parentElement.clientWidth;
  const height = canvas.parentElement.clientHeight;
  const maxVal = 1024;

  ctx.clearRect(0, 0, width, height);

  // Subtle Dark Horizontal Grid
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
  ctx.lineWidth = 1;
  for (let i = 1; i <= 3; i++) {
    const y = (height / 4) * i;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Threshold Dashed Line
  const threshY = height - (Math.min(state.threshold, maxVal) / maxVal) * (height - 24) - 12;
  ctx.save();
  ctx.strokeStyle = 'rgba(239, 68, 68, 0.75)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(0, threshY);
  ctx.lineTo(width, threshY);
  ctx.stroke();
  ctx.restore();

  // Area Gradient under Champagne Signal Line
  const step = width / (state.history.length - 1);
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, 'rgba(214, 199, 178, 0.22)');
  grad.addColorStop(1, 'rgba(214, 199, 178, 0.0)');

  ctx.beginPath();
  state.history.forEach((val, idx) => {
    const x = idx * step;
    const y = height - (Math.min(val, maxVal) / maxVal) * (height - 24) - 12;
    if (idx === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Champagne Signal Line
  ctx.strokeStyle = '#D6C7B2';
  ctx.lineWidth = 1.8;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  state.history.forEach((val, idx) => {
    const x = idx * step;
    const y = height - (Math.min(val, maxVal) / maxVal) * (height - 24) - 12;
    if (idx === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
}

function updateUI() {
  document.getElementById('vibValue').textContent = state.vibration;
  document.getElementById('flowRateValue').textContent = Number(state.flowRate).toFixed(2);
  document.getElementById('totalLitersValue').textContent = Number(state.totalLiters).toFixed(2);
  document.getElementById('threshDisplay').textContent = state.threshold;
  document.getElementById('sliderValLabel').textContent = `${state.threshold} ADC`;
  document.getElementById('threshSlider').value = state.threshold;
  document.getElementById('awayToggle').checked = state.awayMode;
  document.getElementById('batValue').textContent = state.battery;
  document.getElementById('peakText').textContent = `PEAK · ${state.sessionPeak} ADC`;

  const badge = document.getElementById('statusBadge');
  const statusText = document.getElementById('statusText');
  const desc = document.getElementById('statusDesc');
  const banner = document.getElementById('alertBanner');
  const pulseRing = document.getElementById('devicePulseRing');

  const isLeakAlert = state.vibration >= state.threshold || (state.awayMode && state.flowRate > 0.05);
  const isFlowing = state.vibration > 50 || state.flowRate > 0.05;

  if (isLeakAlert) {
    badge.className = 'badge badge-alert';
    statusText.textContent = 'LEAK ALERT';
    desc.textContent = state.awayMode && state.flowRate > 0.05 ? 'Night Guard triggered' : 'Threshold exceeded';
    banner.classList.add('active');
    pulseRing.className = 'acoustic-ring alert';
  } else if (isFlowing) {
    badge.className = 'badge badge-warn';
    statusText.textContent = 'FLOW ACTIVE';
    desc.textContent = `Flowing at ${Number(state.flowRate).toFixed(2)} L/m`;
    pulseRing.className = 'acoustic-ring active';
  } else {
    badge.className = 'badge badge-ok';
    statusText.textContent = 'NOMINAL';
    desc.textContent = 'System standing by';
    pulseRing.className = 'acoustic-ring';
  }

  drawWaveform();
}

function addLogRow(eventLabel, amp, flow, thresh, isAlert) {
  const tbody = document.getElementById('logTableBody');
  if (tbody.children.length === 1 && tbody.children[0].children.length === 1) {
    tbody.innerHTML = '';
  }
  const now = new Date().toLocaleTimeString('en-GB');
  const row = document.createElement('tr');
  row.innerHTML = `
    <td class="mono">${now}</td>
    <td style="color: var(--text-primary);">${eventLabel}</td>
    <td class="mono">${amp} ADC</td>
    <td class="mono">${Number(flow).toFixed(2)} L/m</td>
    <td class="mono">${thresh} ADC</td>
    <td><span class="badge ${isAlert ? 'badge-alert' : 'badge-ok'}" style="font-size:9px;padding:3px 8px;">${isAlert ? 'ALERT' : 'OK'}</span></td>
  `;
  tbody.insertBefore(row, tbody.firstChild);
  if (tbody.children.length > 6) tbody.removeChild(tbody.lastChild);
}

function applyIncomingData(data) {
  if (!data) return;

  if (typeof data.threshold === 'number') state.threshold = data.threshold;
  if (typeof data.awayMode === 'boolean') state.awayMode = data.awayMode;
  if (typeof data.battery === 'number') state.battery = data.battery;
  if (typeof data.flowRate === 'number') state.flowRate = data.flowRate;
  if (typeof data.totalLiters === 'number') state.totalLiters = data.totalLiters;

  if (typeof data.vibration === 'number') {
    state.vibration = data.vibration;
    if (data.vibration > state.sessionPeak) state.sessionPeak = data.vibration;
    state.history.push(data.vibration);
    state.history.shift();
    document.getElementById('lastSync').textContent = `SYNC · ${new Date().toLocaleTimeString('en-GB')}`;

    const isAlert = data.vibration >= state.threshold || (state.awayMode && state.flowRate > 0.05);
    addLogRow(
      isAlert ? 'Anomaly Threshold Exceeded' : 'Telemetry Packet',
      data.vibration,
      state.flowRate,
      state.threshold,
      isAlert
    );
  }
  updateUI();
}

// เชื่อมต่อ Firebase แบบ Real-time Stream
function connectFirebaseStream() {
  const evtSource = new EventSource(DEVICE_ENDPOINT);

  evtSource.onopen = () => {
    document.getElementById('connDot').classList.add('live');
    document.getElementById('connText').textContent = 'LIVE SYNC';
  };

  evtSource.addEventListener('put', (e) => {
    const parsed = JSON.parse(e.data);
    if (parsed.path === '/') {
      applyIncomingData(parsed.data);
    } else {
      const key = parsed.path.replace('/', '');
      applyIncomingData({ [key]: parsed.data });
    }
  });

  evtSource.addEventListener('patch', (e) => {
    const parsed = JSON.parse(e.data);
    applyIncomingData(parsed.data);
  });

  evtSource.onerror = () => {
    document.getElementById('connDot').classList.remove('live');
    document.getElementById('connText').textContent = 'RECONNECTING';
  };
}

// ส่งค่าอัปเดตกลับไปเก็บใน Firebase
async function syncToFirebase(payload) {
  try {
    await fetch(DEVICE_ENDPOINT, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
  } catch (err) {
    console.error('Firebase sync failed:', err);
  }
}

// Event Listeners
const threshSlider = document.getElementById('threshSlider');
threshSlider.addEventListener('input', (e) => {
  state.threshold = Number(e.target.value);
  updateUI();
});
threshSlider.addEventListener('change', (e) => {
  syncToFirebase({ threshold: Number(e.target.value) });
});

document.getElementById('awayToggle').addEventListener('change', (e) => {
  state.awayMode = e.target.checked;
  syncToFirebase({ awayMode: e.target.checked });
});

function simulateSignal(val) {
  const simFlow = val === 0 ? 0 : (val >= state.threshold ? 14.85 : 3.40);
  const simTotal = Number((state.totalLiters + (simFlow / 60) * 5).toFixed(2));
  syncToFirebase({
    vibration: val,
    flowRate: simFlow,
    totalLiters: simTotal,
    battery: state.battery
  });
}

function resetAlert() {
  document.getElementById('alertBanner').classList.remove('active');
  syncToFirebase({ vibration: 0, flowRate: 0 });
}

// Live Clock & Idle Wave Tick
setInterval(() => {
  document.getElementById('clockDisplay').textContent = new Date().toLocaleTimeString('en-GB') + ' ICT';
  state.history.push(state.vibration);
  state.history.shift();
  drawWaveform();
}, 1000);

resizeCanvas();
connectFirebaseStream();
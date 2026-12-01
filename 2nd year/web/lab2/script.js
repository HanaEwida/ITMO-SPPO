'use strict';

/* =========================================================
   Lab 2 client.
   The area check is done on the SERVER (Java FastCGI).
   JS only: validates input for convenience, sends the data
   with an asynchronous POST request (AJAX / fetch), draws the
   plane and renders the table from the server's JSON answer.
========================================================= */

// Must match the Alias /fcgi-bin/ + FastCgiExternalServer in httpd.conf (relative, so the port doesn't matter).
const API_URL = 'fcgi-bin/lab2.jar';

/* =========================================================
   1. Canvas drawing
   Area (see the variant picture):
     II  quadrant: quarter disk of radius R
     III quadrant: triangle (-R/2,0) (0,0) (0,-R)
     IV  quadrant: rectangle 0..R/2 by -R..0
========================================================= */
const canvas = document.getElementById('plane');
const ctx = canvas.getContext('2d');
const CW = canvas.width;
const CH = canvas.height;

let points = []; // history from the server: every checked point is drawn on the plane

const MARGIN = 40;
// pixels per unit; the same formula is used for drawing and for converting a click back to x, y
// The visible part is at least -4.6 ... 4.6, so every allowed point (X -4..4, Y -3..3) is always on the canvas
const scaleFor = (R) => (CW / 2 - MARGIN) / (Math.max(R, 4) * 1.15);

function drawPlane(R) {
  ctx.clearRect(0, 0, CW, CH);

  const margin = MARGIN;
  const scale = scaleFor(R);
  const originX = CW / 2;
  const originY = CH / 2;
  const px = (x) => originX + x * scale;
  const py = (y) => originY - y * scale;

  ctx.fillStyle = '#5aa0e0';

  // II quadrant: quarter disk
  ctx.beginPath();
  ctx.moveTo(px(0), py(0));
  ctx.lineTo(px(-R), py(0));
  ctx.arc(px(0), py(0), R * scale, Math.PI, 1.5 * Math.PI, false);
  ctx.closePath();
  ctx.fill();

  // III quadrant: triangle
  ctx.beginPath();
  ctx.moveTo(px(-R / 2), py(0));
  ctx.lineTo(px(0), py(0));
  ctx.lineTo(px(0), py(-R));
  ctx.closePath();
  ctx.fill();

  // IV quadrant: rectangle
  ctx.fillRect(px(0), py(0), (R / 2) * scale, R * scale);

  // --- axes ---
  ctx.strokeStyle = '#222';
  ctx.fillStyle = '#222';
  ctx.lineWidth = 1;
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  drawArrowLine(margin / 2, py(0), CW - margin / 2, py(0));
  ctx.fillText('X', CW - 12, py(0) - 12);
  drawArrowLine(px(0), CH - margin / 2, px(0), margin / 2);
  ctx.fillText('Y', px(0) + 14, 12);

  const ticks = [-R, -R / 2, R / 2, R];
  const tickLabels = ['-R', '-R/2', 'R/2', 'R'];
  ticks.forEach((t, i) => {
    ctx.beginPath();
    ctx.moveTo(px(t), py(0) - 4);
    ctx.lineTo(px(t), py(0) + 4);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillText(tickLabels[i], px(t), py(0) + 16);

    ctx.beginPath();
    ctx.moveTo(px(0) - 4, py(t));
    ctx.lineTo(px(0) + 4, py(t));
    ctx.stroke();
    ctx.textAlign = 'right';
    ctx.fillText(tickLabels[i], px(0) - 8, py(t));
    ctx.textAlign = 'center';
  });

  // --- points checked by the server (green = hit, red = miss) ---
  points.forEach((p) => {
    ctx.beginPath();
    ctx.arc(px(Number(p.x)), py(Number(p.y)), 4, 0, Math.PI * 2);
    ctx.fillStyle = p.hit ? '#1e7d34' : '#c0392b';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.stroke();
  });
}

function drawArrowLine(x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const headLen = 8;
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6));
  ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6));
  ctx.closePath();
  ctx.fill();
}

/* =========================================================
   2. Form validation (client side, for convenience only —
      the server validates everything again)
========================================================= */
const xRadios = document.querySelectorAll('input[name="x"]');
const xError = document.getElementById('xError');
const yInput = document.getElementById('yInput');
const yError = document.getElementById('yError');
const rInput = document.getElementById('rInput');
const rError = document.getElementById('rError');
const form = document.getElementById('pointForm');
const clearBtn = document.getElementById('clearBtn');
const serverInfo = document.getElementById('serverInfo');

/** "1,5" -> "1.5". Returns the number as a STRING (all digits kept) or null if it is not a number. */
function normalizeDecimal(raw) {
  const s = raw.trim().replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(s) ? s : null;
}

/**
 * Exact comparison of a decimal string with an integer bound, without float rounding:
 * "3.0000000000000000001" > 3 is true here (Number() would turn it into 3).
 */
function compareDecimal(s, bound) {
  const neg = s.startsWith('-');
  const [intPart, frac = ''] = (neg ? s.slice(1) : s).split('.');
  const a = BigInt((neg ? '-' : '') + intPart + frac);
  const b = BigInt(bound) * 10n ** BigInt(frac.length);
  return a < b ? -1 : a > b ? 1 : 0;
}

const inRange = (s, min, max) => compareDecimal(s, min) >= 0 && compareDecimal(s, max) <= 0;

/** Current R as a string if it is valid, otherwise null. */
function currentR() {
  const s = normalizeDecimal(rInput.value);
  return s !== null && inRange(s, 1, 4) ? s : null;
}

function getX() {
  const checked = document.querySelector('input[name="x"]:checked');
  return checked ? Number(checked.value) : null;
}

function validateX() {
  if (getX() === null) {
    xError.textContent = 'Выберите значение X.';
    return false;
  }
  xError.textContent = '';
  return true;
}

function validateRange(input, errorEl, name, min, max, showEmpty) {
  const raw = input.value;
  if (raw.trim() === '') {
    errorEl.textContent = showEmpty ? `Введите значение ${name}.` : '';
    return false;
  }
  const value = normalizeDecimal(raw);
  if (value === null) {
    errorEl.textContent = `${name} должен быть числом (например, 1.5 или -2,3).`;
    return false;
  }
  if (!inRange(value, min, max)) {
    errorEl.textContent = `${name} должен быть в диапазоне от ${min} до ${max}.`;
    return false;
  }
  errorEl.textContent = '';
  return true;
}

const validateY = (showEmpty = true) => validateRange(yInput, yError, 'Y', -3, 3, showEmpty);
const validateR = (showEmpty = true) => validateRange(rInput, rError, 'R', 1, 4, showEmpty);

xRadios.forEach((radio) => radio.addEventListener('change', validateX));
yInput.addEventListener('input', () => validateY(false));
rInput.addEventListener('input', () => {
  if (validateR(false)) drawPlane(Number(currentR())); // redraw the area when R changes
});

/* =========================================================
   3. AJAX: talking to the FastCGI server
========================================================= */
async function callServer(method, params) {
  const options = { method };
  if (method === 'POST') {
    // URLSearchParams => body "x=1&y=2&r=3", Content-Type: application/x-www-form-urlencoded
    options.body = new URLSearchParams(params);
  }
  let response;
  try {
    response = await fetch(API_URL, options);
  } catch (e) {
    // Network-level failure: no HTTP answer at all
    throw new Error('сервер недоступен (Failed to fetch). Откройте страницу через Apache ' +
      '(http://localhost:24000/ с SSH-туннелем), а не как файл, и проверьте, что httpd и lab2.jar запущены.');
  }
  let data;
  try {
    data = await response.json();
  } catch (e) {
    // 500/502/503 from Apache = Apache works, but the Java FastCGI server (port 24001) does not answer
    throw new Error(`Некорректный ответ сервера (HTTP ${response.status}). ` +
      'Проверьте, что Java-сервер lab2.jar запущен (порт 24001).');
  }
  if (!response.ok || !data.ok) {
    const err = new Error(data.error || `Ошибка сервера (HTTP ${response.status}).`);
    err.serverData = data;
    throw err;
  }
  return data;
}

function formatExecTime(ns) {
  return ns >= 1e6 ? (ns / 1e6).toFixed(3) + ' мс' : (ns / 1e3).toFixed(1) + ' мкс';
}

function renderResults(history) {
  const tbody = document.getElementById('resultsBody');
  const emptyState = document.getElementById('emptyState');
  points = history;
  tbody.innerHTML = '';
  emptyState.style.display = history.length === 0 ? 'block' : 'none';

  history.forEach((row) => {
    const tr = document.createElement('tr');
    const cells = [
      [row.x],
      [row.y],
      [row.r],
      [row.hit ? 'Попадает' : 'Не попадает', row.hit ? 'result-inside' : 'result-outside'],
      [row.currentTime],
      [formatExecTime(row.execTimeNs)],
    ];
    cells.forEach(([text, cls]) => {
      const td = document.createElement('td');
      td.textContent = text;
      if (cls) td.className = cls;
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });
}

function showServerInfo(data) {
  serverInfo.textContent =
    `Текущее время на сервере: ${data.serverTime}. ` +
    `Время работы скрипта: ${formatExecTime(data.execTimeNs)}.`;
}

/* =========================================================
   4. Form submission (POST) and clear button
========================================================= */
/** Sends one point (from the form or from a click on the graph) and redraws everything. */
async function sendPoint(x, y, r, source) {
  try {
    const data = await callServer('POST', { x, y, r, source });
    renderResults(data.history);
    showServerInfo(data);
    drawPlane(Number(r));
  } catch (err) {
    serverInfo.textContent = 'Ошибка: ' + err.message;
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault(); // no page reload — this is what makes it AJAX

  const xOk = validateX();
  const yOk = validateY(true);
  const rOk = validateR(true);
  if (!xOk || !yOk || !rOk) return;

  // y and r are sent as the user typed them (only "," -> "."), so no digits are lost
  sendPoint(String(getX()), normalizeDecimal(yInput.value), normalizeDecimal(rInput.value), 'form');
});

/* Click on the graph: the point is sent with the exact clicked coordinates
   (not rounded to the X buttons), the server checks it and adds it to the table. */
canvas.addEventListener('click', (event) => {
  const r = currentR();
  if (r === null) {
    rError.textContent = 'Чтобы отправить точку с графика, сначала введите R от 1 до 4.';
    return;
  }
  const rect = canvas.getBoundingClientRect();
  const pxX = (event.clientX - rect.left) * (CW / rect.width);
  const pxY = (event.clientY - rect.top) * (CH / rect.height);
  const scale = scaleFor(Number(r));
  const x = (pxX - CW / 2) / scale;
  const y = (CH / 2 - pxY) / scale;
  sendPoint(toPlain(x), toPlain(y), r, 'graph');
});

/** Number -> plain decimal string ("1e-7" notation is never produced). */
function toPlain(n) {
  return n.toFixed(10).replace(/0+$/, '').replace(/\.$/, '');
}

clearBtn.addEventListener('click', async () => {
  try {
    const data = await callServer('POST', { action: 'clear' });
    renderResults(data.history);
    showServerInfo(data);
    drawPlane(Number(currentR()) || 1);
  } catch (err) {
    serverInfo.textContent = 'Ошибка: ' + err.message;
  }
});

/* =========================================================
   5. Init: draw the plane and load the history stored on the server
========================================================= */
document.addEventListener('DOMContentLoaded', async () => {
  drawPlane(Number(currentR()) || 1);
  try {
    const data = await callServer('GET');
    renderResults(data.history);
    showServerInfo(data);
    drawPlane(Number(currentR()) || 1);
  } catch (err) {
    serverInfo.textContent = 'Не удалось загрузить историю: ' + err.message;
  }
});

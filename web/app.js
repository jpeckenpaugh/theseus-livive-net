import init, { Session, preset_names } from "./pkg/theseus_wasm.js";

const N = 5;
const MARGIN = 45;
const CELL = 106;
const RANDOM_SEED = 12345;

const DIR = ["N", "E", "S", "W"];

const canvas = document.querySelector("#maze");
const ctx = canvas.getContext("2d");
const memoryCanvas = document.querySelector("#memory");
const mctx = memoryCanvas.getContext("2d");
const cutawayCanvas = document.querySelector("#cutaway");
const cctx = cutawayCanvas.getContext("2d");

const presetSelect = document.querySelector("#preset");
const speedInput = document.querySelector("#speed");
const xrayOpacity = document.querySelector("#xray-opacity");
const showMemory = document.querySelector("#show-memory");
const turnToggle = document.querySelector("#turn-toggle");
const viewButtons = [...document.querySelectorAll("[data-view]")];
const policyButtons = [...document.querySelectorAll("[data-policy]")];
const tabButtons = [...document.querySelectorAll("[data-tab]")];
const panelToggle = document.querySelector("#panel-toggle");
const panelClose = document.querySelector("#panel-close");

const statMode = document.querySelector("#stat-mode");
const statStatus = document.querySelector("#stat-status");
const statCell = document.querySelector("#stat-cell");
const statHeading = document.querySelector("#stat-heading");
const statMoves = document.querySelector("#stat-moves");
const statGoal = document.querySelector("#stat-goal");
const seedNote = document.querySelector("#seed-note");

const btnExplore = document.querySelector("#btn-explore");
const btnGoal = document.querySelector("#btn-goal");
const btnStep = document.querySelector("#btn-step");
const btnAuto = document.querySelector("#btn-auto");
const btnResetMemory = document.querySelector("#btn-reset-memory");
const btnRestart = document.querySelector("#btn-restart");

let session = null;
let auto = false;
let timer = null;
let currentView = "xray";
let currentPolicy = "historical";
let currentTurn = "cw";

// Exposed for the browser console and integration tests.
window.theseus = {
  get session() {
    return session;
  },
  get view() {
    return currentView;
  },
};

const visual = {
  x: null,
  y: null,
  angle: null,
};
let bumpUntil = 0;
let goalUntil = 0;
let raf = null;

function isXray() {
  return currentView === "xray";
}

function syncViewClass() {
  document.body.classList.toggle("xray", isXray());
}

function setView(view) {
  currentView = view;
  for (const button of viewButtons) {
    button.classList.toggle("active", button.dataset.view === view);
  }
  syncViewClass();
  resetVisual();
  render();
}

function setPolicy(policy) {
  currentPolicy = policy;
  for (const button of policyButtons) {
    button.classList.toggle("active", button.dataset.policy === policy);
  }
  setAuto(false);
  render();
}

function setTurn(turn) {
  currentTurn = turn;
  turnToggle.textContent = turn === "cw" ? "CW" : "CCW";
  if (session !== null) {
    session.set_turn_clockwise(turn === "cw");
    render();
  }
}

function setTab(tab) {
  for (const button of tabButtons) {
    button.classList.toggle("active", button.dataset.tab === tab);
  }
  for (const panel of document.querySelectorAll("[data-tab-panel]")) {
    panel.classList.toggle("active", panel.dataset.tabPanel === tab);
  }
  render();
}

function resetVisual() {
  visual.x = null;
  visual.y = null;
  visual.angle = null;
  bumpUntil = 0;
  goalUntil = 0;
  if (raf !== null) {
    cancelAnimationFrame(raf);
    raf = null;
  }
}

function cellPos(index) {
  const col = index % N;
  const row = Math.floor(index / N);
  return {
    x: MARGIN + col * CELL,
    y: MARGIN + row * CELL,
    cx: MARGIN + col * CELL + CELL / 2,
    cy: MARGIN + row * CELL + CELL / 2,
    row,
    col,
  };
}

function headingAngle(dir) {
  return [(-Math.PI / 2), 0, Math.PI / 2, Math.PI][dir] ?? 0;
}

function delayFromSpeed() {
  const value = Number(speedInput.value);
  return Math.round(900 - value * 8.2);
}

function setAuto(next) {
  auto = next;
  btnAuto.classList.toggle("active", auto);
  btnAuto.textContent = auto ? "Pause" : "Auto";
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
  if (auto) {
    schedule();
  }
}

function schedule() {
  if (!auto || session === null) return;

  if (session.status() === 1) {
    setAuto(false);
    return;
  }

  const advanced = currentPolicy === "random"
    ? session.step_random()
    : session.step_autopilot();

  afterStep();
  render();

  if (!advanced || session.status() === 1) {
    setAuto(false);
    return;
  }

  timer = setTimeout(schedule, delayFromSpeed());
}

function stepOnce() {
  if (session === null) return;
  if (session.status() === 1) return;
  if (currentPolicy === "random") {
    session.step_random();
  } else {
    session.step_autopilot();
  }
  afterStep();
  render();
}

function afterStep() {
  if (session.last_bumped()) {
    bumpUntil = performance.now() + 340;
  }
  if (session.last_reached_goal()) {
    goalUntil = performance.now() + 1000;
  }
  ensureXrayLoop();
}

function targetVisual() {
  const p = cellPos(session.position());
  return { x: p.cx, y: p.cy, angle: headingAngle(session.heading()) };
}

function updateVisual() {
  const target = targetVisual();
  if (visual.x === null) {
    visual.x = target.x;
    visual.y = target.y;
    visual.angle = target.angle;
    return;
  }

  const ease = 0.22;
  visual.x += (target.x - visual.x) * ease;
  visual.y += (target.y - visual.y) * ease;

  let delta = target.angle - visual.angle;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  visual.angle += delta * ease;
}

function visualSettled() {
  if (visual.x === null) return true;
  const target = targetVisual();
  const angleDelta = Math.abs(target.angle - visual.angle);
  return Math.hypot(target.x - visual.x, target.y - visual.y) < 0.6
    && (angleDelta < 0.02 || Math.abs(angleDelta - Math.PI * 2) < 0.02);
}

function ensureXrayLoop() {
  if (raf === null && isXray() && session !== null) {
    raf = requestAnimationFrame(xrayFrame);
  }
}

function xrayFrame() {
  raf = null;
  if (!isXray() || session === null) return;

  updateVisual();
  drawMaze();
  drawCutaway();

  if (
    auto
    || !visualSettled()
    || performance.now() < bumpUntil
    || performance.now() < goalUntil
  ) {
    ensureXrayLoop();
  }
}

function drawMemoryArrow(g, cx, cy, dir, scale, color) {
  const dx = [0, 1, 0, -1][dir] * scale;
  const dy = [-1, 0, 1, 0][dir] * scale;
  const x2 = cx + dx;
  const y2 = cy + dy;

  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineWidth = Math.max(2, scale * 0.22);
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(cx - dx * 0.28, cy - dy * 0.28);
  g.lineTo(x2, y2);
  g.stroke();

  const angle = Math.atan2(dy, dx);
  g.beginPath();
  g.moveTo(x2, y2);
  g.lineTo(
    x2 - Math.cos(angle - 0.5) * scale * 0.55,
    y2 - Math.sin(angle - 0.5) * scale * 0.55,
  );
  g.lineTo(
    x2 - Math.cos(angle + 0.5) * scale * 0.55,
    y2 - Math.sin(angle + 0.5) * scale * 0.55,
  );
  g.closePath();
  g.fill();
}

function roundRect(g, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + radius, y);
  g.arcTo(x + w, y, x + w, y + h, radius);
  g.arcTo(x + w, y + h, x, y + h, radius);
  g.arcTo(x, y + h, x, y, radius);
  g.arcTo(x, y, x + w, y, radius);
  g.closePath();
}

function drawUnderside() {
  const x0 = MARGIN;
  const y0 = MARGIN;
  const w = N * CELL;
  const h = N * CELL;
  const current = session.position();
  const now = performance.now();
  const heading = session.heading();

  // Under-floor plate.
  const plate = ctx.createLinearGradient(x0, y0, x0 + w, y0 + h);
  plate.addColorStop(0, "#0c1718");
  plate.addColorStop(0.55, "#0a1213");
  plate.addColorStop(1, "#101c1d");
  ctx.fillStyle = plate;
  ctx.fillRect(x0, y0, w, h);

  // Faint service grid.
  ctx.strokeStyle = "rgba(116,224,230,0.045)";
  ctx.lineWidth = 1;
  for (let i = 0; i <= N; i += 1) {
    ctx.beginPath();
    ctx.moveTo(x0 + i * CELL, y0);
    ctx.lineTo(x0 + i * CELL, y0 + h);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x0, y0 + i * CELL);
    ctx.lineTo(x0 + w, y0 + i * CELL);
    ctx.stroke();
  }

  // Lead screws / rails.
  ctx.strokeStyle = "rgba(201,169,106,0.45)";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x0 + 14, y0 + 10);
  ctx.lineTo(x0 + 14, y0 + h - 10);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x0 + 10, y0 + 14);
  ctx.lineTo(x0 + w - 10, y0 + 14);
  ctx.stroke();

  // Screw hatching.
  ctx.strokeStyle = "rgba(201,169,106,0.28)";
  ctx.lineWidth = 1.5;
  for (let y = y0 + 22; y < y0 + h - 10; y += 12) {
    ctx.beginPath();
    ctx.moveTo(x0 + 9, y);
    ctx.lineTo(x0 + 19, y + 5);
    ctx.stroke();
  }
  for (let x = x0 + 22; x < x0 + w - 10; x += 12) {
    ctx.beginPath();
    ctx.moveTo(x, y0 + 9);
    ctx.lineTo(x + 5, y0 + 19);
    ctx.stroke();
  }

  // Gantry beam at the carriage's row.
  const carriageX = visual.x ?? cellPos(current).cx;
  const carriageY = visual.y ?? cellPos(current).cy;
  ctx.strokeStyle = "rgba(201,169,106,0.5)";
  ctx.lineWidth = 9;
  ctx.shadowColor = "rgba(201,169,106,0.25)";
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.moveTo(x0 + 20, carriageY);
  ctx.lineTo(x0 + w - 10, carriageY);
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Cross-slide.
  ctx.strokeStyle = "rgba(201,169,106,0.32)";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(carriageX, y0 + 20);
  ctx.lineTo(carriageX, carriageY);
  ctx.stroke();

  // Reed-switch matrix under the squares.
  for (let i = 0; i < 25; i += 1) {
    const p = cellPos(i);
    const active = i === current;
    if (active) {
      ctx.fillStyle = "rgba(116,224,230,0.18)";
      ctx.beginPath();
      ctx.arc(p.cx, p.cy, 16, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = active ? "#74e0e6" : "rgba(116,224,230,0.45)";
    ctx.fillStyle = active ? "rgba(116,224,230,0.85)" : "rgba(8,20,22,0.9)";
    ctx.lineWidth = active ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.arc(p.cx, p.cy, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Electromagnet carriage.
  ctx.save();
  ctx.translate(carriageX, carriageY);
  ctx.rotate(visual.angle ?? headingAngle(heading));

  ctx.fillStyle = "rgba(20,30,31,0.96)";
  ctx.strokeStyle = "#c9a96a";
  ctx.lineWidth = 2;
  roundRect(ctx, -38, -26, 76, 52, 8);
  ctx.fill();
  ctx.stroke();

  // Two orthogonal coils (the replica uses this arrangement).
  ctx.strokeStyle = "rgba(224,139,92,0.85)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, 0, 24, 11, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, 0, 11, 24, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Magnet bar.
  ctx.strokeStyle = "#f0e7d8";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-16, 0);
  ctx.lineTo(16, 0);
  ctx.stroke();
  ctx.fillStyle = "#74e0e6";
  ctx.beginPath();
  ctx.arc(16, 0, 4, 0, Math.PI * 2);
  ctx.fill();

  // Field ring.
  ctx.setLineDash([4, 5]);
  ctx.strokeStyle = "rgba(116,224,230,0.5)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, 36, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Memory relay strip along the bottom margin: two contacts per cell.
  const stripY = y0 + h + 13;
  const pitch = w / 25;
  ctx.fillStyle = "rgba(183,211,122,0.65)";
  ctx.font = "8px 'Avenir Next', system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("50 MEMORY RELAYS", x0, stripY - 4);

  for (let i = 0; i < 25; i += 1) {
    const rx = x0 + i * pitch + 2;
    const active = i === current;
    for (let k = 0; k < 2; k += 1) {
      ctx.fillStyle = active ? "rgba(183,211,122,0.95)" : "rgba(183,211,122,0.24)";
      ctx.fillRect(rx + k * 6.5, stripY, 5, 10);
      ctx.strokeStyle = "rgba(8,14,10,0.8)";
      ctx.lineWidth = 0.7;
      ctx.strokeRect(rx + k * 6.5, stripY, 5, 10);
    }
  }

  // Uniselector in the right margin.
  ctx.save();
  ctx.translate(x0 + w + 22, y0 + h - 18);
  ctx.strokeStyle = "rgba(201,169,106,0.65)";
  ctx.fillStyle = "rgba(22,19,15,0.95)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = "rgba(116,224,230,0.8)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(8, -5);
  ctx.stroke();
  ctx.fillStyle = "rgba(154,141,123,0.8)";
  ctx.font = "7px 'Avenir Next', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("US", 0, 24);
  ctx.restore();

  // Labels.
  ctx.fillStyle = "rgba(154,141,123,0.8)";
  ctx.font = "9px 'Avenir Next', system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("N–S", x0 + 24, y0 + 32);
  ctx.fillText("E–W", x0 + 30, y0 + 13);
  ctx.fillStyle = "rgba(224,139,92,0.85)";
  ctx.fillText("electromagnet", carriageX + 44, carriageY + 4);

  // Bump spark at the contacted edge.
  if (now < bumpUntil) {
    const from = cellPos(session.last_from());
    const dir = session.last_direction();
    const dx = [0, 1, 0, -1][dir];
    const dy = [-1, 0, 1, 0][dir];
    const ex = from.cx + dx * (CELL / 2);
    const ey = from.cy + dy * (CELL / 2);
    const life = Math.max(0, (bumpUntil - now) / 340);

    ctx.save();
    ctx.globalAlpha = life;
    ctx.strokeStyle = "#e47676";
    ctx.fillStyle = "#f3c969";
    ctx.lineWidth = 3;
    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex + Math.cos(angle) * 18, ey + Math.sin(angle) * 18);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(ex, ey, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawCutaway() {
  if (session === null) return;

  const w = cutawayCanvas.width;
  const h = cutawayCanvas.height;
  cctx.clearRect(0, 0, w, h);

  const bg = cctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#0d1617");
  bg.addColorStop(1, "#0a0f10");
  cctx.fillStyle = bg;
  cctx.fillRect(0, 0, w, h);

  const target = targetVisual();
  const sourceX = visual.x ?? target.x;
  const mx = 55 + ((sourceX - MARGIN) / (N * CELL)) * (w - 110);
  const floorY = 58;
  const now = performance.now();

  // Floor.
  const floor = cctx.createLinearGradient(0, floorY - 5, 0, floorY + 6);
  floor.addColorStop(0, "rgba(201,169,106,0.55)");
  floor.addColorStop(1, "rgba(90,74,48,0.4)");
  cctx.fillStyle = floor;
  cctx.fillRect(18, floorY - 4, w - 36, 7);

  // Reed switch under the mouse.
  cctx.fillStyle = "rgba(116,224,230,0.18)";
  cctx.beginPath();
  cctx.arc(mx, floorY, 14, 0, Math.PI * 2);
  cctx.fill();
  cctx.fillStyle = "#74e0e6";
  cctx.beginPath();
  cctx.arc(mx, floorY, 3.5, 0, Math.PI * 2);
  cctx.fill();

  // Mouse on top.
  cctx.save();
  cctx.translate(mx, floorY - 24);
  cctx.fillStyle = "#74e0e6";
  cctx.shadowColor = "rgba(116,224,230,0.7)";
  cctx.shadowBlur = 12;
  cctx.beginPath();
  cctx.ellipse(0, 0, 18, 11, 0, 0, Math.PI * 2);
  cctx.fill();
  cctx.shadowBlur = 0;
  cctx.fillStyle = "#0b1618";
  cctx.beginPath();
  cctx.arc(11, -2, 2, 0, Math.PI * 2);
  cctx.fill();
  cctx.restore();

  cctx.fillStyle = "rgba(154,141,123,0.8)";
  cctx.font = "9px 'Avenir Next', system-ui, sans-serif";
  cctx.textAlign = "left";
  cctx.fillText("mouse", 20, 24);
  cctx.fillText("maze floor", 20, floorY - 7);

  // Carriage and magnet.
  const carriageY = floorY + 24;
  cctx.fillStyle = "rgba(20,30,31,0.98)";
  cctx.strokeStyle = "#c9a96a";
  cctx.lineWidth = 1.5;
  roundRect(cctx, mx - 30, carriageY - 14, 60, 30, 6);
  cctx.fill();
  cctx.stroke();

  cctx.strokeStyle = "rgba(224,139,92,0.9)";
  cctx.lineWidth = 2.5;
  cctx.beginPath();
  cctx.ellipse(mx, carriageY, 18, 8, 0, 0, Math.PI * 2);
  cctx.stroke();
  cctx.beginPath();
  cctx.ellipse(mx, carriageY, 8, 16, 0, 0, Math.PI * 2);
  cctx.stroke();

  cctx.strokeStyle = "#f0e7d8";
  cctx.lineWidth = 4;
  cctx.lineCap = "round";
  cctx.beginPath();
  cctx.moveTo(mx - 12, carriageY);
  cctx.lineTo(mx + 12, carriageY);
  cctx.stroke();

  // Field lines through the floor.
  cctx.setLineDash([3, 4]);
  cctx.strokeStyle = "rgba(116,224,230,0.5)";
  cctx.lineWidth = 1.2;
  for (let i = -1; i <= 1; i += 1) {
    cctx.beginPath();
    cctx.moveTo(mx + i * 10, carriageY - 16);
    cctx.lineTo(mx + i * 6, floorY + 4);
    cctx.stroke();
  }
  cctx.setLineDash([]);

  // Rails.
  cctx.strokeStyle = "rgba(201,169,106,0.45)";
  cctx.lineWidth = 4;
  cctx.beginPath();
  cctx.moveTo(24, carriageY + 26);
  cctx.lineTo(w - 24, carriageY + 26);
  cctx.stroke();
  cctx.strokeStyle = "rgba(201,169,106,0.22)";
  cctx.lineWidth = 1;
  for (let x = 28; x < w - 24; x += 10) {
    cctx.beginPath();
    cctx.moveTo(x, carriageY + 22);
    cctx.lineTo(x + 4, carriageY + 30);
    cctx.stroke();
  }

  // Relay bank.
  const relayY = carriageY + 40;
  cctx.fillStyle = "rgba(183,211,122,0.22)";
  cctx.strokeStyle = "rgba(183,211,122,0.6)";
  cctx.lineWidth = 1;
  const relayCount = 12;
  const relayWidth = (w - 150) / relayCount;
  for (let i = 0; i < relayCount; i += 1) {
    const x = 92 + i * relayWidth;
    cctx.fillRect(x, relayY, relayWidth - 3, 18);
    cctx.strokeRect(x, relayY, relayWidth - 3, 18);
  }
  cctx.fillStyle = "rgba(154,141,123,0.8)";
  cctx.font = "8px 'Avenir Next', system-ui, sans-serif";
  cctx.textAlign = "left";
  cctx.fillText("40 program + 50 memory relays", 92, relayY + 31);

  // Uniselector.
  cctx.save();
  cctx.translate(w - 38, relayY + 9);
  cctx.fillStyle = "rgba(22,19,15,0.95)";
  cctx.strokeStyle = "rgba(201,169,106,0.7)";
  cctx.lineWidth = 1.2;
  cctx.beginPath();
  cctx.arc(0, 0, 14, 0, Math.PI * 2);
  cctx.fill();
  cctx.stroke();
  cctx.strokeStyle = "rgba(116,224,230,0.85)";
  cctx.lineWidth = 2;
  cctx.beginPath();
  cctx.moveTo(0, 0);
  cctx.lineTo(9, -6);
  cctx.stroke();
  cctx.fillStyle = "rgba(154,141,123,0.8)";
  cctx.font = "7px 'Avenir Next', system-ui, sans-serif";
  cctx.textAlign = "center";
  cctx.fillText("uniselector", 0, 26);
  cctx.restore();

  // Power supply.
  cctx.fillStyle = "rgba(224,139,92,0.22)";
  cctx.strokeStyle = "rgba(224,139,92,0.6)";
  for (let i = 0; i < 3; i += 1) {
    cctx.beginPath();
    cctx.arc(28 + i * 17, relayY + 9, 6, 0, Math.PI * 2);
    cctx.fill();
    cctx.stroke();
  }
  cctx.fillStyle = "rgba(154,141,123,0.8)";
  cctx.font = "7px 'Avenir Next', system-ui, sans-serif";
  cctx.textAlign = "center";
  cctx.fillText("power", 46, relayY + 31);

  // Goal pulse.
  if (now < goalUntil) {
    const life = (goalUntil - now) / 1000;
    cctx.strokeStyle = `rgba(243,201,105,${life})`;
    cctx.lineWidth = 2;
    cctx.beginPath();
    cctx.arc(mx, floorY - 24, 26 + (1 - life) * 18, 0, Math.PI * 2);
    cctx.stroke();
  }
}

function drawMaze() {
  if (session === null) return;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Board field.
  const boardGradient = ctx.createRadialGradient(310, 280, 40, 310, 310, 430);
  boardGradient.addColorStop(0, "#17140f");
  boardGradient.addColorStop(1, "#0d0b09");
  ctx.fillStyle = boardGradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Under-floor machinery (x-ray mode).
  if (isXray()) {
    drawUnderside();

    // A translucent metal floor over the works.
    const alpha = Math.min(0.94, Number(xrayOpacity.value) / 100);
    const floorGrad = ctx.createLinearGradient(
      MARGIN,
      MARGIN,
      MARGIN + N * CELL,
      MARGIN + N * CELL,
    );
    floorGrad.addColorStop(0, `rgba(22,19,15,${alpha})`);
    floorGrad.addColorStop(0.5, `rgba(16,14,11,${alpha})`);
    floorGrad.addColorStop(1, `rgba(26,22,17,${alpha})`);
    ctx.fillStyle = floorGrad;
    ctx.fillRect(MARGIN, MARGIN, N * CELL, N * CELL);

    ctx.strokeStyle = `rgba(240,231,216,${Math.max(0, 0.04 - alpha * 0.03)})`;
    ctx.lineWidth = 1;
    for (let y = MARGIN + 8; y < MARGIN + N * CELL; y += 9) {
      ctx.beginPath();
      ctx.moveTo(MARGIN, y);
      ctx.lineTo(MARGIN + N * CELL, y);
      ctx.stroke();
    }
  }

  // Cell tint and memory arrows.
  for (let i = 0; i < 25; i += 1) {
    const p = cellPos(i);
    ctx.fillStyle = (p.row + p.col) % 2 === 0 ? "rgba(255,255,255,0.012)" : "rgba(0,0,0,0.05)";
    ctx.fillRect(p.x, p.y, CELL, CELL);

    if (showMemory.checked) {
      const d = session.memory_at(i);
      const current = i === session.position();
      drawMemoryArrow(
        ctx,
        p.cx,
        p.cy,
        d,
        16,
        current ? "#c9b6ff" : "rgba(157,140,255,0.58)",
      );
    }
  }

  // Start marker.
  const start = cellPos(0);
  ctx.strokeStyle = "rgba(201,169,106,0.45)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(start.cx, start.cy, 39, 0, Math.PI * 2);
  ctx.stroke();

  // Goal.
  const goal = cellPos(session.goal());
  const goalGlow = ctx.createRadialGradient(goal.cx, goal.cy, 2, goal.cx, goal.cy, 34);
  goalGlow.addColorStop(0, "rgba(243,201,105,0.55)");
  goalGlow.addColorStop(1, "rgba(243,201,105,0)");
  ctx.fillStyle = goalGlow;
  ctx.beginPath();
  ctx.arc(goal.cx, goal.cy, 34, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#f3c969";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(goal.cx, goal.cy, 18, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#f3c969";
  ctx.beginPath();
  ctx.arc(goal.cx, goal.cy, 5, 0, Math.PI * 2);
  ctx.fill();

  // Walls.
  ctx.strokeStyle = "#c9a96a";
  ctx.lineWidth = 8;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.shadowColor = "rgba(201,169,106,0.28)";
  ctx.shadowBlur = 8;

  for (let i = 0; i < 25; i += 1) {
    const p = cellPos(i);
    const walls = session.cell_walls(i);
    const x1 = p.x;
    const y1 = p.y;
    const x2 = p.x + CELL;
    const y2 = p.y + CELL;

    ctx.beginPath();
    if (walls & 1) {
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y1);
    }
    if (walls & 8) {
      ctx.moveTo(x1, y1);
      ctx.lineTo(x1, y2);
    }
    if (p.row === N - 1 && walls & 4) {
      ctx.moveTo(x1, y2);
      ctx.lineTo(x2, y2);
    }
    if (p.col === N - 1 && walls & 2) {
      ctx.moveTo(x2, y1);
      ctx.lineTo(x2, y2);
    }
    ctx.stroke();
  }
  ctx.shadowBlur = 0;

  // Mouse.
  const pos = cellPos(session.position());
  const heading = session.heading();
  ctx.save();
  ctx.translate(pos.cx, pos.cy);
  ctx.rotate(headingAngle(heading));

  ctx.shadowColor = "rgba(116,224,230,0.9)";
  ctx.shadowBlur = 18;
  ctx.fillStyle = "#74e0e6";
  ctx.beginPath();
  ctx.moveTo(24, 0);
  ctx.lineTo(-15, 15);
  ctx.lineTo(-8, 0);
  ctx.lineTo(-15, -15);
  ctx.closePath();
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = "rgba(8,30,32,0.75)";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = "#0b1618";
  ctx.beginPath();
  ctx.arc(-2, 0, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Goal pulse.
  if (performance.now() < goalUntil) {
    const life = (goalUntil - performance.now()) / 1000;
    ctx.strokeStyle = `rgba(243,201,105,${Math.max(0, life)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(goal.cx, goal.cy, 36 + (1 - life) * 22, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Solved bell indicator.
  if (session.status() === 1) {
    ctx.strokeStyle = "rgba(243,201,105,0.9)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(goal.cx, goal.cy, 31, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#f3c969";
    ctx.font = "600 14px 'Avenir Next', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("BELL", goal.cx, goal.cy - 42);
  }
}

function drawMemoryPanel() {
  if (session === null) return;

  const size = memoryCanvas.width;
  const cell = size / N;
  mctx.clearRect(0, 0, size, size);

  mctx.fillStyle = "#100e0b";
  mctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 25; i += 1) {
    const row = Math.floor(i / N);
    const col = i % N;
    const x = col * cell;
    const y = row * cell;
    const cx = x + cell / 2;
    const cy = y + cell / 2;
    const current = i === session.position();

    if (current) {
      mctx.fillStyle = "rgba(116,224,230,0.10)";
      mctx.fillRect(x, y, cell, cell);
    }

    mctx.strokeStyle = "rgba(201,169,106,0.16)";
    mctx.lineWidth = 1;
    mctx.strokeRect(x + 0.5, y + 0.5, cell - 1, cell - 1);

    drawMemoryArrow(
      mctx,
      cx,
      cy,
      session.memory_at(i),
      15,
      current ? "#74e0e6" : "rgba(157,140,255,0.75)",
    );

    mctx.fillStyle = "rgba(154,141,123,0.55)";
    mctx.font = "9px 'Avenir Next', system-ui, sans-serif";
    mctx.textAlign = "left";
    mctx.fillText(String(i), x + 4, y + 11);
  }
}

function render() {
  if (session === null) return;

  syncViewClass();
  drawMaze();
  drawMemoryPanel();
  const cutawayActive = document
    .querySelector('[data-tab-panel="cutaway"]')
    .classList.contains("active");
  if (isXray() || cutawayActive) {
    drawCutaway();
  }

  const index = session.position();
  const row = Math.floor(index / N);
  const col = index % N;

  statMode.textContent = session.mode() === 1 ? "Goal" : "Explore";
  statStatus.textContent = session.status() === 1 ? "Solved" : "Running";
  statStatus.style.color = session.status() === 1 ? "var(--gold)" : "var(--ink)";
  statCell.textContent = `(${row},${col})`;
  statHeading.textContent = DIR[session.heading()];
  statMoves.textContent = String(session.run_moves());
  statGoal.textContent = `${session.goal_moves()} / 24`;

  if (isXray()) {
    ensureXrayLoop();
  } else if (raf !== null) {
    cancelAnimationFrame(raf);
    raf = null;
  }
}

function newSession(name) {
  setAuto(false);
  session = Session.from_preset(name, 0, 24);
  session.set_turn_clockwise(currentTurn === "cw");
  session.set_random_seed(RANDOM_SEED);
  resetVisual();
  render();
}

function stopAndEdit() {
  setAuto(false);
}

function wallDirectionAt(x, y, index) {
  const p = cellPos(index);
  const distances = [
    { dir: 0, distance: Math.abs(y - p.y) },
    { dir: 1, distance: Math.abs(x - (p.x + CELL)) },
    { dir: 2, distance: Math.abs(y - (p.y + CELL)) },
    { dir: 3, distance: Math.abs(x - p.x) },
  ];
  distances.sort((a, b) => a.distance - b.distance);
  return distances[0].distance < 26 ? distances[0].dir : null;
}

canvas.addEventListener("click", (event) => {
  if (session === null) return;

  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const x = (event.clientX - rect.left) * scaleX;
  const y = (event.clientY - rect.top) * scaleY;

  const col = Math.floor((x - MARGIN) / CELL);
  const row = Math.floor((y - MARGIN) / CELL);
  if (col < 0 || col >= N || row < 0 || row >= N) return;

  const index = row * N + col;
  const dir = wallDirectionAt(x, y, index);
  if (dir === null) {
    stopAndEdit();
    session.place_mouse(index);
    render();
    ensureXrayLoop();
    return;
  }

  stopAndEdit();
  session.toggle_wall(index, dir);
  render();
});

canvas.addEventListener("contextmenu", (event) => {
  event.preventDefault();
  if (session === null) return;

  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const x = (event.clientX - rect.left) * scaleX;
  const y = (event.clientY - rect.top) * scaleY;

  const col = Math.floor((x - MARGIN) / CELL);
  const row = Math.floor((y - MARGIN) / CELL);
  if (col < 0 || col >= N || row < 0 || row >= N) return;

  stopAndEdit();
  session.set_goal(row * N + col);
  render();
});

function memoryCellFromEvent(event) {
  const rect = memoryCanvas.getBoundingClientRect();
  const scaleX = memoryCanvas.width / rect.width;
  const scaleY = memoryCanvas.height / rect.height;
  const x = (event.clientX - rect.left) * scaleX;
  const y = (event.clientY - rect.top) * scaleY;
  const size = memoryCanvas.width / N;
  const col = Math.floor(x / size);
  const row = Math.floor(y / size);
  if (col < 0 || col >= N || row < 0 || row >= N) return null;
  return row * N + col;
}

memoryCanvas.addEventListener("click", (event) => {
  if (session === null) return;
  const index = memoryCellFromEvent(event);
  if (index === null) return;
  setAuto(false);
  session.set_memory(index, (session.memory_at(index) + 1) % 4);
  render();
});

memoryCanvas.addEventListener("contextmenu", (event) => {
  event.preventDefault();
  if (session === null) return;
  const index = memoryCellFromEvent(event);
  if (index === null) return;
  setAuto(false);
  session.set_memory(index, (session.memory_at(index) + 3) % 4);
  render();
});

btnExplore.addEventListener("click", () => {
  setAuto(false);
  session.reset_explore(0);
  resetVisual();
  render();
  setAuto(true);
});

btnGoal.addEventListener("click", () => {
  setAuto(false);
  session.reset_goal(0);
  resetVisual();
  render();
  setAuto(true);
});

btnStep.addEventListener("click", () => {
  setAuto(false);
  stepOnce();
});

btnAuto.addEventListener("click", () => {
  setAuto(!auto);
});

btnResetMemory.addEventListener("click", () => {
  setAuto(false);
  session.reset_memory(1);
  session.reset_explore(0);
  resetVisual();
  render();
});

btnRestart.addEventListener("click", () => {
  setAuto(false);
  session.restart();
  resetVisual();
  render();
});

presetSelect.addEventListener("change", () => {
  newSession(presetSelect.value);
});

for (const button of viewButtons) {
  button.addEventListener("click", () => setView(button.dataset.view));
}

for (const button of policyButtons) {
  button.addEventListener("click", () => setPolicy(button.dataset.policy));
}

turnToggle.addEventListener("click", () => {
  setTurn(currentTurn === "cw" ? "ccw" : "cw");
});

for (const button of tabButtons) {
  button.addEventListener("click", () => setTab(button.dataset.tab));
}

panelToggle.addEventListener("click", () => {
  document.body.classList.toggle("panel-open");
});

panelClose.addEventListener("click", () => {
  document.body.classList.remove("panel-open");
});

xrayOpacity.addEventListener("input", () => {
  if (isXray()) {
    drawMaze();
    drawCutaway();
  }
});

showMemory.addEventListener("change", render);
speedInput.addEventListener("input", () => {
  if (auto) {
    setAuto(false);
    setAuto(true);
  }
});

async function boot() {
  await init();

  const names = preset_names().split(",");
  for (const name of names) {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = name;
    presetSelect.append(option);
  }
  presetSelect.value = names.includes("video1") ? "video1" : names[0];

  setView("xray");
  setPolicy("historical");
  setTurn("cw");
  setTab("memory");

  seedNote.textContent = `random seed: ${RANDOM_SEED}`;
  newSession(presetSelect.value);
}

boot().catch((error) => {
  console.error(error);
  statStatus.textContent = "WASM failed to load";
  statStatus.style.color = "var(--danger)";
});

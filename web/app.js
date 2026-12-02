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

const presetSelect = document.querySelector("#preset");
const turnSelect = document.querySelector("#turn");
const policySelect = document.querySelector("#policy");
const speedInput = document.querySelector("#speed");
const showMemory = document.querySelector("#show-memory");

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

  const policy = policySelect.value;
  const advanced = policy === "random"
    ? session.step_random()
    : session.step_autopilot();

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
  if (policySelect.value === "random") {
    session.step_random();
  } else {
    session.step_autopilot();
  }
  render();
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

function drawMaze() {
  if (session === null) return;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Board field.
  const boardGradient = ctx.createRadialGradient(310, 280, 40, 310, 310, 430);
  boardGradient.addColorStop(0, "#17140f");
  boardGradient.addColorStop(1, "#0d0b09");
  ctx.fillStyle = boardGradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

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

  drawMaze();
  drawMemoryPanel();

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
}

function newSession(name) {
  setAuto(false);
  session = Session.from_preset(name, 0, 24);
  session.set_turn_clockwise(turnSelect.value === "cw");
  session.set_random_seed(RANDOM_SEED);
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
  if (dir === null) return;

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
  session.reset_explore(0);
  render();
});

btnExplore.addEventListener("click", () => {
  setAuto(false);
  session.reset_explore(0);
  render();
  setAuto(true);
});

btnGoal.addEventListener("click", () => {
  setAuto(false);
  session.reset_goal(0);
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
  render();
});

btnRestart.addEventListener("click", () => {
  setAuto(false);
  session.restart();
  render();
});

presetSelect.addEventListener("change", () => {
  newSession(presetSelect.value);
});

turnSelect.addEventListener("change", () => {
  if (session === null) return;
  session.set_turn_clockwise(turnSelect.value === "cw");
  render();
});

policySelect.addEventListener("change", () => {
  setAuto(false);
  render();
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

  seedNote.textContent = `random seed: ${RANDOM_SEED}`;
  newSession(presetSelect.value);
}

boot().catch((error) => {
  console.error(error);
  statStatus.textContent = "WASM failed to load";
  statStatus.style.color = "var(--danger)";
});

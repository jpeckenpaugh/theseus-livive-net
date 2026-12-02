// The Theseus Workshop (Lab) — a separate, bounded policy workbench.
//
// All decisions come from the Rust `LabSession`. This module only builds the
// controls, advances the session, and draws the board in its own blueprint
// visual language. It never mirrors explore/goal logic and never writes Lab
// results to storage.
//
// Controller shape matches the library controller:
//   const lab = createLabController({ onLeave });
//   lab.show(policy?)  lab.hide()  lab.back()  lab.suspend()
//   lab.setReducedMotion(flag)

import {
  LabSession,
  lab_policy_names,
  lab_policy_label,
  preset_names,
} from "./pkg/theseus_wasm.js";

const N = 5;
const START = 0;
const GOAL = 24;
const LAB_SEED = 0x5eed1ab5;
const AUTO_INTERVAL = 220;

const PRESET_ORDER = ["getty", "trace", "video1", "video2", "video2a"];
const PRESET_LABELS = {
  getty: "Getty",
  trace: "Trace",
  video1: "Film I",
  video2: "Film II",
  video2a: "Film IIa",
};

const FALLBACK_POLICIES = [
  "historical",
  "historical-ccw",
  "random-open",
  "wall-follower-left",
];

const FALLBACK_POLICY_LABELS = {
  historical: "Historical (clockwise)",
  "historical-ccw": "Historical (counterclockwise)",
  "random-open": "Random open exit",
  "wall-follower-left": "Wall follower (left hand)",
};

// Short names fit a cartridge label; the HUD and announcements use the full
// policy label above.
const CART_LABELS = {
  historical: "Relay · CW",
  "historical-ccw": "Relay · CCW",
  "random-open": "Random exit",
  "wall-follower-left": "Wall · left",
};

const DIR_DX = [0, 1, 0, -1];
const DIR_DY = [-1, 0, 1, 0];

export function createLabController({ wasm, onLeave } = {}) {
  const api = wasm || {
    LabSession,
    lab_policy_names,
    lab_policy_label,
    preset_names,
  };

  const screen = document.querySelector('[data-screen="lab"]');
  if (!screen) {
    throw new TypeError("createLabController: the lab screen is missing");
  }

  const board = screen.querySelector("#lab-board");
  const boardCtx = board ? board.getContext("2d") : null;
  const policyBank = screen.querySelector("#lab-policy");
  const mazeLabelEl = screen.querySelector("#lab-maze-label");
  const mazePrev = screen.querySelector("#lab-maze-prev");
  const mazeNext = screen.querySelector("#lab-maze-next");
  const autoBtn = screen.querySelector("#lab-auto");
  const stepBtn = screen.querySelector("#lab-step");
  const restartBtn = screen.querySelector("#lab-restart");
  const live = screen.querySelector("#lab-live");
  const hudPolicy = screen.querySelector("#lab-hud-policy");
  const hudMaze = screen.querySelector("#lab-hud-maze");
  const statSteps = screen.querySelector("#lab-stat-steps");
  const statMoves = screen.querySelector("#lab-stat-moves");
  const statBumps = screen.querySelector("#lab-stat-bumps");
  const statUnique = screen.querySelector("#lab-stat-unique");
  const statStatus = screen.querySelector("#lab-stat-status");
  const panelToggle = screen.querySelector("#lab-panel-toggle");
  const panelClose = screen.querySelector("#lab-panel-close");

  const reduceQuery =
    typeof window !== "undefined" && window.matchMedia
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;

  let session = null;
  let timer = null;
  let auto = false;
  let maze = "video1";
  let policy = "historical";
  let reduceOverride = null;
  let visited = new Set();
  let lastError = null;

  const mazes = readMazes();
  const policies = readPolicies();

  function splitList(value) {
    return String(value || "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }

  function readMazes() {
    let names = [];
    try {
      names = splitList(api.preset_names());
    } catch {
      names = [];
    }
    const ordered = PRESET_ORDER.filter((id) => names.includes(id));
    const list = ordered.length > 0 ? ordered : names.length > 0 ? names : PRESET_ORDER;
    return list;
  }

  function readPolicies() {
    try {
      const names = splitList(api.lab_policy_names());
      if (names.length > 0) return names;
    } catch {
      /* wasm not ready; fall back below */
    }
    return [...FALLBACK_POLICIES];
  }

  function policyLabel(name) {
    try {
      return api.lab_policy_label(name) || name;
    } catch {
      return FALLBACK_POLICY_LABELS[name] || name;
    }
  }

  function cartLabel(name) {
    return CART_LABELS[name] || policyLabel(name);
  }

  function mazeLabel(id) {
    return PRESET_LABELS[id] || id;
  }

  function isReduced() {
    if (reduceOverride !== null) return Boolean(reduceOverride);
    return Boolean(reduceQuery && reduceQuery.matches);
  }

  function announce(message) {
    if (live) live.textContent = message;
  }

  function buildPolicyBank() {
    if (!policyBank) return;
    policyBank.replaceChildren();
    for (const name of policies) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "lab-cart";
      button.dataset.policy = name;
      button.textContent = cartLabel(name);
      button.setAttribute("aria-pressed", String(name === policy));
      button.addEventListener("click", () => changePolicy(name));
      policyBank.append(button);
    }
  }

  function syncPolicyBank() {
    if (!policyBank) return;
    for (const button of policyBank.querySelectorAll("[data-policy]")) {
      button.setAttribute("aria-pressed", String(button.dataset.policy === policy));
    }
  }

  function updateMazeLabel() {
    if (mazeLabelEl) mazeLabelEl.textContent = mazeLabel(maze);
  }

  function buildControls() {
    if (mazes.includes("video1")) maze = "video1";
    else if (mazes.length > 0) maze = mazes[0];

    if (!policies.includes(policy)) {
      policy = policies.includes("historical") ? "historical" : policies[0];
    }

    buildPolicyBank();
    updateMazeLabel();
  }

  function safeFree() {
    if (!session) return;
    try {
      session.free();
    } catch {
      /* already released */
    }
    session = null;
  }

  function clearTimer() {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function createSession() {
    clearTimer();
    auto = false;
    safeFree();
    visited = new Set();
    lastError = null;
    try {
      session = api.LabSession.from_preset(maze, START, GOAL, policy, LAB_SEED);
      visited.add(session.position());
    } catch (error) {
      console.error("[Theseus workshop]", error);
      lastError = error;
      session = null;
    }
    syncAutoButton();
    render();
  }

  function ensureSession() {
    if (!session) createSession();
    return session;
  }

  function statusText() {
    if (!session) return "Unavailable";
    if (session.status() === 1) return "Solved";
    if (auto) return "Running";
    return session.steps() > 0 ? "Paused" : "Ready";
  }

  function syncAutoButton() {
    if (!autoBtn) return;
    autoBtn.textContent = auto ? "Pause" : "Auto";
    autoBtn.setAttribute("aria-pressed", String(auto));
  }

  function updateStats() {
    const solved = Boolean(session && session.status() === 1);
    if (hudPolicy) hudPolicy.textContent = policyLabel(policy);
    if (hudMaze) hudMaze.textContent = mazeLabel(maze);
    if (statSteps) statSteps.textContent = session ? String(session.steps()) : "—";
    if (statMoves) statMoves.textContent = session ? String(session.moves()) : "—";
    if (statBumps) statBumps.textContent = session ? String(session.bumps()) : "—";
    if (statUnique) {
      statUnique.textContent = session ? String(session.unique_cells_visited()) : "—";
    }
    if (statStatus) {
      statStatus.textContent = statusText();
      statStatus.dataset.state = solved ? "solved" : auto ? "running" : "idle";
    }
    syncPolicyBank();
    syncAutoButton();
  }

  function advance() {
    if (!session) return false;
    let advanced = false;
    try {
      advanced = session.tick();
      visited.add(session.position());
    } catch (error) {
      console.error("[Theseus workshop]", error);
      lastError = error;
      auto = false;
      clearTimer();
      safeFree();
      createSession();
      announce("The Lab session was reset after an error.");
      return false;
    }
    render();
    if (session && session.status() === 1) {
      auto = false;
      clearTimer();
      syncAutoButton();
      updateStats();
      announce(
        `Solved in ${session.steps()} steps and ${session.moves()} moves with ${policyLabel(policy)}.`,
      );
      return false;
    }
    return advanced;
  }

  function schedule() {
    timer = null;
    if (!auto || !session) return;
    if (session.status() === 1) {
      auto = false;
      syncAutoButton();
      return;
    }
    advance();
    if (auto && session && session.status() !== 1) {
      timer = setTimeout(schedule, AUTO_INTERVAL);
    }
  }

  function startAuto() {
    if (!session || isReduced() || session.status() === 1) {
      auto = false;
      clearTimer();
      syncAutoButton();
      updateStats();
      if (isReduced()) announce("Reduced motion: use Step to advance the mouse.");
      return;
    }
    auto = true;
    clearTimer();
    syncAutoButton();
    updateStats();
    announce(`Auto run: ${policyLabel(policy)} on ${mazeLabel(maze)}.`);
    timer = setTimeout(schedule, AUTO_INTERVAL);
  }

  function stopAuto() {
    auto = false;
    clearTimer();
    syncAutoButton();
    updateStats();
  }

  function step() {
    stopAuto();
    if (!ensureSession()) {
      announce(
        lastError
          ? "The Lab session could not start."
          : "The Lab session is unavailable.",
      );
      return;
    }
    if (session && session.status() === 1) {
      announce("The goal is already solved. Restart to run again.");
      return;
    }
    advance();
    if (session && session.status() !== 1) {
      const cell = session.position();
      const row = Math.floor(cell / N);
      const col = cell % N;
      announce(`Step ${session.steps()}. Cell (${row},${col}). ${statusText()}.`);
    }
  }

  function restart() {
    const wasAuto = auto;
    stopAuto();
    createSession();
    if (session) {
      announce(
        `Restarted ${policyLabel(policy)} on ${mazeLabel(maze)}. ${
          isReduced() ? "Reduced motion: Step advances one decision." : ""
        }`.trim(),
      );
      if (wasAuto && !isReduced()) startAuto();
    } else {
      announce("Restart failed; the Lab session is unavailable.");
    }
  }

  function changePolicy(name) {
    if (!policies.includes(name) || name === policy) return;
    const wasAuto = auto;
    stopAuto();
    policy = name;
    syncPolicyBank();
    createSession();
    announce(`Cartridge set to ${policyLabel(policy)}.`);
    if (wasAuto && !isReduced()) startAuto();
  }

  function changeMaze(id) {
    if (!mazes.includes(id) || id === maze) return;
    const wasAuto = auto;
    stopAuto();
    maze = id;
    updateMazeLabel();
    createSession();
    announce(`Maze set to ${mazeLabel(maze)} with ${policyLabel(policy)}.`);
    if (wasAuto && !isReduced()) startAuto();
  }

  function cycleMaze(step) {
    if (mazes.length === 0) return;
    const index = mazes.indexOf(maze);
    const next = mazes[(index + step + mazes.length) % mazes.length];
    changeMaze(next);
  }

  function drawCellCenter(index) {
    const pad = 44;
    const size = board ? board.width - pad * 2 : 472;
    const cell = size / N;
    return {
      x: pad + (index % N) * cell + cell / 2,
      y: pad + Math.floor(index / N) * cell + cell / 2,
      cell,
      pad,
      size,
    };
  }

  function drawArrow(g, cx, cy, dir, length, color, width) {
    const dx = DIR_DX[dir];
    const dy = DIR_DY[dir];
    if (dx === undefined) return;
    const x2 = cx + dx * length;
    const y2 = cy + dy * length;
    g.strokeStyle = color;
    g.fillStyle = color;
    g.lineWidth = width;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(cx - dx * length * 0.3, cy - dy * length * 0.3);
    g.lineTo(x2, y2);
    g.stroke();

    const angle = Math.atan2(dy, dx);
    g.beginPath();
    g.moveTo(x2, y2);
    g.lineTo(
      x2 - Math.cos(angle - 0.5) * length * 0.55,
      y2 - Math.sin(angle - 0.5) * length * 0.55,
    );
    g.lineTo(
      x2 - Math.cos(angle + 0.5) * length * 0.55,
      y2 - Math.sin(angle + 0.5) * length * 0.55,
    );
    g.closePath();
    g.fill();
  }

  function headingAngle(dir) {
    return [-Math.PI / 2, 0, Math.PI / 2, Math.PI][dir] ?? 0;
  }

  function drawBoard() {
    const g = boardCtx;
    if (!g || !board) return;

    const w = board.width;
    const h = board.height;
    const pad = 44;
    const size = w - pad * 2;
    const cell = size / N;

    g.clearRect(0, 0, w, h);

    // Blueprint paper.
    g.fillStyle = "#08131d";
    g.fillRect(0, 0, w, h);

    g.strokeStyle = "rgba(137, 202, 235, 0.07)";
    g.lineWidth = 1;
    const minor = size / (N * 4);
    for (let i = 0; i <= N * 4; i += 1) {
      const x = pad + i * minor;
      g.beginPath();
      g.moveTo(x, pad);
      g.lineTo(x, pad + size);
      g.stroke();
      const y = pad + i * minor;
      g.beginPath();
      g.moveTo(pad, y);
      g.lineTo(pad + size, y);
      g.stroke();
    }

    g.strokeStyle = "rgba(159, 220, 255, 0.16)";
    for (let i = 0; i <= N; i += 1) {
      const x = pad + i * cell;
      g.beginPath();
      g.moveTo(x, pad);
      g.lineTo(x, pad + size);
      g.stroke();
      const y = pad + i * cell;
      g.beginPath();
      g.moveTo(pad, y);
      g.lineTo(pad + size, y);
      g.stroke();
    }

    // Drafting frame.
    g.strokeStyle = "rgba(159, 220, 255, 0.32)";
    g.lineWidth = 1.5;
    g.strokeRect(pad - 12, pad - 12, size + 24, size + 24);
    g.strokeStyle = "rgba(159, 220, 255, 0.18)";
    g.strokeRect(pad - 1, pad - 1, size + 2, size + 2);

    if (!session) {
      g.fillStyle = "rgba(159, 220, 255, 0.7)";
      g.font = "11px 'SF Mono', Menlo, monospace";
      g.textAlign = "center";
      g.fillText(
        lastError ? "LAB SESSION UNAVAILABLE" : "WASM CORE OFFLINE",
        w / 2,
        h / 2,
      );
      return;
    }

    const current = session.position();
    const goal = session.goal();
    let memory = null;
    try {
      memory = session.memory();
    } catch {
      memory = null;
    }

    // Visited cells, faintly inked.
    for (const index of visited) {
      const p = drawCellCenter(index);
      g.fillStyle =
        index === current
          ? "rgba(116, 224, 230, 0.16)"
          : "rgba(116, 224, 230, 0.055)";
      g.fillRect(p.x - cell / 2 + 1, p.y - cell / 2 + 1, cell - 2, cell - 2);
    }

    // Relay memory arrows.
    if (memory) {
      for (let i = 0; i < 25; i += 1) {
        const p = drawCellCenter(i);
        const dir = memory[i];
        drawArrow(
          g,
          p.x,
          p.y,
          dir,
          cell * 0.16,
          i === current
            ? "rgba(184, 233, 255, 0.7)"
            : "rgba(137, 202, 235, 0.24)",
          1.4,
        );
      }
    }

    // Goal crosshair.
    const gp = drawCellCenter(goal);
    const goalGlow = g.createRadialGradient(gp.x, gp.y, 1, gp.x, gp.y, cell * 0.62);
    goalGlow.addColorStop(0, "rgba(243, 201, 105, 0.35)");
    goalGlow.addColorStop(1, "rgba(243, 201, 105, 0)");
    g.fillStyle = goalGlow;
    g.beginPath();
    g.arc(gp.x, gp.y, cell * 0.62, 0, Math.PI * 2);
    g.fill();

    g.strokeStyle = "rgba(243, 201, 105, 0.9)";
    g.lineWidth = 1.6;
    g.setLineDash([5, 5]);
    g.beginPath();
    g.arc(gp.x, gp.y, cell * 0.24, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
    g.beginPath();
    g.moveTo(gp.x - cell * 0.32, gp.y);
    g.lineTo(gp.x + cell * 0.32, gp.y);
    g.moveTo(gp.x, gp.y - cell * 0.32);
    g.lineTo(gp.x, gp.y + cell * 0.32);
    g.stroke();

    // Walls.
    g.strokeStyle = "#b9e6ff";
    g.lineWidth = 2.4;
    g.lineCap = "round";
    g.lineJoin = "round";
    for (let i = 0; i < 25; i += 1) {
      const p = drawCellCenter(i);
      const x1 = p.x - cell / 2;
      const y1 = p.y - cell / 2;
      const x2 = x1 + cell;
      const y2 = y1 + cell;
      let walls = 0;
      try {
        walls = session.cell_walls(i);
      } catch {
        walls = 0;
      }
      g.beginPath();
      if (walls & 1) {
        g.moveTo(x1, y1);
        g.lineTo(x2, y1);
      }
      if (walls & 8) {
        g.moveTo(x1, y1);
        g.lineTo(x1, y2);
      }
      if (Math.floor(i / N) === N - 1 && walls & 4) {
        g.moveTo(x1, y2);
        g.lineTo(x2, y2);
      }
      if (i % N === N - 1 && walls & 2) {
        g.moveTo(x2, y1);
        g.lineTo(x2, y2);
      }
      g.stroke();
    }

    // Mouse.
    const mp = drawCellCenter(current);
    g.save();
    g.translate(mp.x, mp.y);
    g.rotate(headingAngle(session.heading()));
    g.shadowColor = "rgba(116, 224, 230, 0.9)";
    g.shadowBlur = 14;
    g.fillStyle = "#e8fbff";
    g.beginPath();
    g.moveTo(cell * 0.28, 0);
    g.lineTo(-cell * 0.18, cell * 0.17);
    g.lineTo(-cell * 0.1, 0);
    g.lineTo(-cell * 0.18, -cell * 0.17);
    g.closePath();
    g.fill();
    g.shadowBlur = 0;
    g.strokeStyle = "rgba(8, 30, 42, 0.8)";
    g.lineWidth = 1.4;
    g.stroke();
    g.restore();

    if (session.status() === 1) {
      g.strokeStyle = "rgba(243, 201, 105, 0.85)";
      g.lineWidth = 2;
      g.beginPath();
      g.arc(gp.x, gp.y, cell * 0.38, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = "rgba(243, 201, 105, 0.95)";
      g.font = "600 11px 'SF Mono', Menlo, monospace";
      g.textAlign = "left";
      g.fillText("SOLVED", pad, pad - 20);
    }

    // Drafting labels.
    g.fillStyle = "rgba(137, 202, 235, 0.4)";
    g.font = "9px 'SF Mono', Menlo, monospace";
    g.textAlign = "center";
    for (let i = 0; i < N; i += 1) {
      g.fillText(String.fromCharCode(65 + i), pad + i * cell + cell / 2, pad - 20);
      g.fillText(String(i + 1), pad - 24, pad + i * cell + cell / 2 + 3);
    }
  }

  function render() {
    updateStats();
    drawBoard();
  }

  function show(policyName) {
    if (!session) {
      buildControls();
      createSession();
    }

    const requested = String(policyName || "").trim();
    if (requested && requested !== policy && policies.includes(requested)) {
      stopAuto();
      policy = requested;
      createSession();
    } else if (session) {
      render();
    }

    if (isReduced()) {
      stopAuto();
      announce("Reduced motion: Auto is off. Use Step to advance one decision.");
    } else if (session && session.status() !== 1) {
      startAuto();
    } else if (!session) {
      announce("The Lab session is unavailable.");
    }
  }

  function closePanel() {
    document.body.classList.remove("panel-open");
  }

  function hide() {
    stopAuto();
    closePanel();
  }

  function suspend() {
    stopAuto();
    closePanel();
  }

  function back() {
    stopAuto();
    closePanel();
    return false;
  }

  function setReducedMotion(value) {
    reduceOverride = Boolean(value);
    if (reduceOverride) stopAuto();
  }

  function destroy() {
    stopAuto();
    closePanel();
    safeFree();
  }

  if (mazePrev) mazePrev.addEventListener("click", () => cycleMaze(-1));
  if (mazeNext) mazeNext.addEventListener("click", () => cycleMaze(1));
  if (autoBtn) {
    autoBtn.addEventListener("click", () => {
      if (auto) stopAuto();
      else startAuto();
    });
  }
  if (stepBtn) stepBtn.addEventListener("click", step);
  if (restartBtn) restartBtn.addEventListener("click", restart);
  if (panelToggle) {
    panelToggle.addEventListener("click", () => document.body.classList.toggle("panel-open"));
  }
  if (panelClose) panelClose.addEventListener("click", closePanel);

  const onReduceChange = () => {
    if (isReduced()) stopAuto();
  };
  if (reduceQuery && typeof reduceQuery.addEventListener === "function") {
    reduceQuery.addEventListener("change", onReduceChange);
  }

  buildControls();
  render();

  return {
    element: screen,
    show,
    hide,
    back,
    suspend,
    setReducedMotion,
    destroy,
  };
}

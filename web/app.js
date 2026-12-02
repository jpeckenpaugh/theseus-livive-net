import init, { Session, preset_names } from "./pkg/theseus_wasm.js";
import { Sound } from "./audio.js?v=2026-12-02.20";
import { Records } from "./records.js?v=2026-12-02.20";
import { installMenuNav, focusFirst } from "./input.js?v=2026-12-02.20";
import { mountLibrary } from "./library.js?v=2026-12-02.20";
import { createLabController } from "./lab.js?v=2026-12-02.20";
import { createPestController } from "./pest.js?v=2026-12-02.20";

const N = 5;
const MARGIN = 45;
const CELL = 106;
const RANDOM_SEED = 12345;
const SETTINGS_KEY = "theseus.settings.v1";

const DIR = ["N", "E", "S", "W"];

const MAZE_META = {
  getty: {
    name: "Getty",
    note: "The archive layout, rebuilt as a 5×5 partition board.",
  },
  trace: {
    name: "Trace",
    note: "A traced plan of the movable walls from the working notes.",
  },
  video1: {
    name: "Film I",
    note: "The first maze seen in the 1952 Bell Labs film.",
  },
  video2: {
    name: "Film II",
    note: "The second filmed layout, with a shifted goal.",
  },
  video2a: {
    name: "Film IIa",
    note: "A variant of the second filmed maze.",
  },
};

/* ── DOM ─────────────────────────────────────────────────── */

const canvas = document.querySelector("#maze");
const ctx = canvas.getContext("2d");
const memoryCanvas = document.querySelector("#memory");
const mctx = memoryCanvas.getContext("2d");
const cutawayCanvas = document.querySelector("#cutaway");
const cctx = cutawayCanvas.getContext("2d");
const attractCanvas = document.querySelector("#attract");
const actx = attractCanvas.getContext("2d");

const screens = Object.fromEntries(
  [...document.querySelectorAll("[data-screen]")].map((section) => [
    section.dataset.screen,
    section,
  ]),
);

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
const runModeLabel = document.querySelector("#run-mode-label");
const runLive = document.querySelector("#run-live");
const seedNote = document.querySelector("#seed-note");

const btnExplore = document.querySelector("#btn-explore");
const btnGoal = document.querySelector("#btn-goal");
const btnStep = document.querySelector("#btn-step");
const btnAuto = document.querySelector("#btn-auto");
const btnResetMemory = document.querySelector("#btn-reset-memory");
const btnRestart = document.querySelector("#btn-restart");
const btnPause = document.querySelector("#btn-pause");

const pauseOverlay = document.querySelector("#pause-overlay");
const pauseSub = document.querySelector("#pause-sub");

const recordsLine = document.querySelector("#records-line");
const watchCards = document.querySelector("#watch-maze-cards");
const playCards = document.querySelector("#play-maze-cards");

const settingSfx = document.querySelector("#set-sfx");
const settingMusic = document.querySelector("#set-music");
const settingCrt = document.querySelector("#set-crt");
const settingReduced = document.querySelector("#set-reduced-motion");

/* ── settings ────────────────────────────────────────────── */

const reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
const DEFAULT_SETTINGS = {
  sfx: true,
  music: false,
  crt: true,
  reducedMotion: reduceQuery.matches,
};

function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

const settings = loadSettings();

function persistSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* private mode */
  }
}

function sfx(name) {
  try {
    Sound.sfx(name);
  } catch (error) {
    console.warn("sfx", error);
  }
}

function ringBell() {
  try {
    Sound.bell();
  } catch (error) {
    console.warn("bell", error);
  }
}

let audioReady = false;

function ensureAudio() {
  if (audioReady) return;
  audioReady = true;
  try {
    Sound.init?.();
    Sound.setSfxEnabled?.(settings.sfx);
    Sound.setMusicEnabled?.(settings.music);
    if (settings.music) Sound.startMusic?.("console");
  } catch (error) {
    console.warn("audio", error);
  }
}

document.addEventListener("pointerdown", ensureAudio, { capture: true, once: true });
document.addEventListener("keydown", ensureAudio, { capture: true, once: true });

/* ── run state ───────────────────────────────────────────── */

const state = {
  screen: "boot",
  mode: "watch",
  maze: "video1",
  policy: "historical",
  paused: false,
  completed: false,
  recorded: false,
  resumeAuto: false,
  resultsTimer: null,
  lastResults: null,
};

let session = null;
let auto = false;
let timer = null;
let currentView = "xray";
let currentPolicy = "historical";
let currentTurn = "cw";
let wasmReady = false;
let mazeIds = [];
let libraryController = null;
let labController = null;
let pestController = null;
let runStats = freshStats();

function freshStats() {
  return { steps: 0, bumps: 0, started: 0 };
}

// Exposed for the browser console and integration tests.
window.theseus = {
  get session() {
    return session;
  },
  get view() {
    return currentView;
  },
  get screen() {
    return state.screen;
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

/* ── router ──────────────────────────────────────────────── */

let lastBackAt = 0;
let disposeNav = null;

function showScreen(name) {
  if (!screens[name]) return;

  if (name !== "title") stopAttract();
  if (state.screen === "library" && name !== "library") {
    libraryController?.suspend?.();
  }
  if (state.screen === "lab" && name !== "lab") {
    labController?.suspend?.();
  }
  if (state.screen === "pest" && name !== "pest") {
    pestController?.suspend?.();
  }

  state.screen = name;
  for (const [key, section] of Object.entries(screens)) {
    const active = key === name;
    section.hidden = !active;
    section.classList.toggle("is-active", active);
    section.setAttribute("aria-hidden", String(!active));
  }
  document.body.dataset.screen = name;

  if (name === "title") {
    refreshRecordsLine();
    startAttract();
  }
  if (name === "watch-setup") {
    updateMazeSelection();
    syncWatchPolicy();
  }
  if (name === "play-setup") {
    updateMazeSelection();
  }
  if (name === "watch-setup" || name === "play-setup") {
    startMazePreviews();
  } else {
    stopMazePreviews();
  }
  if (name === "library") {
    mountLibraryScreen();
  }
  if (name === "lab") {
    if (!isLabHash() || isPestHash()) {
      history.replaceState(null, "", "#lab");
    }
    mountLabScreen();
  }
  if (name === "pest") {
    if (!isPestHash()) {
      history.replaceState(null, "", "#lab/pest");
    }
    mountPestScreen();
  }

  if (name !== "run" && name !== "boot") {
    requestAnimationFrame(() => focusScreen(name));
  }
}

function focusScreen(name) {
  const root = screens[name];
  if (!root) return;
  try {
    focusFirst(root);
  } catch (error) {
    console.warn("focusFirst", error);
  }
  const active = document.activeElement;
  if (!active || !root.contains(active)) {
    const first =
      root.querySelector(".big-btn:not([disabled])") ||
      root.querySelector(".menu-btn:not([disabled])") ||
      root.querySelector(
        "button:not([disabled]), input:not([disabled]), select:not([disabled])",
      );
    first?.focus({ preventScroll: true });
  }
}

function goBack() {
  const now = performance.now();
  if (now - lastBackAt < 180) return;
  lastBackAt = now;

  const screen = state.screen;
  if (screen === "run") {
    if (state.paused) resumeRun();
    else pauseRun();
    return;
  }
  if (screen === "library" && libraryController?.back?.()) {
    sfx("click");
    return;
  }
  if (screen === "lab") {
    sfx("click");
    labController?.hide?.();
    history.replaceState(null, "", location.pathname + location.search);
    showScreen("title");
    return;
  }
  if (screen === "pest") {
    sfx("click");
    pestController?.hide?.();
    history.replaceState(null, "", "#lab");
    showScreen("lab");
    return;
  }
  if (screen === "library" || screen === "settings" || screen === "results" || screen === "about") {
    sfx("click");
    showScreen("title");
    return;
  }
  if (screen === "watch-setup" || screen === "play-setup") {
    sfx("click");
    showScreen("title");
  }
}

function announce(message) {
  if (runLive) runLive.textContent = message;
}

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (state.screen === "boot") return;
  event.preventDefault();
  if (state.screen === "run") {
    if (state.paused) resumeRun();
    else pauseRun();
    return;
  }
  goBack();
});

function installNav() {
  if (disposeNav) return;
  try {
    disposeNav = installMenuNav({
      onBack: goBack,
      isActive: () => state.screen !== "boot" && state.screen !== "run",
    });
  } catch (error) {
    console.warn("installMenuNav", error);
  }
}

/* ── settings chrome ─────────────────────────────────────── */

function applyChrome() {
  document.body.classList.toggle("crt-off", !settings.crt);
  document.body.classList.toggle("reduce-motion", settings.reducedMotion);

  if (settingSfx) settingSfx.checked = settings.sfx;
  if (settingMusic) settingMusic.checked = settings.music;
  if (settingCrt) settingCrt.checked = settings.crt;
  if (settingReduced) settingReduced.checked = settings.reducedMotion;

  try {
    Sound.setSfxEnabled?.(settings.sfx);
    Sound.setMusicEnabled?.(settings.music);
  } catch (error) {
    console.warn("audio settings", error);
  }
}

/* ── records / library ───────────────────────────────────── */

function refreshRecordsLine() {
  if (!recordsLine) return;
  if (!wasmReady) {
    recordsLine.textContent = "WASM CORE OFFLINE";
    return;
  }
  let line = "NO RECORDS YET";
  try {
    line = Records.bestLine?.() || line;
  } catch (error) {
    console.warn("records", error);
  }
  recordsLine.textContent = line;
}

async function mountLibraryScreen() {
  const root = document.querySelector("#library-body");
  if (!root) return;
  root.innerHTML = "";
  try {
    libraryController = await mountLibrary(root, {
      onClose: () => showScreen("title"),
    });
  } catch (error) {
    console.error(error);
    root.innerHTML =
      '<p class="library-stub">The library could not be opened.</p>';
  }
}

function labPolicyFromHash() {
  if (!location.hash.startsWith("#lab/")) return null;
  const raw = location.hash.slice("#lab/".length).split("/")[0];
  if (!raw) return null;
  let name;
  try {
    name = decodeURIComponent(raw);
  } catch {
    name = raw;
  }
  // `#lab/pest` is the Pest Control arena, not a policy cartridge.
  return name === "pest" ? null : name;
}

function isLabHash() {
  return location.hash === "#lab" || location.hash.startsWith("#lab/");
}

function isPestHash() {
  return location.hash === "#lab/pest" || location.hash.startsWith("#lab/pest/");
}

function mountLabScreen() {
  try {
    if (!labController) {
      labController = createLabController({
        onLeave: () => showScreen("title"),
      });
    }
    labController.setReducedMotion(settings.reducedMotion);
    labController.show(labPolicyFromHash());
  } catch (error) {
    console.error("[Theseus workshop]", error);
  }
}

function mountPestScreen() {
  try {
    if (!pestController) {
      pestController = createPestController();
    }
    pestController.setReducedMotion(settings.reducedMotion);
    pestController.show();
  } catch (error) {
    console.error("[Theseus pest]", error);
  }
}

document.querySelector("#open-pest")?.addEventListener("click", () => {
  ensureAudio();
  sfx("select");
  showScreen("pest");
});

/* ── maze cards / setup ──────────────────────────────────── */

function metaFor(id) {
  return MAZE_META[id] || { name: id, note: "Historical maze layout." };
}

let previewRaf = null;
let previewLast = 0;
const previewEntries = new Map();

function clearMazePreviews() {
  stopMazePreviews();
  for (const entry of previewEntries.values()) {
    try {
      entry.session.free();
    } catch {
      /* already gone */
    }
  }
  previewEntries.clear();
}

function ensureMazePreview(id) {
  let entry = previewEntries.get(id);
  if (entry) return entry;
  const session = Session.from_preset(id, 0, 24);
  session.set_turn_clockwise(true);
  session.set_random_seed(RANDOM_SEED);
  for (let i = 0; i < 2; i += 1) session.step_autopilot();
  entry = {
    id,
    session,
    elements: [],
    trail: [session.position()],
    moveFrom: session.position(),
    moveTo: session.position(),
    moveStart: 0,
    stepAt: 0,
    solvedAt: 0,
  };
  previewEntries.set(id, entry);
  return entry;
}

function buildMazeCards() {
  clearMazePreviews();
  const targets = [
    [watchCards, "watch"],
    [playCards, "play"],
  ];
  for (const [container] of targets) {
    if (!container) continue;
    container.innerHTML = "";
    mazeIds.forEach((id, index) => {
      const meta = metaFor(id);
      const card = document.createElement("button");
      card.type = "button";
      card.className = "maze-card";
      card.dataset.maze = id;
      card.setAttribute("aria-pressed", String(id === state.maze));
      card.setAttribute(
        "aria-label",
        `Select ${meta.name}. ${meta.note} ${id}.`,
      );
      card.innerHTML = `
        <span class="maze-preview">
          <canvas class="maze-preview-canvas" width="360" height="210" aria-hidden="true"></canvas>
          <span class="maze-index">${String(index + 1).padStart(2, "0")}</span>
          <span class="maze-live"><i aria-hidden="true"></i>LIVE</span>
          <span class="maze-selected" aria-hidden="true">SELECTED</span>
        </span>
        <span class="maze-copy">
          <span class="maze-name">${meta.name}</span>
          <span class="maze-key">${id}</span>
          <span class="maze-note">${meta.note}</span>
        </span>`;
      const canvas = card.querySelector(".maze-preview-canvas");
      const entry = ensureMazePreview(id);
      entry.elements.push({
        canvas,
        ctx: canvas.getContext("2d"),
      });
      card.addEventListener("click", () => {
        selectMaze(id);
        sfx("select");
      });
      container.append(card);
    });
  }
  updateMazeSelection();
  if (state.screen === "watch-setup" || state.screen === "play-setup") {
    startMazePreviews();
  }
}

function isPreviewScreen() {
  return state.screen === "watch-setup" || state.screen === "play-setup";
}

function startMazePreviews() {
  stopMazePreviews();
  if (!wasmReady || previewEntries.size === 0 || !isPreviewScreen()) return;
  if (settings.reducedMotion) {
    for (const entry of previewEntries.values()) {
      for (const item of entry.elements) {
        if (item.canvas.offsetParent !== null) {
          drawMazePreview(item.ctx, entry, performance.now());
        }
      }
    }
    return;
  }
  previewLast = performance.now();
  previewRaf = requestAnimationFrame(mazePreviewFrame);
}

function stopMazePreviews() {
  if (previewRaf !== null) {
    cancelAnimationFrame(previewRaf);
    previewRaf = null;
  }
}

function resetMazePreview(entry, now) {
  try {
    entry.session.restart();
  } catch {
    /* session was freed */
  }
  entry.trail = [entry.session.position()];
  entry.moveFrom = entry.session.position();
  entry.moveTo = entry.session.position();
  entry.moveStart = 0;
  entry.stepAt = now + 250;
  entry.solvedAt = 0;
}

function mazePreviewFrame(now) {
  previewRaf = null;
  if (!isPreviewScreen()) return;
  const delta = previewLast ? Math.min(100, now - previewLast) : 0;
  previewLast = now;

  for (const entry of previewEntries.values()) {
    const session = entry.session;
    if (session.status() === 1) {
      if (!entry.solvedAt) entry.solvedAt = now;
      if (now - entry.solvedAt > 1350) resetMazePreview(entry, now);
    } else if (now >= entry.stepAt) {
      entry.stepAt = now + 410;
      entry.moveFrom = entry.moveTo;
      const before = session.position();
      session.step_autopilot();
      const after = session.position();
      entry.moveTo = after;
      entry.moveStart = now;
      if (after !== before) {
        entry.trail.push(after);
        if (entry.trail.length > 40) entry.trail.shift();
      }
    }
    for (const item of entry.elements) {
      if (item.canvas.offsetParent !== null) {
        drawMazePreview(item.ctx, entry, now);
      }
    }
  }

  if (delta >= 0) previewRaf = requestAnimationFrame(mazePreviewFrame);
}

function previewCellPoint(index, x0, y0, cell) {
  return {
    x: x0 + (index % N) * cell + cell / 2,
    y: y0 + Math.floor(index / N) * cell + cell / 2,
  };
}

function drawMazePreview(g, entry, now) {
  const w = 360;
  const h = 210;
  const size = 184;
  const cell = size / N;
  const x0 = (w - size) / 2;
  const y0 = (h - size) / 2;
  const session = entry.session;

  g.clearRect(0, 0, w, h);

  const bg = g.createRadialGradient(w / 2, h / 2, 18, w / 2, h / 2, w * 0.7);
  bg.addColorStop(0, "#121a1a");
  bg.addColorStop(1, "#080b0b");
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);

  g.strokeStyle = "rgba(116,224,230,0.06)";
  g.lineWidth = 1;
  for (let i = 0; i <= N; i += 1) {
    g.beginPath();
    g.moveTo(x0 + i * cell, y0);
    g.lineTo(x0 + i * cell, y0 + size);
    g.stroke();
    g.beginPath();
    g.moveTo(x0, y0 + i * cell);
    g.lineTo(x0 + size, y0 + i * cell);
    g.stroke();
  }

  // Faint trail of visited squares.
  if (entry.trail.length > 1) {
    g.strokeStyle = "rgba(116,224,230,0.2)";
    g.lineWidth = 2;
    g.beginPath();
    entry.trail.forEach((index, i) => {
      const p = previewCellPoint(index, x0, y0, cell);
      if (i === 0) g.moveTo(p.x, p.y);
      else g.lineTo(p.x, p.y);
    });
    g.stroke();
  }

  for (let i = 0; i < 25; i += 1) {
    const p = previewCellPoint(i, x0, y0, cell);
    const active = i === session.position();
    g.fillStyle = active
      ? "rgba(116,224,230,0.13)"
      : "rgba(116,224,230,0.025)";
    g.beginPath();
    g.arc(p.x, p.y, cell * 0.13, 0, Math.PI * 2);
    g.fill();
  }

  // A subdued memory layer.
  for (let i = 0; i < 25; i += 1) {
    const p = previewCellPoint(i, x0, y0, cell);
    drawMemoryArrow(
      g,
      p.x,
      p.y,
      session.memory_at(i),
      cell * 0.18,
      "rgba(157,140,255,0.28)",
    );
  }

  const goalIndex = session.goal();
  const gp = previewCellPoint(goalIndex, x0, y0, cell);
  const glow = g.createRadialGradient(gp.x, gp.y, 1, gp.x, gp.y, cell * 0.6);
  glow.addColorStop(0, "rgba(243,201,105,0.55)");
  glow.addColorStop(1, "rgba(243,201,105,0)");
  g.fillStyle = glow;
  g.beginPath();
  g.arc(gp.x, gp.y, cell * 0.6, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = "#f3c969";
  g.lineWidth = 2;
  g.beginPath();
  g.arc(gp.x, gp.y, cell * 0.2, 0, Math.PI * 2);
  g.stroke();

  g.strokeStyle = "#c9a96a";
  g.lineWidth = 2.6;
  g.lineCap = "round";
  g.lineJoin = "round";
  for (let i = 0; i < 25; i += 1) {
    const p = previewCellPoint(i, x0, y0, cell);
    const px = p.x - cell / 2;
    const py = p.y - cell / 2;
    const walls = session.cell_walls(i);
    g.beginPath();
    if (walls & 1) {
      g.moveTo(px, py);
      g.lineTo(px + cell, py);
    }
    if (walls & 8) {
      g.moveTo(px, py);
      g.lineTo(px, py + cell);
    }
    if (Math.floor(i / N) === N - 1 && walls & 4) {
      g.moveTo(px, py + cell);
      g.lineTo(px + cell, py + cell);
    }
    if (i % N === N - 1 && walls & 2) {
      g.moveTo(px + cell, py);
      g.lineTo(px + cell, py + cell);
    }
    g.stroke();
  }

  const from = previewCellPoint(entry.moveFrom, x0, y0, cell);
  const to = previewCellPoint(entry.moveTo, x0, y0, cell);
  const moveT = entry.moveStart
    ? Math.min(1, Math.max(0, (now - entry.moveStart) / 260))
    : 1;
  const mx = from.x + (to.x - from.x) * moveT;
  const my = from.y + (to.y - from.y) * moveT;
  g.save();
  g.translate(mx, my);
  g.rotate(headingAngle(session.heading()));
  g.shadowColor = "rgba(116,224,230,0.9)";
  g.shadowBlur = 10;
  g.fillStyle = "#74e0e6";
  g.beginPath();
  g.moveTo(cell * 0.3, 0);
  g.lineTo(-cell * 0.2, cell * 0.2);
  g.lineTo(-cell * 0.1, 0);
  g.lineTo(-cell * 0.2, -cell * 0.2);
  g.closePath();
  g.fill();
  g.shadowBlur = 0;
  g.restore();

  if (session.status() === 1) {
    g.strokeStyle = "rgba(243,201,105,0.85)";
    g.lineWidth = 3;
    g.beginPath();
    g.arc(gp.x, gp.y, cell * 0.36, 0, Math.PI * 2);
    g.stroke();
  }
}

function selectMaze(id) {
  state.maze = id;
  updateMazeSelection();
  if (presetSelect) presetSelect.value = id;
}

function updateMazeSelection() {
  for (const card of document.querySelectorAll(".maze-card")) {
    card.setAttribute("aria-pressed", String(card.dataset.maze === state.maze));
  }
}

function buildPresetSelect() {
  if (!presetSelect) return;
  presetSelect.innerHTML = "";
  for (const id of mazeIds) {
    const option = document.createElement("option");
    option.value = id;
    option.textContent = metaFor(id).name;
    presetSelect.append(option);
  }
  presetSelect.value = state.maze;
}

function syncWatchPolicy() {
  for (const radio of document.querySelectorAll('input[name="watch-policy"]')) {
    radio.checked = radio.value === state.policy;
  }
}

/* ── attract loop ────────────────────────────────────────── */

let attractSession = null;
let attractRaf = null;
let attractLast = 0;
let attractAccum = 0;
let attractSolvedAt = 0;

function attractPreset() {
  if (mazeIds.includes("video1")) return "video1";
  return mazeIds[0] || "video1";
}

function makeAttractSession() {
  if (attractSession) {
    try {
      attractSession.free();
    } catch {
      /* already gone */
    }
    attractSession = null;
  }
  attractSession = Session.from_preset(attractPreset(), 0, 24);
  attractSession.set_turn_clockwise(true);
  attractSession.set_random_seed(RANDOM_SEED);
  attractSolvedAt = 0;
  for (let i = 0; i < 6; i += 1) {
    if (attractSession.status() !== 1) attractSession.step_autopilot();
  }
}

function startAttract() {
  if (!wasmReady) {
    attractSession = null;
    drawAttract();
    return;
  }
  stopAttract();
  try {
    makeAttractSession();
  } catch (error) {
    console.warn("attract", error);
    attractSession = null;
    drawAttract();
    return;
  }
  if (settings.reducedMotion) {
    drawAttract();
    return;
  }
  attractLast = performance.now();
  attractAccum = 0;
  attractRaf = requestAnimationFrame(attractFrame);
}

function stopAttract() {
  if (attractRaf !== null) {
    cancelAnimationFrame(attractRaf);
    attractRaf = null;
  }
  if (attractSession) {
    try {
      attractSession.free();
    } catch {
      /* already gone */
    }
    attractSession = null;
  }
  attractSolvedAt = 0;
}

function attractFrame(now) {
  attractRaf = null;
  if (state.screen !== "title" || !attractSession) return;

  const delta = attractLast ? Math.min(600, now - attractLast) : 0;
  attractLast = now;
  attractAccum += delta;

  if (attractSession.status() === 1) {
    if (!attractSolvedAt) attractSolvedAt = now;
    if (now - attractSolvedAt > 1700) {
      makeAttractSession();
      attractAccum = 0;
    }
  } else if (attractAccum > 440) {
    attractAccum = 0;
    attractSession.step_autopilot();
  }

  drawAttract();
  attractRaf = requestAnimationFrame(attractFrame);
}

function drawAttract() {
  const w = attractCanvas.width;
  const h = attractCanvas.height;
  const margin = 30;
  const size = Math.min(w, h) - margin * 2;
  const x0 = (w - size) / 2;
  const y0 = (h - size) / 2;
  const cell = size / N;

  actx.clearRect(0, 0, w, h);

  const bg = actx.createRadialGradient(w / 2, h / 2, 30, w / 2, h / 2, w * 0.72);
  bg.addColorStop(0, "#121a1a");
  bg.addColorStop(1, "#080b0b");
  actx.fillStyle = bg;
  actx.fillRect(0, 0, w, h);

  if (!attractSession) {
    actx.fillStyle = "rgba(154,141,123,0.8)";
    actx.font = "10px 'Avenir Next', system-ui, sans-serif";
    actx.textAlign = "center";
    actx.fillText("WASM CORE UNAVAILABLE", w / 2, h / 2);
    return;
  }

  // Service grid under the floor.
  actx.strokeStyle = "rgba(116,224,230,0.07)";
  actx.lineWidth = 1;
  for (let i = 0; i <= N; i += 1) {
    actx.beginPath();
    actx.moveTo(x0 + i * cell, y0);
    actx.lineTo(x0 + i * cell, y0 + size);
    actx.stroke();
    actx.beginPath();
    actx.moveTo(x0, y0 + i * cell);
    actx.lineTo(x0 + size, y0 + i * cell);
    actx.stroke();
  }

  // Reed switches.
  for (let i = 0; i < 25; i += 1) {
    const col = i % N;
    const row = Math.floor(i / N);
    const cx = x0 + col * cell + cell / 2;
    const cy = y0 + row * cell + cell / 2;
    const active = i === attractSession.position();
    actx.fillStyle = active ? "rgba(116,224,230,0.2)" : "rgba(116,224,230,0.03)";
    actx.beginPath();
    actx.arc(cx, cy, cell * 0.14, 0, Math.PI * 2);
    actx.fill();
    actx.fillStyle = active ? "#74e0e6" : "rgba(116,224,230,0.4)";
    actx.beginPath();
    actx.arc(cx, cy, 2.4, 0, Math.PI * 2);
    actx.fill();
  }

  // Memory arrows.
  for (let i = 0; i < 25; i += 1) {
    const col = i % N;
    const row = Math.floor(i / N);
    const cx = x0 + col * cell + cell / 2;
    const cy = y0 + row * cell + cell / 2;
    const current = i === attractSession.position();
    drawMemoryArrow(
      actx,
      cx,
      cy,
      attractSession.memory_at(i),
      cell * 0.26,
      current ? "rgba(201,182,255,0.95)" : "rgba(157,140,255,0.4)",
    );
  }

  // Goal.
  const goalIndex = attractSession.goal();
  const gx = x0 + (goalIndex % N) * cell + cell / 2;
  const gy = y0 + Math.floor(goalIndex / N) * cell + cell / 2;
  const glow = actx.createRadialGradient(gx, gy, 2, gx, gy, cell * 0.58);
  glow.addColorStop(0, "rgba(243,201,105,0.5)");
  glow.addColorStop(1, "rgba(243,201,105,0)");
  actx.fillStyle = glow;
  actx.beginPath();
  actx.arc(gx, gy, cell * 0.58, 0, Math.PI * 2);
  actx.fill();
  actx.strokeStyle = "#f3c969";
  actx.lineWidth = 2.5;
  actx.beginPath();
  actx.arc(gx, gy, cell * 0.22, 0, Math.PI * 2);
  actx.stroke();
  actx.fillStyle = "#f3c969";
  actx.beginPath();
  actx.arc(gx, gy, 3, 0, Math.PI * 2);
  actx.fill();

  // Walls.
  actx.strokeStyle = "#c9a96a";
  actx.lineWidth = 4.5;
  actx.lineCap = "round";
  actx.lineJoin = "round";
  for (let i = 0; i < 25; i += 1) {
    const col = i % N;
    const row = Math.floor(i / N);
    const px = x0 + col * cell;
    const py = y0 + row * cell;
    const walls = attractSession.cell_walls(i);
    actx.beginPath();
    if (walls & 1) {
      actx.moveTo(px, py);
      actx.lineTo(px + cell, py);
    }
    if (walls & 8) {
      actx.moveTo(px, py);
      actx.lineTo(px, py + cell);
    }
    if (row === N - 1 && walls & 4) {
      actx.moveTo(px, py + cell);
      actx.lineTo(px + cell, py + cell);
    }
    if (col === N - 1 && walls & 2) {
      actx.moveTo(px + cell, py);
      actx.lineTo(px + cell, py + cell);
    }
    actx.stroke();
  }

  // Mouse.
  const pos = attractSession.position();
  const mx = x0 + (pos % N) * cell + cell / 2;
  const my = y0 + Math.floor(pos / N) * cell + cell / 2;
  actx.save();
  actx.translate(mx, my);
  actx.rotate(headingAngle(attractSession.heading()));
  actx.shadowColor = "rgba(116,224,230,0.85)";
  actx.shadowBlur = 12;
  actx.fillStyle = "#74e0e6";
  actx.beginPath();
  actx.moveTo(cell * 0.28, 0);
  actx.lineTo(-cell * 0.18, cell * 0.18);
  actx.lineTo(-cell * 0.1, 0);
  actx.lineTo(-cell * 0.18, -cell * 0.18);
  actx.closePath();
  actx.fill();
  actx.shadowBlur = 0;
  actx.restore();

  actx.fillStyle = "rgba(154,141,123,0.65)";
  actx.font = "8px 'SF Mono', Menlo, monospace";
  actx.textAlign = "left";
  actx.fillText(
    `MODE ${attractSession.mode() === 1 ? "GOAL" : "EXPLORE"} · ${attractSession.run_moves()} MOVES`,
    x0,
    y0 + size + 18,
  );
}

/* ── view / policy / turn / tabs ─────────────────────────── */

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
  state.policy = policy;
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

/* ── simulation loop ─────────────────────────────────────── */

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
  const want =
    Boolean(next) &&
    session !== null &&
    session.status() !== 1 &&
    !state.paused &&
    !state.completed;
  auto = want;
  btnAuto.classList.toggle("active", auto);
  btnAuto.setAttribute("aria-pressed", String(auto));
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
  if (auto) schedule();
}

function schedule() {
  if (!auto || session === null || state.paused || state.completed) return;

  if (session.status() === 1) {
    finishSolved();
    return;
  }

  const advanced =
    currentPolicy === "random"
      ? session.step_random()
      : session.step_autopilot();

  noteStep();
  afterStep();
  render();

  if (session.status() === 1) {
    finishSolved();
    return;
  }

  if (!advanced) {
    setAuto(false);
    return;
  }

  timer = setTimeout(schedule, delayFromSpeed());
}

function stepOnce() {
  if (session === null || state.completed) return;
  if (session.status() === 1) return;
  if (currentPolicy === "random") {
    session.step_random();
  } else {
    session.step_autopilot();
  }
  noteStep();
  afterStep();
  render();
  if (session.status() === 1) finishSolved();
}

function noteStep() {
  runStats.steps += 1;
  if (session.last_bumped()) runStats.bumps += 1;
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
  return (
    Math.hypot(target.x - visual.x, target.y - visual.y) < 0.6 &&
    (angleDelta < 0.02 || Math.abs(angleDelta - Math.PI * 2) < 0.02)
  );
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
    auto ||
    !visualSettled() ||
    performance.now() < bumpUntil ||
    performance.now() < goalUntil
  ) {
    ensureXrayLoop();
  }
}

/* ── drawing helpers ─────────────────────────────────────── */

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
      ctx.fillStyle = active
        ? "rgba(183,211,122,0.95)"
        : "rgba(183,211,122,0.24)";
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
    ctx.fillStyle =
      (p.row + p.col) % 2 === 0
        ? "rgba(255,255,255,0.012)"
        : "rgba(0,0,0,0.05)";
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
  const goalGlow = ctx.createRadialGradient(
    goal.cx,
    goal.cy,
    2,
    goal.cx,
    goal.cy,
    34,
  );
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

function updateHud() {
  if (session === null) return;

  const solved = session.status() === 1;
  const modeName = state.mode === "watch" ? "Watch" : "Play";
  const phase = session.mode() === 1 ? "Goal" : "Explore";

  let status = "Ready";
  if (solved) status = "Solved";
  else if (state.paused) status = "Paused";
  else if (state.completed) status = "Ended";
  else if (auto) status = "Running";

  runModeLabel.textContent = modeName;
  statMode.textContent = `${modeName} · ${phase}`;
  statStatus.textContent = status;
  statStatus.style.color = solved
    ? "var(--gold)"
    : state.paused
      ? "var(--brass)"
      : "var(--ink)";

  const index = session.position();
  const row = Math.floor(index / N);
  const col = index % N;
  statCell.textContent = `(${row},${col})`;
  statHeading.textContent = DIR[session.heading()];
  statMoves.textContent = String(session.run_moves());
  statGoal.textContent = `${session.goal_moves()} / 24`;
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

  updateHud();

  if (isXray()) {
    ensureXrayLoop();
  } else if (raf !== null) {
    cancelAnimationFrame(raf);
    raf = null;
  }
}

/* ── sessions and run flow ───────────────────────────────── */

function selectedPresetFor(name) {
  if (mazeIds.includes(name)) return name;
  if (mazeIds.length > 0) return mazeIds[0];
  return name || "video1";
}

function newSession(name) {
  setAuto(false);
  const preset = selectedPresetFor(name);
  if (session) {
    try {
      session.free();
    } catch {
      /* ignore */
    }
    session = null;
  }
  session = Session.from_preset(preset, 0, 24);
  session.set_turn_clockwise(currentTurn === "cw");
  session.set_random_seed(RANDOM_SEED);
  state.maze = preset;
  if (presetSelect) presetSelect.value = preset;
  updateMazeSelection();
  resetVisual();
  render();
}

function beginRun(mode) {
  ensureAudio();
  if (!wasmReady) {
    announce("WASM core offline.");
    if (recordsLine) recordsLine.textContent = "WASM CORE OFFLINE";
    return;
  }
  state.mode = mode;
  state.paused = false;
  state.completed = false;
  state.recorded = false;
  state.resumeAuto = false;
  if (state.resultsTimer !== null) {
    clearTimeout(state.resultsTimer);
    state.resultsTimer = null;
  }
  runStats = freshStats();
  runStats.started = performance.now();
  hidePause();
  closePanel();

  newSession(state.maze);
  setPolicy(state.policy);
  setView(currentView);
  showScreen("run");
  updateHud();

  if (mode === "watch") {
    setAuto(true);
  }
  announce(mode === "watch" ? "Watch run started." : "Play run started.");
  sfx("start");
}

function restartRun() {
  if (session === null) return;
  if (state.resultsTimer !== null) {
    clearTimeout(state.resultsTimer);
    state.resultsTimer = null;
  }
  state.completed = false;
  state.recorded = false;
  state.paused = false;
  state.resumeAuto = false;
  runStats = freshStats();
  runStats.started = performance.now();
  hidePause();
  newSession(state.maze);
  setPolicy(state.policy);
  setView(currentView);
  showScreen("run");
  updateHud();
  if (state.mode === "watch") setAuto(true);
  announce("Run restarted.");
  sfx("start");
}

function pauseRun() {
  if (state.screen !== "run" || state.paused || state.completed) return;
  state.paused = true;
  state.resumeAuto = auto;
  setAuto(false);
  showPause();
  updateHud();
  announce("Run paused.");
  sfx("click");
}

function resumeRun() {
  if (!state.paused) return;
  state.paused = false;
  hidePause();
  updateHud();
  if (state.resumeAuto) setAuto(true);
  announce("Run resumed.");
  sfx("click");
}

function showPause() {
  pauseOverlay.hidden = false;
  pauseSub.textContent =
    state.mode === "watch"
      ? "The relay train is holding the watch run."
      : "The relay train is holding your run.";
  requestAnimationFrame(() => {
    const first = pauseOverlay.querySelector("button");
    first?.focus({ preventScroll: true });
  });
}

function hidePause() {
  if (pauseOverlay) pauseOverlay.hidden = true;
}

function closePanel() {
  document.body.classList.remove("panel-open");
}

function noteResult(solved) {
  if (session === null) return null;

  const entry = {
    maze: state.maze,
    policy: currentPolicy,
    // Records uses the simulation phase ("explore"/"goal") to rank runs.
    mode: session.mode() === 1 ? "goal" : "explore",
    shellMode: state.mode,
    steps: runStats.steps,
    moves: session.run_moves(),
    bumps: runStats.bumps,
    solved,
  };

  if (!state.recorded) {
    state.recorded = true;
    try {
      Records.record(entry);
    } catch (error) {
      console.warn("records", error);
    }
  }

  const result = { ...entry, goalEntries: session.goal_moves() };
  state.lastResults = result;
  return result;
}

function finishSolved() {
  if (state.completed) return;
  state.completed = true;
  setAuto(false);
  ringBell();
  announce("Bell rung. The maze is solved.");
  const result = noteResult(true);
  const delay = settings.reducedMotion ? 200 : 950;
  if (state.resultsTimer !== null) clearTimeout(state.resultsTimer);
  state.resultsTimer = setTimeout(() => {
    state.resultsTimer = null;
    if (state.screen === "run" && state.completed) showResults(result);
  }, delay);
  render();
}

function finishRun() {
  if (state.screen !== "run") return;
  state.paused = false;
  hidePause();
  setAuto(false);
  state.completed = true;
  const result = noteResult(false);
  showResults(result);
  sfx("click");
}

function showResults(result) {
  if (!result) return;

  const solved = result.solved;
  document.querySelector("#results-eyebrow").textContent = solved
    ? "Run complete · bell rung"
    : "Run complete · stopped";
  document.querySelector("#results-title").textContent = solved
    ? "RING THE BELL"
    : "RUN ENDED";

  const mazeName = metaFor(result.maze).name;
  document.querySelector("#results-sub").textContent = solved
    ? `Theseus found the goal in ${result.moves} moves after ${result.steps} decisions.`
    : "The relay train stopped before the goal. The learned memory is preserved until you restart or reset it.";

  const rows = [
    ["Steps", String(result.steps), false],
    ["Moves", String(result.moves), false],
    ["Bumps", String(result.bumps), false],
    ["Goal entries", `${result.goalEntries} / 24`, false],
    ["Maze", mazeName, true],
    [
      "Policy",
      result.policy === "random" ? "Random walker" : "Historical",
      true,
    ],
  ];

  document.querySelector("#results-stats").innerHTML = rows
    .map(
      ([label, value, small]) =>
        `<div><dt>${label}</dt><dd${small ? ' class="small"' : ""}>${value}</dd></div>`,
    )
    .join("");

  showScreen("results");
  refreshRecordsLine();
  announce(
    solved
      ? `Run complete. ${result.moves} moves. Bell rung.`
      : "Run ended before the goal.",
  );
}

function replayRun() {
  beginRun(state.mode);
}

function nextMaze() {
  if (mazeIds.length === 0) {
    showScreen(state.mode === "watch" ? "watch-setup" : "play-setup");
    return;
  }
  const current = mazeIds.indexOf(state.maze);
  state.maze = mazeIds[(current + 1) % mazeIds.length];
  beginRun(state.mode);
}

/* ── canvas interaction ──────────────────────────────────── */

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
  if (session === null || state.completed) return;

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
    sfx("select");
    return;
  }

  stopAndEdit();
  session.toggle_wall(index, dir);
  render();
  sfx("click");
});

canvas.addEventListener("contextmenu", (event) => {
  event.preventDefault();
  if (session === null || state.completed) return;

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
  sfx("goal");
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
  if (session === null || state.completed) return;
  const index = memoryCellFromEvent(event);
  if (index === null) return;
  setAuto(false);
  session.set_memory(index, (session.memory_at(index) + 1) % 4);
  render();
});

memoryCanvas.addEventListener("contextmenu", (event) => {
  event.preventDefault();
  if (session === null || state.completed) return;
  const index = memoryCellFromEvent(event);
  if (index === null) return;
  setAuto(false);
  session.set_memory(index, (session.memory_at(index) + 3) % 4);
  render();
});

/* ── controls ────────────────────────────────────────────── */

btnExplore.addEventListener("click", () => {
  if (session === null) return;
  setAuto(false);
  session.reset_explore(0);
  resetVisual();
  render();
  setAuto(true);
  sfx("start");
});

btnGoal.addEventListener("click", () => {
  if (session === null) return;
  setAuto(false);
  session.reset_goal(0);
  resetVisual();
  render();
  setAuto(true);
  sfx("start");
});

btnStep.addEventListener("click", () => {
  setAuto(false);
  stepOnce();
  sfx("click");
});

btnAuto.addEventListener("click", () => {
  ensureAudio();
  if (state.paused) {
    resumeRun();
    return;
  }
  setAuto(!auto);
  sfx("click");
});

btnResetMemory.addEventListener("click", () => {
  if (session === null) return;
  setAuto(false);
  session.reset_memory(1);
  session.reset_explore(0);
  resetVisual();
  render();
  sfx("click");
});

btnRestart.addEventListener("click", () => {
  restartRun();
  sfx("click");
});

btnPause.addEventListener("click", () => {
  pauseRun();
});

presetSelect.addEventListener("change", () => {
  state.maze = presetSelect.value;
  state.completed = false;
  state.recorded = false;
  runStats = freshStats();
  runStats.started = performance.now();
  newSession(state.maze);
  updateMazeSelection();
  if (state.mode === "watch" && state.screen === "run") setAuto(true);
});

for (const button of viewButtons) {
  button.addEventListener("click", () => {
    setView(button.dataset.view);
    sfx("click");
  });
}

for (const button of policyButtons) {
  button.addEventListener("click", () => {
    setPolicy(button.dataset.policy);
    sfx("select");
  });
}

turnToggle.addEventListener("click", () => {
  setTurn(currentTurn === "cw" ? "ccw" : "cw");
  sfx("click");
});

for (const button of tabButtons) {
  button.addEventListener("click", () => setTab(button.dataset.tab));
}

panelToggle.addEventListener("click", () => {
  document.body.classList.toggle("panel-open");
});

panelClose.addEventListener("click", () => {
  closePanel();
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

/* ── global navigation controls ──────────────────────────── */

for (const button of document.querySelectorAll("[data-nav]")) {
  button.addEventListener("click", () => {
    ensureAudio();
    sfx("click");
    showScreen(button.dataset.nav);
  });
}

for (const button of document.querySelectorAll("[data-back]")) {
  button.addEventListener("click", () => {
    ensureAudio();
    sfx("click");
    goBack();
  });
}

for (const radio of document.querySelectorAll('input[name="watch-policy"]')) {
  radio.addEventListener("change", () => {
    if (!radio.checked) return;
    state.policy = radio.value;
    sfx("select");
  });
}

document.querySelector("#watch-start").addEventListener("click", () => {
  ensureAudio();
  const checked = document.querySelector('input[name="watch-policy"]:checked');
  state.policy = checked ? checked.value : "historical";
  beginRun("watch");
});

document.querySelector("#play-start").addEventListener("click", () => {
  ensureAudio();
  beginRun("play");
});

/* pause overlay */
document.querySelector("#pause-resume").addEventListener("click", resumeRun);
document.querySelector("#pause-restart").addEventListener("click", () => {
  sfx("click");
  restartRun();
});
document.querySelector("#pause-finish").addEventListener("click", finishRun);
document.querySelector("#pause-library").addEventListener("click", () => {
  sfx("click");
  state.paused = false;
  hidePause();
  showScreen("library");
});
document.querySelector("#pause-settings").addEventListener("click", () => {
  sfx("click");
  state.paused = false;
  hidePause();
  showScreen("settings");
});
document.querySelector("#pause-title").addEventListener("click", () => {
  sfx("click");
  state.paused = false;
  hidePause();
  showScreen("title");
});

/* results */
document.querySelector("#results-replay").addEventListener("click", () => {
  ensureAudio();
  replayRun();
});
document.querySelector("#results-next").addEventListener("click", () => {
  sfx("click");
  nextMaze();
});
document.querySelector("#results-library").addEventListener("click", () => {
  sfx("click");
  showScreen("library");
});
document.querySelector("#results-title-btn").addEventListener("click", () => {
  sfx("click");
  showScreen("title");
});

/* library */
document.querySelector("#library-back").addEventListener("click", () => {
  sfx("click");
  showScreen("title");
});

/* settings */
settingSfx.addEventListener("change", () => {
  ensureAudio();
  settings.sfx = settingSfx.checked;
  persistSettings();
  try {
    Sound.setSfxEnabled?.(settings.sfx);
  } catch (error) {
    console.warn(error);
  }
  if (settings.sfx) sfx("click");
});

settingMusic.addEventListener("change", () => {
  ensureAudio();
  settings.music = settingMusic.checked;
  persistSettings();
  try {
    Sound.setMusicEnabled?.(settings.music);
    if (settings.music) Sound.startMusic?.("console");
    else Sound.stopMusic?.();
  } catch (error) {
    console.warn(error);
  }
});

settingCrt.addEventListener("change", () => {
  settings.crt = settingCrt.checked;
  persistSettings();
  applyChrome();
  sfx("click");
});

settingReduced.addEventListener("change", () => {
  settings.reducedMotion = settingReduced.checked;
  persistSettings();
  applyChrome();
  labController?.setReducedMotion?.(settings.reducedMotion);
  pestController?.setReducedMotion?.(settings.reducedMotion);
  if (state.screen === "title") startAttract();
  sfx("click");
});

/* ── boot ────────────────────────────────────────────────── */

const BOOT_LINES = [
  ["RELAY CHECK", "PASS"],
  ["25 CELLS · 50 MEMORY RELAYS", "PASS"],
  ["CARRIAGE", "PASS"],
  ["REED MATRIX", "PASS"],
  ["WASM CORE", "LOADING"],
  ["READY", ""],
];

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function addBootLine(label, value, kind) {
  const log = document.querySelector("#boot-log");
  const line = document.createElement("div");
  line.className = "boot-line";
  if (kind === "done") line.classList.add("done");
  if (kind === "fault") line.classList.add("fault");
  const labelEl = document.createElement("span");
  labelEl.className = "boot-label";
  labelEl.textContent = label;
  const dots = document.createElement("span");
  dots.className = "boot-dots";
  const valueEl = document.createElement("span");
  valueEl.className = "boot-value";
  valueEl.textContent = value;
  line.append(labelEl, dots, valueEl);
  log.append(line);
}

async function bootSequence() {
  showScreen("boot");

  let skipped = false;
  const skip = () => {
    skipped = true;
  };
  const onKey = (event) => {
    if (event.key === "Enter" || event.key === " " || event.key === "Escape") {
      if (!skipped) event.preventDefault();
      skip();
    }
  };

  screens.boot.addEventListener("click", skip);
  window.addEventListener("keydown", onKey);

  const log = document.querySelector("#boot-log");
  log.textContent = "";

  let wasmOk = false;
  const initPromise = init()
    .then(() => {
      wasmOk = true;
      return true;
    })
    .catch((error) => {
      console.error(error);
      return false;
    });

  for (const [label, value] of BOOT_LINES) {
    if (!skipped && !settings.reducedMotion) await wait(190);

    if (label === "WASM CORE") {
      const ok = await initPromise;
      wasmOk = Boolean(ok);
      addBootLine(label, wasmOk ? "PASS" : "FAULT", wasmOk ? "done" : "fault");
      continue;
    }

    if (label === "READY") {
      if (wasmOk) {
        if (!skipped && !settings.reducedMotion) await wait(340);
        addBootLine(label, "READY", "done");
      } else {
        addBootLine(label, "OFFLINE", "fault");
      }
      continue;
    }

    addBootLine(label, value);
  }

  screens.boot.removeEventListener("click", skip);
  window.removeEventListener("keydown", onKey);

  wasmReady = wasmOk;

  if (wasmOk) {
    afterWasmReady();
  } else {
    installNav();
    refreshRecordsLine();
    recordsLine.textContent = "WASM CORE OFFLINE";
  }

  if (!wasmOk && !settings.reducedMotion) await wait(1100);
  if (location.hash.startsWith("#library/")) showScreen("library");
  else if (isPestHash()) showScreen("pest");
  else if (isLabHash()) showScreen("lab");
  else showScreen("title");
}

function afterWasmReady() {
  const names = preset_names()
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean);

  const ordered = ["getty", "trace", "video1", "video2", "video2a"].filter(
    (id) => names.includes(id),
  );
  mazeIds = ordered.length > 0 ? ordered : names;
  if (mazeIds.length === 0) mazeIds = ["video1"];

  if (!mazeIds.includes(state.maze)) {
    state.maze = mazeIds.includes("video1") ? "video1" : mazeIds[0];
  }

  buildPresetSelect();
  buildMazeCards();

  if (session) {
    try {
      session.free();
    } catch {
      /* ignore */
    }
    session = null;
  }

  setView("xray");
  setPolicy("historical");
  setTurn("cw");
  setTab("memory");
  seedNote.textContent = `random seed: ${RANDOM_SEED}`;

  try {
    newSession(state.maze);
  } catch (error) {
    console.error(error);
    wasmReady = false;
    recordsLine.textContent = "WASM CORE FAULT";
  }

  applyChrome();
  installNav();
  refreshRecordsLine();
}

/* ── go ──────────────────────────────────────────────────── */

window.addEventListener("hashchange", () => {
  if (location.hash.startsWith("#library/") && state.screen !== "library") {
    showScreen("library");
    return;
  }
  if (isPestHash()) {
    if (state.screen === "pest") {
      pestController?.show?.();
    } else {
      showScreen("pest");
    }
    return;
  }
  if (isLabHash()) {
    if (state.screen === "lab") {
      labController?.show?.(labPolicyFromHash());
    } else {
      showScreen("lab");
    }
  }
});

applyChrome();
bootSequence().catch((error) => {
  console.error(error);
  recordsLine.textContent = "BOOT FAULT";
  showScreen("title");
});

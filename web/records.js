// Theseus run records.
//
// Stored under `theseus.records.v1`. Everything is best-effort: private mode,
// disabled storage, corrupt JSON, or a partial shape all fall back to safe
// defaults (and an in-memory copy for the current page session).

const KEY = "theseus.records.v1";
const MAX_SOLVED = 512;

let memoryFallback = null;

function defaults() {
  return {
    runs: 0,
    solved: [],
    bestLearned: null,
    bestExplore: null,
    last: null,
  };
}

function clone(value) {
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return value;
  }
}

function toCount(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return 0;
  return Math.floor(number);
}

function toSteps(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return null;
  return Math.floor(number);
}

function asString(value, fallback = "") {
  return typeof value === "string" ? value : fallback;
}

function normalizeBest(raw) {
  if (!raw || typeof raw !== "object") return null;

  const steps = toSteps(raw.steps);
  if (steps === null) return null;

  return {
    maze: asString(raw.maze),
    steps,
    moves: toCount(raw.moves),
    bumps: toCount(raw.bumps),
    policy: typeof raw.policy === "string" ? raw.policy : null,
    mode: typeof raw.mode === "string" ? raw.mode : null,
    at: typeof raw.at === "number" && Number.isFinite(raw.at) ? raw.at : null,
  };
}

function normalizeLast(raw) {
  if (!raw || typeof raw !== "object") return null;

  const steps = toSteps(raw.steps);
  return {
    maze: asString(raw.maze),
    policy: typeof raw.policy === "string" ? raw.policy : null,
    mode: typeof raw.mode === "string" ? raw.mode : null,
    steps: steps === null ? 0 : steps,
    moves: toCount(raw.moves),
    bumps: toCount(raw.bumps),
    solved: Boolean(raw.solved),
    at: typeof raw.at === "number" && Number.isFinite(raw.at) ? raw.at : null,
  };
}

function normalizeSummary(raw) {
  const summary = defaults();
  if (!raw || typeof raw !== "object") return summary;

  summary.runs = toCount(raw.runs);

  if (Array.isArray(raw.solved)) {
    const seen = new Set();
    for (const id of raw.solved) {
      if (typeof id !== "string" || seen.has(id)) continue;
      seen.add(id);
      summary.solved.push(id);
      if (summary.solved.length >= MAX_SOLVED) break;
    }
  }

  summary.bestLearned = normalizeBest(raw.bestLearned);
  summary.bestExplore = normalizeBest(raw.bestExplore);
  summary.last = normalizeLast(raw.last);

  return summary;
}

function readRaw() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw === null) return null;
    return JSON.parse(raw);
  } catch {
    // Storage unavailable or corrupt: reuse the in-memory copy if we have one.
    return memoryFallback ? clone(memoryFallback) : null;
  }
}

function writeRaw(summary) {
  memoryFallback = clone(summary);
  try {
    localStorage.setItem(KEY, JSON.stringify(summary));
  } catch {
    // Keep the in-memory fallback for this page session.
  }
}

function sanitizeEntry(entry) {
  const source = entry && typeof entry === "object" ? entry : {};
  const moves = toCount(source.moves);
  const steps = toSteps(source.steps);

  return {
    maze: asString(source.maze),
    policy: typeof source.policy === "string" ? source.policy : null,
    mode: typeof source.mode === "string" ? source.mode : null,
    steps: steps === null ? moves : steps,
    moves,
    bumps: toCount(source.bumps),
    solved: Boolean(source.solved),
  };
}

function prettyMaze(value) {
  const maze = asString(value).trim();
  if (!maze) return "";
  return maze.replace(/[_-]+/g, " ").toUpperCase();
}

function bestLineFor(label, best) {
  if (!best) return null;
  const parts = [label, `${best.steps} STEPS`];
  const maze = prettyMaze(best.maze);
  if (maze) parts.push(maze);
  return parts.join(" · ");
}

export const Records = {
  load() {
    return normalizeSummary(readRaw());
  },

  record(entry) {
    const summary = Records.load();
    const run = sanitizeEntry(entry);
    const at = Date.now();

    summary.runs += 1;

    if (run.solved && run.maze && !summary.solved.includes(run.maze)) {
      if (summary.solved.length < MAX_SOLVED) summary.solved.push(run.maze);
    }

    const candidate = {
      maze: run.maze,
      steps: run.steps,
      moves: run.moves,
      bumps: run.bumps,
      policy: run.policy,
      mode: run.mode,
      at,
    };

    const learnedMode = run.mode === "goal" || run.mode === "learned";
    if (run.solved && run.policy === "historical" && learnedMode) {
      if (!summary.bestLearned || run.steps < summary.bestLearned.steps) {
        summary.bestLearned = candidate;
      }
    }

    if (run.solved && run.mode === "explore") {
      if (!summary.bestExplore || run.steps < summary.bestExplore.steps) {
        summary.bestExplore = candidate;
      }
    }

    summary.last = { ...run, at };

    writeRaw(summary);
    return clone(summary);
  },

  bestLine() {
    const summary = Records.load();

    const learned = bestLineFor("BEST LEARNED RUN", summary.bestLearned);
    if (learned) return learned;

    const explore = bestLineFor("BEST EXPLORE RUN", summary.bestExplore);
    if (explore) return explore;

    return "NO RECORDS YET";
  },

  reset() {
    memoryFallback = null;
    try {
      localStorage.removeItem(KEY);
    } catch {
      // Nothing else to clear.
    }
  },
};

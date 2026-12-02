// Theseus sound system.
//
// Pure WebAudio. No assets, no network, no timers for one-shot effects.
// The AudioContext is created lazily on the first user gesture (init / sfx /
// startMusic) and every entry point degrades to a silent no-op when WebAudio is
// unavailable or blocked.

const SFX_KEY = "theseus.sfx";
const MUSIC_KEY = "theseus.music";

const MASTER_VOLUME = 0.3;
const MUSIC_BUS_VOLUME = 0.55;
const MUSIC_LOOKAHEAD = 0.5;
const MUSIC_TICK_MS = 160;

const TRACKS = {
  title: {
    root: 45,
    notes: [0, 7, 12, 7, 3, 10, 15, 10],
    step: 0.62,
    dur: 0.72,
    gain: 0.13,
    wave: "sine",
    filter: 760,
  },
  run: {
    root: 50,
    notes: [0, 7, 12, 7, 3, 5, 10, 7],
    step: 0.42,
    dur: 0.5,
    gain: 0.1,
    wave: "triangle",
    filter: 900,
  },
  library: {
    root: 41,
    notes: [0, 5, 12, 7, 3, 8, 15, 8],
    step: 0.68,
    dur: 0.82,
    gain: 0.12,
    wave: "sine",
    filter: 700,
  },
  settings: {
    root: 48,
    notes: [0, 7, 12, 19, 12, 7, 0, 7],
    step: 0.75,
    dur: 0.9,
    gain: 0.11,
    wave: "sine",
    filter: 680,
  },
  result: {
    root: 43,
    notes: [0, 7, 12, 16, 12, 7, 3, 10],
    step: 0.5,
    dur: 0.62,
    gain: 0.12,
    wave: "triangle",
    filter: 800,
  },
};

function readPref(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return raw !== "0" && raw !== "false";
  } catch {
    return fallback;
  }
}

function writePref(key, value) {
  try {
    localStorage.setItem(key, value ? "1" : "0");
  } catch {
    // Private mode / storage disabled: preferences stay in-memory only.
  }
}

let sfxEnabled = readPref(SFX_KEY, true);
let musicEnabled = readPref(MUSIC_KEY, false);

let ctx = null;
let master = null;
let sfxBus = null;
let musicBus = null;
let noiseBuffer = null;

let musicTimer = null;
let musicRequested = null;
let musicTrack = null;
let musicStep = 0;
let musicNextTime = 0;

function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function ensureContext() {
  if (ctx) return ctx;

  const Ctor = typeof window !== "undefined"
    ? (window.AudioContext || window.webkitAudioContext)
    : null;
  if (!Ctor) return null;

  try {
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = MASTER_VOLUME;
    master.connect(ctx.destination);

    sfxBus = ctx.createGain();
    sfxBus.gain.value = 0.9;
    sfxBus.connect(master);

    musicBus = ctx.createGain();
    musicBus.gain.value = 0.0001;
    musicBus.connect(master);
  } catch {
    ctx = null;
    master = null;
    sfxBus = null;
    musicBus = null;
  }

  return ctx;
}

function resumeContext() {
  const c = ensureContext();
  if (!c) return null;
  if (c.state === "suspended") {
    // Browsers only allow this from a gesture; ignore failures.
    c.resume().catch(() => {});
  }
  return c;
}

function getNoiseBuffer() {
  if (!ctx) return null;
  if (noiseBuffer) return noiseBuffer;

  const length = Math.max(1, Math.floor(ctx.sampleRate * 0.4));
  noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    // A little low-passed so noise bursts sound mechanical, not hissy.
    last = (last + 0.03 * white) / 1.03;
    data[i] = last * 3.2;
  }
  return noiseBuffer;
}

function tone(freq, when, opts = {}) {
  if (!ctx || !sfxBus) return;

  const {
    type = "sine",
    dur = 0.14,
    gain = 0.16,
    slideTo = null,
    attack = 0.004,
    filter = 0,
  } = opts;

  const osc = ctx.createOscillator();
  const amp = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, freq), when);
  if (slideTo !== null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), when + dur);
  }

  amp.gain.setValueAtTime(0.0001, when);
  amp.gain.exponentialRampToValueAtTime(Math.max(0.0001, gain), when + attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, when + dur);

  let tail = osc;
  if (filter > 0) {
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.setValueAtTime(filter, when);
    osc.connect(lowpass);
    tail = lowpass;
  }

  tail.connect(amp);
  amp.connect(sfxBus);

  osc.start(when);
  osc.stop(when + dur + 0.04);
}

function noiseBurst(when, opts = {}) {
  if (!ctx || !sfxBus) return;
  const buffer = getNoiseBuffer();
  if (!buffer) return;

  const {
    dur = 0.08,
    gain = 0.18,
    freq = 1800,
    q = 0.8,
    type = "bandpass",
    slideTo = null,
  } = opts;

  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(Math.max(20, freq), when);
  filter.Q.value = q;
  if (slideTo !== null) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), when + dur);
  }

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, when);
  amp.gain.exponentialRampToValueAtTime(Math.max(0.0001, gain), when + 0.004);
  amp.gain.exponentialRampToValueAtTime(0.0001, when + dur);

  src.connect(filter);
  filter.connect(amp);
  amp.connect(sfxBus);

  src.start(when);
  src.stop(when + dur + 0.03);
}

function playBell(when) {
  if (!ctx || !sfxBus) return;

  // Inharmonic-ish bell partials, quietly voiced so the goal never stings.
  const partials = [
    { freq: 659.25, gain: 0.14, dur: 1.6 },
    { freq: 987.77, gain: 0.04, dur: 1.35 },
    { freq: 1318.5, gain: 0.045, dur: 1.15 },
    { freq: 1977.75, gain: 0.018, dur: 0.85 },
  ];

  for (const partial of partials) {
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(partial.freq, when);

    amp.gain.setValueAtTime(0.0001, when);
    amp.gain.exponentialRampToValueAtTime(partial.gain, when + 0.008);
    amp.gain.exponentialRampToValueAtTime(0.0001, when + partial.dur);

    osc.connect(amp);
    amp.connect(sfxBus);

    osc.start(when);
    osc.stop(when + partial.dur + 0.05);
  }

  // A soft strike transient rounds off the attack.
  noiseBurst(when, { dur: 0.03, gain: 0.035, freq: 3200, type: "highpass" });
}

function playSfx(name) {
  if (!sfxEnabled) return;
  const c = resumeContext();
  if (!c) return;

  const t = c.currentTime + 0.004;

  switch (name) {
    case "select":
      tone(520, t, { type: "sine", dur: 0.07, gain: 0.12 });
      tone(780, t + 0.055, { type: "sine", dur: 0.1, gain: 0.1 });
      break;

    case "start":
      tone(140, t, { type: "sine", dur: 0.16, gain: 0.22, slideTo: 92 });
      tone(320, t + 0.02, { type: "triangle", dur: 0.12, gain: 0.08 });
      noiseBurst(t, { dur: 0.06, gain: 0.07, freq: 700, type: "lowpass" });
      break;

    case "bump":
      noiseBurst(t, { dur: 0.07, gain: 0.2, freq: 260, type: "lowpass" });
      tone(110, t, { type: "square", dur: 0.09, gain: 0.11, slideTo: 68 });
      break;

    case "error":
      tone(330, t, { type: "triangle", dur: 0.12, gain: 0.12 });
      tone(220, t + 0.12, { type: "triangle", dur: 0.18, gain: 0.11 });
      break;

    case "goal": {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, index) => {
        tone(freq, t + index * 0.075, {
          type: "sine",
          dur: 0.34,
          gain: 0.11,
        });
      });
      tone(261.63, t, { type: "sine", dur: 0.55, gain: 0.07 });
      break;
    }

    case "bell":
      playBell(t);
      break;

    case "pause":
      tone(440, t, { type: "sine", dur: 0.1, gain: 0.1 });
      tone(330, t + 0.1, { type: "sine", dur: 0.16, gain: 0.09 });
      break;

    case "click":
    default:
      noiseBurst(t, { dur: 0.03, gain: 0.11, freq: 2600, type: "highpass" });
      tone(1600, t, { type: "square", dur: 0.024, gain: 0.045 });
      break;
  }
}

function clearMusicTimer() {
  if (musicTimer !== null) {
    clearTimeout(musicTimer);
    musicTimer = null;
  }
}

function rampMusicBus(value, seconds) {
  if (!ctx || !musicBus) return;
  const now = ctx.currentTime;
  const target = Math.max(0.0001, value);
  try {
    musicBus.gain.cancelScheduledValues(now);
    musicBus.gain.setValueAtTime(Math.max(0.0001, musicBus.gain.value), now);
    musicBus.gain.exponentialRampToValueAtTime(target, now + seconds);
  } catch {
    musicBus.gain.value = target;
  }
}

function playMusicNote(cfg, index, when) {
  if (!ctx || !musicBus) return;

  const offset = cfg.notes[index % cfg.notes.length];
  const freq = midiToFreq(cfg.root + offset);
  const dur = cfg.dur;
  const gain = cfg.gain;

  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  const lowpass = ctx.createBiquadFilter();

  osc.type = cfg.wave;
  osc.frequency.setValueAtTime(freq, when);

  lowpass.type = "lowpass";
  lowpass.frequency.setValueAtTime(cfg.filter, when);

  amp.gain.setValueAtTime(0.0001, when);
  amp.gain.exponentialRampToValueAtTime(gain, when + 0.03);
  amp.gain.exponentialRampToValueAtTime(0.0001, when + dur);

  osc.connect(lowpass);
  lowpass.connect(amp);
  amp.connect(musicBus);

  osc.start(when);
  osc.stop(when + dur + 0.05);
}

function scheduleMusic() {
  if (!ctx || !musicTrack || !musicEnabled) {
    musicTimer = null;
    return;
  }

  const cfg = TRACKS[musicTrack] || TRACKS.title;
  const until = ctx.currentTime + MUSIC_LOOKAHEAD;

  // If the tab was backgrounded, drop stale notes rather than firing a burst.
  if (musicNextTime < ctx.currentTime - 0.25) {
    musicNextTime = ctx.currentTime + 0.05;
  }

  let guard = 0;
  while (musicNextTime < until && guard < 32) {
    playMusicNote(cfg, musicStep, musicNextTime);
    musicStep = (musicStep + 1) % cfg.notes.length;
    musicNextTime += cfg.step;
    guard += 1;
  }

  musicTimer = setTimeout(scheduleMusic, MUSIC_TICK_MS);
}

function stopScheduler() {
  clearMusicTimer();
  musicTrack = null;
  musicStep = 0;
}

function silenceMusic(fade = 0.18) {
  if (ctx && musicBus) {
    rampMusicBus(0.0001, fade);
  }
}

export const Sound = {
  init() {
    const c = ensureContext();
    if (!c) return;
    resumeContext();

    if (musicEnabled) {
      const track = musicRequested || musicTrack;
      if (track) Sound.startMusic(track);
    }
  },

  sfx(name) {
    playSfx(name);
  },

  bell() {
    if (!sfxEnabled) return;
    const c = resumeContext();
    if (!c) return;
    playBell(c.currentTime + 0.004);
  },

  setSfxEnabled(enabled) {
    sfxEnabled = Boolean(enabled);
    writePref(SFX_KEY, sfxEnabled);
  },

  setMusicEnabled(enabled) {
    musicEnabled = Boolean(enabled);
    writePref(MUSIC_KEY, musicEnabled);

    if (!musicEnabled) {
      stopScheduler();
      silenceMusic();
      return;
    }

    if (musicRequested) {
      Sound.startMusic(musicRequested);
    }
  },

  isSfxEnabled() {
    return sfxEnabled;
  },

  isMusicEnabled() {
    return musicEnabled;
  },

  startMusic(track) {
    const name = Object.prototype.hasOwnProperty.call(TRACKS, track) ? track : "title";
    musicRequested = name;

    if (!musicEnabled) return;
    const c = resumeContext();
    if (!c) return;

    // Restarting the same track should not double-schedule.
    if (musicTrack === name && musicTimer !== null) return;

    stopScheduler();
    musicTrack = name;
    musicStep = 0;
    musicNextTime = c.currentTime + 0.12;

    rampMusicBus(MUSIC_BUS_VOLUME, 0.5);
    scheduleMusic();
  },

  stopMusic() {
    musicRequested = null;
    stopScheduler();
    silenceMusic();
  },
};

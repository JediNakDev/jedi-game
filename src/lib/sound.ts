// Sound effects, synthesized with the Web Audio API so there are no audio
// files to load. Browsers only allow audio after the player interacts with
// the page; until then (and while muted) play() does nothing.

export type Sound =
  | "tap"
  | "erase"
  | "submit"
  | "error"
  | "join"
  | "start"
  | "tick"
  | "markG"
  | "markY"
  | "markR"
  | "win"
  | "lose"
  | "move"
  | "capture"
  | "check"
  | "castle"
  | "draw"
  | "jump"
  | "crash"
  | "milestone"
  | "roll"
  | "pin"
  | "strike";

const STORAGE_KEY = "sound";
const CHANGE_EVENT = "soundchange";

let ctx: AudioContext | null = null;

export function audio() {
  if (typeof window === "undefined") return null;
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

export function isMuted() {
  try {
    return localStorage.getItem(STORAGE_KEY) === "off";
  } catch {
    return false;
  }
}

export function setMuted(muted: boolean) {
  try {
    if (muted) localStorage.setItem(STORAGE_KEY, "off");
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage blocked: the choice lasts until the page reloads.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function subscribeMuted(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => window.removeEventListener(CHANGE_EVENT, onChange);
}

/** One enveloped oscillator note, `at` seconds from now. */
function note(
  ac: AudioContext,
  freq: number,
  { at = 0, length = 0.12, type = "sine", volume = 0.18, slideTo }: {
    at?: number;
    length?: number;
    type?: OscillatorType;
    volume?: number;
    slideTo?: number;
  } = {},
) {
  const start = ac.currentTime + at;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + length);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(gain).connect(ac.destination);
  osc.start(start);
  osc.stop(start + length + 0.02);
}

const recipes: Record<Sound, (ac: AudioContext, at: number) => void> = {
  tap: (ac, at) => note(ac, 660 + Math.random() * 80, { at, length: 0.05, type: "triangle", volume: 0.12 }),
  erase: (ac, at) => note(ac, 420, { at, length: 0.07, type: "triangle", volume: 0.1, slideTo: 300 }),
  submit: (ac, at) => {
    note(ac, 523, { at, length: 0.09, type: "triangle" });
    note(ac, 784, { at: at + 0.07, length: 0.14, type: "triangle" });
  },
  error: (ac, at) => {
    note(ac, 180, { at, length: 0.09, type: "square", volume: 0.07 });
    note(ac, 150, { at: at + 0.1, length: 0.14, type: "square", volume: 0.07 });
  },
  join: (ac, at) => {
    note(ac, 587, { at, length: 0.12 });
    note(ac, 880, { at: at + 0.1, length: 0.2 });
  },
  start: (ac, at) => {
    [392, 523, 659, 784].forEach((f, i) => note(ac, f, { at: at + i * 0.08, length: 0.16, type: "triangle" }));
  },
  tick: (ac, at) => note(ac, 1200, { at, length: 0.03, type: "square", volume: 0.05 }),
  markG: (ac, at) => note(ac, 988, { at, length: 0.16, volume: 0.16 }),
  markY: (ac, at) => note(ac, 740, { at, length: 0.13, type: "triangle", volume: 0.14 }),
  markR: (ac, at) => note(ac, 220, { at, length: 0.1, type: "triangle", volume: 0.12, slideTo: 170 }),
  win: (ac, at) => {
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) =>
      note(ac, f, { at: at + i * 0.09, length: i === 5 ? 0.5 : 0.14, type: "triangle", volume: 0.16 }),
    );
  },
  move: (ac, at) => {
    knock(ac, at, { freq: 700 + Math.random() * 120 });
    note(ac, 196, { at, length: 0.06, type: "sine", volume: 0.12 });
  },
  capture: (ac, at) => {
    knock(ac, at, { freq: 1300, volume: 0.6 });
    knock(ac, at + 0.045, { freq: 650, volume: 0.45 });
    note(ac, 150, { at, length: 0.08, type: "triangle", volume: 0.12 });
  },
  check: (ac, at) => {
    knock(ac, at, { freq: 800 });
    note(ac, 880, { at: at + 0.02, length: 0.09, type: "square", volume: 0.05 });
    note(ac, 1175, { at: at + 0.1, length: 0.14, type: "square", volume: 0.05 });
  },
  castle: (ac, at) => {
    knock(ac, at, { freq: 750 });
    knock(ac, at + 0.11, { freq: 620 });
  },
  draw: (ac, at) => {
    [523, 659, 587, 523].forEach((f, i) =>
      note(ac, f, { at: at + i * 0.13, length: i === 3 ? 0.4 : 0.16, type: "triangle", volume: 0.13 }),
    );
  },
  jump: (ac, at) => note(ac, 300, { at, length: 0.16, type: "triangle", volume: 0.16, slideTo: 720 }),
  crash: (ac, at) => {
    knock(ac, at, { freq: 400, volume: 0.8, length: 0.16 });
    note(ac, 220, { at, length: 0.3, type: "square", volume: 0.07, slideTo: 70 });
  },
  milestone: (ac, at) => {
    note(ac, 988, { at, length: 0.08, type: "triangle", volume: 0.12 });
    note(ac, 1319, { at: at + 0.08, length: 0.18, type: "triangle", volume: 0.12 });
  },
  roll: (ac, at) => {
    knock(ac, at, { freq: 300, volume: 0.7 });
    knock(ac, at + 0.05, { freq: 110, volume: 0.9, length: 1.6 });
  },
  pin: (ac, at) => {
    knock(ac, at, { freq: 1500 + Math.random() * 900, volume: 0.6, length: 0.09 });
    note(ac, 420 + Math.random() * 160, { at, length: 0.06, type: "triangle", volume: 0.08 });
  },
  strike: (ac, at) => {
    [659, 784, 988, 1319].forEach((f, i) =>
      note(ac, f, { at: at + i * 0.07, length: i === 3 ? 0.35 : 0.12, type: "triangle", volume: 0.15 }),
    );
  },
  lose: (ac, at) => {
    [392, 349, 311, 262].forEach((f, i) =>
      note(ac, f, { at: at + i * 0.16, length: i === 3 ? 0.5 : 0.18, type: "triangle", volume: 0.14 }),
    );
  },
};

/** A short knock of filtered noise: a piece set down on wood. */
function knock(ac: AudioContext, at: number, { freq = 900, volume = 0.5, length = 0.07 } = {}) {
  const start = ac.currentTime + at;
  const samples = Math.ceil(ac.sampleRate * length);
  const buffer = ac.createBuffer(1, samples, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < samples; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / samples) ** 3;
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = freq;
  filter.Q.value = 1.4;
  const gain = ac.createGain();
  gain.gain.value = volume;
  src.connect(filter).connect(gain).connect(ac.destination);
  src.start(start);
}

/** Plays a sound, optionally `delay` seconds from now. */
export function play(sound: Sound, delay = 0) {
  if (isMuted()) return;
  const ac = audio();
  if (ac) recipes[sound](ac, delay);
}

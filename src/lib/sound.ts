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
  | "lose";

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
  lose: (ac, at) => {
    [392, 349, 311, 262].forEach((f, i) =>
      note(ac, f, { at: at + i * 0.16, length: i === 3 ? 0.5 : 0.18, type: "triangle", volume: 0.14 }),
    );
  },
};

/** Plays a sound, optionally `delay` seconds from now. */
export function play(sound: Sound, delay = 0) {
  if (isMuted()) return;
  const ac = audio();
  if (ac) recipes[sound](ac, delay);
}

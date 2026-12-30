// Background music: endless loops synthesized with the Web Audio API.
// A lookahead scheduler queues notes a little ahead of time, so timing stays
// tight even when the main thread is busy. The calm theme plays everywhere:
// four chords, one bar each, with a soft pad, a bass line, a wandering
// arpeggio and a quiet hi-hat. A game can swap in another theme while open.

import { audio } from "./sound";

const STORAGE_KEY = "music";
const CHANGE_EVENT = "musicchange";
const VOLUME = 0.32;
const LOOKAHEAD = 0.15;

// Am9, Fmaj7, Cmaj7, G6, as MIDI note numbers (root first).
const CHORDS = [
  [57, 60, 64, 67, 71],
  [53, 57, 60, 64, 67],
  [48, 52, 55, 59, 64],
  [55, 59, 62, 64, 67],
];
// Which chord tone the arpeggio plays on each eighth note; null rests.
const ARP = [0, 2, 4, 3, null, 2, 4, 1];

// The horror theme's music box over four bars: D minor with a tritone and
// chromatic slips, MIDI note numbers, null rests.
// prettier-ignore
const BOX = [
  74, null, 77, null, 76, null, 73, null,
  74, null, null, null, 69, null, null, null,
  70, null, 74, null, 73, null, 68, null,
  69, null, null, null, null, null, null, null,
];

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export function isMusicOn() {
  try {
    return localStorage.getItem(STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setMusicOn(on: boolean) {
  try {
    if (on) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, "off");
  } catch {
    // Storage blocked: the choice lasts until the page reloads.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function subscribeMusic(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => window.removeEventListener(CHANGE_EVENT, onChange);
}

let master: GainNode | null = null;
let filter: BiquadFilterNode | null = null;
let noise: AudioBuffer | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let theme: Theme;
let nextTime = 0;
let step = 0;
let held = false;

function voice(
  ac: AudioContext,
  freq: number,
  at: number,
  {
    length,
    type,
    volume,
    attack = 0.01,
  }: { length: number; type: OscillatorType; volume: number; attack?: number },
) {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(gain).connect(filter!);
  osc.start(at);
  osc.stop(at + length + 0.05);
}

/** A low, falling thud, like a heartbeat felt through the floor. */
function thump(ac: AudioContext, at: number, volume: number) {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(70, at);
  osc.frequency.exponentialRampToValueAtTime(38, at + 0.18);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
  osc.connect(gain).connect(master!);
  osc.start(at);
  osc.stop(at + 0.35);
}

function hat(ac: AudioContext, at: number, volume: number) {
  noise ??= (() => {
    const buffer = ac.createBuffer(1, ac.sampleRate * 0.05, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  })();
  const src = ac.createBufferSource();
  const band = ac.createBiquadFilter();
  const gain = ac.createGain();
  src.buffer = noise;
  band.type = "highpass";
  band.frequency.value = 7000;
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.04);
  src.connect(band).connect(gain).connect(master!);
  src.start(at);
}

function calmStep(ac: AudioContext, n: number, at: number, eighth: number) {
  const inBar = n % 8;
  const chord = CHORDS[Math.floor(n / 8) % CHORDS.length];

  if (inBar === 0) {
    for (const note of chord.slice(1, 4)) {
      voice(ac, hz(note), at, {
        length: eighth * 8.5,
        type: "triangle",
        volume: 0.05,
        attack: 0.5,
      });
      voice(ac, hz(note) * 1.005, at, {
        length: eighth * 8.5,
        type: "sine",
        volume: 0.04,
        attack: 0.6,
      });
    }
  }
  if (inBar === 0 || inBar === 3 || inBar === 6) {
    voice(ac, hz(chord[0] - 12), at, {
      length: eighth * 2.5,
      type: "triangle",
      volume: 0.16,
    });
  }
  const tone = ARP[inBar];
  // Every fourth bar the arpeggio thins out, so the loop breathes.
  const sparse = Math.floor(n / 8) % 4 === 3 && inBar % 2 === 1;
  if (tone !== null && !sparse) {
    voice(ac, hz(chord[tone] + 12), at, {
      length: eighth * 1.6,
      type: "sine",
      volume: 0.07,
    });
  }
  hat(ac, at, inBar % 2 === 1 ? 0.035 : 0.015);
}

function horrorStep(ac: AudioContext, n: number, at: number, eighth: number) {
  const inBar = n % 8;
  const bar = Math.floor(n / 8);

  // A low D drone against its tritone, renewed every two bars.
  if (n % 16 === 0) {
    const long = { length: eighth * 17, attack: 2 };
    voice(ac, hz(38), at, { ...long, type: "sine", volume: 0.1 });
    voice(ac, hz(38) * 1.008, at, { ...long, type: "sawtooth", volume: 0.012 });
    voice(ac, hz(44), at, { ...long, type: "sine", volume: 0.035 });
  }
  // A slow heartbeat: lub-dub twice a bar.
  if (inBar === 0 || inBar === 4) {
    thump(ac, at, 0.3);
    thump(ac, at + 0.26, 0.18);
  }
  // A cracked music box, dropping out every other cycle so the silence lands.
  const note = BOX[n % BOX.length];
  if (note !== null && Math.floor(bar / 4) % 2 === 0) {
    voice(ac, hz(note), at, {
      length: 2.2,
      type: "sine",
      volume: 0.06,
      attack: 0.004,
    });
    voice(ac, hz(note) * 2.01, at, {
      length: 0.9,
      type: "sine",
      volume: 0.015,
      attack: 0.004,
    });
  }
  // Every fourth bar a clashing semitone swells in and fades.
  if (n % 32 === 26) {
    const swell = {
      length: eighth * 6,
      type: "triangle" as const,
      volume: 0.03,
      attack: eighth * 4,
    };
    voice(ac, hz(62), at, swell);
    voice(ac, hz(63), at, swell);
  }
}

type Theme = { bpm: number; brightness: number; step: typeof calmStep };
const themes = {
  calm: { bpm: 88, brightness: 2400, step: calmStep },
  horror: { bpm: 56, brightness: 1400, step: horrorStep },
} satisfies Record<string, Theme>;
theme = themes.calm;

/**
 * Plays another theme until the returned function is called, then goes back
 * to the calm one.
 */
export function playTheme(name: keyof typeof themes) {
  switchTheme(themes[name]);
  return () => switchTheme(themes.calm);
}

function switchTheme(next: Theme) {
  if (theme === next) return;
  theme = next;
  step = 0;
  const ac = audio();
  if (ac && filter)
    filter.frequency.setTargetAtTime(next.brightness, ac.currentTime, 0.3);
}

function tick() {
  const ac = audio();
  if (!ac) return;
  while (nextTime < ac.currentTime + LOOKAHEAD) {
    const eighth = 60 / theme.bpm / 2;
    theme.step(ac, step, nextTime, eighth);
    nextTime += eighth;
    step++;
  }
}

export function startMusic() {
  if (held) return;
  const ac = audio();
  if (!ac || timer) return;
  if (!master) {
    master = ac.createGain();
    filter = ac.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = theme.brightness;
    filter.connect(master);
    master.connect(ac.destination);
  }
  master.gain.cancelScheduledValues(ac.currentTime);
  master.gain.setValueAtTime(0.0001, ac.currentTime);
  master.gain.exponentialRampToValueAtTime(VOLUME, ac.currentTime + 2);
  nextTime = ac.currentTime + 0.1;
  timer = setInterval(tick, 40);
  tick();
}

export function stopMusic() {
  if (!timer) return;
  clearInterval(timer);
  timer = null;
  const ac = audio();
  if (ac && master) {
    master.gain.cancelScheduledValues(ac.currentTime);
    master.gain.setValueAtTime(master.gain.value, ac.currentTime);
    master.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.6);
  }
}

/**
 * Keeps the music off, whatever the toggle says, until the returned function
 * is called. A phone used as a controller sits next to a screen that's
 * already playing it.
 */
export function holdMusic() {
  held = true;
  stopMusic();
  return () => {
    held = false;
    if (isMusicOn()) startMusic();
  };
}

// Background music: a calm, endless loop synthesized with the Web Audio API.
// A lookahead scheduler queues notes a little ahead of time, so timing stays
// tight even when the main thread is busy. Four chords, one bar each, with a
// soft pad, a bass line, a wandering arpeggio and a quiet hi-hat.

import { audio } from "./sound";

const STORAGE_KEY = "music";
const CHANGE_EVENT = "musicchange";
const VOLUME = 0.32;
const BPM = 88;
const EIGHTH = 60 / BPM / 2;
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
let nextTime = 0;
let step = 0;
let held = false;

function voice(
  ac: AudioContext,
  freq: number,
  at: number,
  { length, type, volume, attack = 0.01 }: { length: number; type: OscillatorType; volume: number; attack?: number },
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

function playStep(ac: AudioContext, n: number, at: number) {
  const inBar = n % 8;
  const chord = CHORDS[Math.floor(n / 8) % CHORDS.length];

  if (inBar === 0) {
    for (const note of chord.slice(1, 4)) {
      voice(ac, hz(note), at, { length: EIGHTH * 8.5, type: "triangle", volume: 0.05, attack: 0.5 });
      voice(ac, hz(note) * 1.005, at, { length: EIGHTH * 8.5, type: "sine", volume: 0.04, attack: 0.6 });
    }
  }
  if (inBar === 0 || inBar === 3 || inBar === 6) {
    voice(ac, hz(chord[0] - 12), at, { length: EIGHTH * 2.5, type: "triangle", volume: 0.16 });
  }
  const tone = ARP[inBar];
  // Every fourth bar the arpeggio thins out, so the loop breathes.
  const sparse = Math.floor(n / 8) % 4 === 3 && inBar % 2 === 1;
  if (tone !== null && !sparse) {
    voice(ac, hz(chord[tone] + 12), at, { length: EIGHTH * 1.6, type: "sine", volume: 0.07 });
  }
  hat(ac, at, inBar % 2 === 1 ? 0.035 : 0.015);
}

function tick() {
  const ac = audio();
  if (!ac) return;
  while (nextTime < ac.currentTime + LOOKAHEAD) {
    playStep(ac, step, nextTime);
    nextTime += EIGHTH;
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
    filter.frequency.value = 2400;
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

// Every sound is made on the spot from tones and noise, so there are no audio files.
import { app } from '../base/setup.js';

let audio; // the browser's sound system
let noise; // a second of it, played over and over
const SILENT = 0.001; // fades can't reach 0

// Browsers stay silent until you've touched the page, so this is called when you do
export function wake() {
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state !== 'running') {
      audio.resume();
    }
    noise ??= makeNoise();
  } catch {}
}

function makeNoise() {
  const buffer = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    samples[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

const isSilent = () => !audio || app.muted;

// A note sliding from one pitch to another
//   from, to   in hertz
//   length     in seconds
//   type       'sine' is soft, then 'triangle', 'square' and 'sawtooth'
//   delay      seconds before it starts
export function tone(from, to, length, volume, type = 'sine', delay = 0) {
  if (isSilent()) {
    return;
  }
  const start = audio.currentTime + delay;
  const end = start + length;
  const note = audio.createOscillator();
  const gain = audio.createGain();
  note.type = type;
  note.frequency.setValueAtTime(from, start);
  note.frequency.exponentialRampToValueAtTime(to, end);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(SILENT, end);
  note.connect(gain).connect(audio.destination);
  note.start(start);
  note.stop(end);
}

// A rush of air: a low pitch for a thud, a high one for a swish
//   attack   seconds until it's at its loudest
export function hiss(pitch, length, volume, attack = 0.005) {
  if (isSilent()) {
    return;
  }
  const start = audio.currentTime;
  const end = start + length;
  const source = audio.createBufferSource();
  const filter = audio.createBiquadFilter();
  const gain = audio.createGain();
  source.buffer = noise;
  source.loop = true;
  filter.type = 'bandpass';
  filter.frequency.value = pitch;
  filter.Q.value = 0.7;
  gain.gain.setValueAtTime(SILENT, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + attack);
  gain.gain.exponentialRampToValueAtTime(SILENT, end);
  source.connect(filter).connect(gain).connect(audio.destination);
  source.start(start);
  source.stop(end);
}

// pattern: milliseconds, or a list of on, off, on. iPhones don't do it
export function buzz(pattern) {
  try {
    if (!app.muted) {
      navigator.vibrate?.(pattern);
    }
  } catch {}
}

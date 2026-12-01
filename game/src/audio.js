// Sound, synthesized live with WebAudio: no audio files, no network.
// Every effect is a few oscillators shaped by an envelope; the night
// drone is two detuned sines under a slow tremolo.

/** A fresh sound engine, silent until the player first interacts. */
export function createAudio() {
  return {
    context: null,
    muted: false,
    drone: null,
    droneGain: null,
    nightLevel: 0,
  };
}

/** Start the audio context on the first user gesture (browsers demand it). */
export function ensureAudio(audio) {
  if (audio.context !== null) {
    if (audio.context.state === 'suspended') audio.context.resume();
    return;
  }
  const Ctor = window.AudioContext ?? window.webkitAudioContext;
  if (Ctor === undefined) return;
  audio.context = new Ctor();
  startDrone(audio);
}

/** The night's low hum: two detuned sines, louder after dark. */
function startDrone(audio) {
  const ctx = audio.context;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  gain.connect(ctx.destination);
  const oscA = ctx.createOscillator();
  oscA.type = 'sine';
  oscA.frequency.value = 55;
  const oscB = ctx.createOscillator();
  oscB.type = 'sine';
  oscB.frequency.value = 55.7;
  const tremolo = ctx.createOscillator();
  tremolo.type = 'sine';
  tremolo.frequency.value = 0.11;
  const tremoloGain = ctx.createGain();
  tremoloGain.gain.value = 0.5;
  tremolo.connect(tremoloGain);
  tremoloGain.connect(gain.gain);
  oscA.connect(gain);
  oscB.connect(gain);
  oscA.start();
  oscB.start();
  tremolo.start();
  audio.drone = [oscA, oscB, tremolo];
  audio.droneGain = gain;
}

/** Follow the darkness: the drone swells as night falls. */
export function setNightLevel(audio, darkness) {
  if (audio.context === null || audio.droneGain === null) return;
  const target = audio.muted ? 0 : darkness * 0.05;
  audio.droneGain.gain.setTargetAtTime(target, audio.context.currentTime, 0.8);
}

/** One short blip: an oscillator swept through a frequency range. */
function blip(audio, from, to, seconds, type, volume) {
  if (audio.context === null || audio.muted) return;
  const ctx = audio.context;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), ctx.currentTime + seconds);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + seconds + 0.02);
}

/** A little filtered noise: leaves, rain, a fire's crackle. */
function noiseBurst(audio, seconds, volume, cutoff) {
  if (audio.context === null || audio.muted) return;
  const ctx = audio.context;
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  const gain = ctx.createGain();
  gain.gain.value = volume;
  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start();
}

/** The named effects the game plays. */
export const SOUNDS = {
  chop(audio) { blip(audio, 190, 90, 0.09, 'square', 0.16); noiseBurst(audio, 0.06, 0.1, 900); },
  pickup(audio) { blip(audio, 520, 880, 0.12, 'sine', 0.18); },
  craft(audio) { blip(audio, 330, 660, 0.16, 'triangle', 0.2); blip(audio, 660, 990, 0.18, 'sine', 0.12); },
  swing(audio) { noiseBurst(audio, 0.12, 0.14, 2400); },
  hit(audio) { blip(audio, 140, 60, 0.14, 'sawtooth', 0.22); },
  hurt(audio) { blip(audio, 220, 70, 0.25, 'sawtooth', 0.25); },
  eat(audio) { blip(audio, 300, 500, 0.1, 'sine', 0.16); blip(audio, 420, 620, 0.1, 'sine', 0.12); },
  wispDie(audio) { blip(audio, 700, 120, 0.4, 'sine', 0.2); noiseBurst(audio, 0.3, 0.1, 1400); },
  nightfall(audio) { blip(audio, 180, 55, 0.9, 'sine', 0.16); },
  dawn(audio) { blip(audio, 240, 720, 0.8, 'sine', 0.14); },
  denied(audio) { blip(audio, 160, 110, 0.16, 'square', 0.12); },
  gameOver(audio) { blip(audio, 320, 60, 1.2, 'triangle', 0.2); },
};

/** Play one named effect. */
export function playSound(audio, name) {
  const fn = SOUNDS[name];
  if (fn !== undefined) fn(audio);
}

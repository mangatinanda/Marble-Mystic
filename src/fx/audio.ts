import { store } from '../store';

/** Every sound is synthesized on the fly; there are no audio files to load. */
let ctx: AudioContext | null = null;
let master: GainNode | null = null;

function audio(): AudioContext | null {
  if (!store.settings.sound) return null;
  if (!ctx) {
    try {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0.5;
      const squash = ctx.createDynamicsCompressor();
      master.connect(squash).connect(ctx.destination);
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** Browsers only allow sound after a gesture, so wake the context on the first one. */
export function unlockAudio() {
  const wake = () => {
    audio();
    window.removeEventListener('pointerdown', wake);
    window.removeEventListener('keydown', wake);
  };
  window.addEventListener('pointerdown', wake);
  window.addEventListener('keydown', wake);
}

interface Tone {
  freq: number;
  to?: number;
  type?: OscillatorType;
  gain?: number;
  attack?: number;
  decay: number;
  delay?: number;
}

function tone({ freq, to, type = 'sine', gain = 0.3, attack = 0.004, decay, delay = 0 }: Tone) {
  const ac = audio();
  if (!ac || !master) return;
  const t = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const env = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + decay);
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(gain, t + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  osc.connect(env).connect(master);
  osc.start(t);
  osc.stop(t + attack + decay + 0.05);
}

/** C major pentatonic, so any run of notes sounds pleasant. */
const SCALE = [0, 2, 4, 7, 9];
function note(step: number): number {
  const octave = Math.floor(step / SCALE.length);
  const semis = SCALE[step % SCALE.length] + 12 * octave;
  return 523.25 * 2 ** (semis / 12);
}

/** A glassy clink. Higher `step` plays higher, which is how combos climb. */
function tink(step: number, delay = 0, gain = 0.3) {
  const f = note(Math.min(step, 14));
  tone({ freq: f, decay: 0.32, gain, delay });
  tone({ freq: f * 2.76, decay: 0.12, gain: gain * 0.28, delay });
  tone({ freq: f * 5.4, decay: 0.05, gain: gain * 0.12, delay });
}

export const sfx = {
  select() {
    tone({ freq: 880, decay: 0.06, gain: 0.12 });
  },
  jump(step: number) {
    tink(step);
  },
  land() {
    tone({ freq: 150, to: 70, decay: 0.12, gain: 0.35, delay: 0.17 });
  },
  deny() {
    tone({ freq: 170, to: 120, type: 'triangle', decay: 0.12, gain: 0.2 });
  },
  undo() {
    tone({ freq: 620, to: 390, decay: 0.14, gain: 0.16 });
  },
  tap() {
    tone({ freq: 660, decay: 0.05, gain: 0.1 });
  },
  hint() {
    tink(4, 0, 0.16);
    tink(7, 0.09, 0.16);
  },
  star(i: number) {
    tink(5 + i * 2, 0, 0.3);
  },
  win(stars: number) {
    const run = stars >= 3 ? [0, 2, 4, 5, 7, 9, 10] : [0, 2, 4, 5];
    run.forEach((s, i) => tink(s, i * 0.075, 0.24));
  },
  fail() {
    tone({ freq: 392, to: 370, type: 'triangle', decay: 0.25, gain: 0.18 });
    tone({ freq: 294, to: 262, type: 'triangle', decay: 0.4, gain: 0.18, delay: 0.2 });
  },
  unlock() {
    [5, 7, 9, 12].forEach((s, i) => tink(s, i * 0.09, 0.22));
  },
};

export function buzz(pattern: number | number[]) {
  if (!store.settings.haptics) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* unsupported: fine */
  }
}

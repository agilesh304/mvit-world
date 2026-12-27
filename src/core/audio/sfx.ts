import { createStore } from '../activities/store';
import { duckMusic } from './musicDuck';
import { MUSIC_DUCKS } from './musicManifest';

const KEY = 'mvit_world_muted';
const readMuted = () => {
  try {
    return window.localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};

/** Sound on or off, for every game. Saved on the device */
export const muted = createStore<boolean>(typeof window !== 'undefined' && (readMuted() || /[?&]nosound=1/.test(window.location.search))); // ?nosound=1: the teaser's scene frames

export function setMuted(value: boolean): void {
  muted.set(value);
  try {
    window.localStorage.setItem(KEY, value ? '1' : '0');
  } catch {
    // private browsing: the choice lasts for this visit
  }
}

/**
 * Small synthesised sounds, no files. Browsers only allow sound after a tap or a key, so nothing exists until unlock() is called from one;
 * before that, and wherever Web Audio is missing, every call is silent.
 */
class Sfx {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;

  /** Call from a pointer or key handler */
  unlock(): void {
    if (typeof window === 'undefined') return;
    try {
      if (!this.ctx) {
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
        this.out = this.ctx.createGain();
        this.out.gain.value = 0.5;
        this.out.connect(this.ctx.destination);
        const length = Math.floor(this.ctx.sampleRate * 0.5);
        this.noise = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => undefined);
    } catch {
      this.ctx = null; // no sound on this device, and no harm done
    }
  }

  /** For longer sounds that mix themselves (ambience.ts). null until unlock() has been called from a tap or a key */
  bus(): { ctx: AudioContext; out: AudioNode } | null {
    return this.ctx && this.out ? { ctx: this.ctx, out: this.out } : null;
  }

  private get ready(): boolean {
    return this.ctx !== null && this.ctx.state === 'running' && !muted.get();
  }

  /** Burst of filtered noise: the body of every knock, scrape and rustle */
  private burst(freq: number, q: number, seconds: number, gain: number, delay = 0, type: BiquadFilterType = 'bandpass'): void {
    if (!this.ready) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(Math.max(1e-4, gain), t);
    g.gain.exponentialRampToValueAtTime(1e-4, t + seconds);
    src.connect(filter).connect(g).connect(this.out!);
    src.start(t, Math.random() * 0.2, seconds + 0.02);
  }

  private ping(freq: number, seconds: number, gain: number, delay = 0, type: OscillatorType = 'sine', to = freq): void {
    if (!this.ready) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (to !== freq) osc.frequency.exponentialRampToValueAtTime(to, t + seconds);
    const g = ctx.createGain();
    g.gain.setValueAtTime(1e-4, t);
    g.gain.exponentialRampToValueAtTime(Math.max(1e-4, gain), t + 0.004);
    g.gain.exponentialRampToValueAtTime(1e-4, t + seconds);
    osc.connect(g).connect(this.out!);
    osc.start(t);
    osc.stop(t + seconds + 0.03);
  }

  /** Fingernail on a barrel, then the pen slides off */
  flick(power: number): void {
    this.burst(2600, 2, 0.035, 0.35 + 0.35 * power);
    this.ping(1500 + 400 * power, 0.04, 0.16);
    this.burst(900, 0.8, 0.12 + 0.3 * power, 0.07 + 0.08 * power, 0.02);
  }

  /** Plastic on plastic. `force` 0..1, `weight` 1 = a ballpoint; a metal pen rings */
  clack(force: number, weight = 1, metal = false): void {
    const f = Math.min(1, Math.max(0.05, force));
    this.burst(3200 / weight, 3, 0.03 + 0.03 * f, 0.9 * f);
    this.ping((1850 + Math.random() * 260) / weight, 0.05, 0.4 * f, 0, 'triangle');
    this.ping(640 / weight, 0.06, 0.3 * f);
    if (metal) {
      this.ping(4100, 0.28, 0.12 * f);
      this.ping(6230, 0.2, 0.06 * f);
    }
    if (f > 0.6) this.ping(150, 0.12, 0.5 * f, 0, 'sine', 70);
  }

  /** Over the edge */
  slip(): void {
    this.ping(760, 0.32, 0.14, 0, 'triangle', 240);
  }

  /** On the bricks: one knock and two smaller ones */
  drop(): void {
    [0, 0.09, 0.15].forEach((delay, i) => {
      this.burst(1500 + i * 300, 4, 0.05, 0.5 / (i + 1), delay);
      this.ping(980 + i * 140, 0.05, 0.22 / (i + 1), delay, 'triangle');
    });
  }

  /** Oru Kal: a shoe meets the stone. `power` 0..1 */
  stoneKick(power: number): void {
    const p = Math.min(1, Math.max(0.1, power));
    this.burst(700 + 500 * p, 1.6, 0.06, 0.55 + 0.35 * p);
    this.ping(220 + 90 * p, 0.07, 0.3 * p, 0, 'sine', 120);
    this.burst(2400, 2.5, 0.05 + 0.08 * p, 0.12 * p, 0.03, 'highpass');
  }

  /** The stone lands after a hop and clatters on the concrete. `force` 0..1 */
  stoneTap(force: number): void {
    const f = Math.min(1, Math.max(0.05, force));
    this.burst(1900 + Math.random() * 500, 3, 0.04, 0.45 * f);
    this.ping(1250 + Math.random() * 300, 0.035, 0.14 * f, 0, 'triangle');
  }

  /** A kick at nothing */
  whiff(): void {
    this.burst(1100, 0.7, 0.16, 0.09, 0, 'bandpass');
  }

  /** Short tune: up for a win, two soft notes for a loss */
  result(won: boolean): void {
    const notes = won ? [523, 659, 784, 1047] : [392, 330];
    notes.forEach((n, i) => this.ping(n, won ? 0.22 : 0.3, won ? 0.22 : 0.14, i * (won ? 0.1 : 0.17), 'triangle'));
  }

  /** A held note through a soft low-pass: the bones of a little car's horn */
  private hold(freq: number, seconds: number, gain: number, delay: number, type: OscillatorType): void {
    if (!this.ready) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.linearRampToValueAtTime(freq * 0.985, t + seconds);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1900;
    const g = ctx.createGain();
    g.gain.setValueAtTime(1e-4, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    g.gain.setValueAtTime(gain, t + seconds - 0.03);
    g.gain.exponentialRampToValueAtTime(1e-4, t + seconds + 0.04);
    osc.connect(filter).connect(g).connect(this.out!);
    osc.start(t);
    osc.stop(t + seconds + 0.06);
  }

  /**
   * Church-bell chime for the Christmas tree: a soft pentatonic run, each note a sine with an out-of-tune bell partial and a long ring.
   * `notes` 1 for the passing chime, 5 for a tap that lights the canopy
   */
  chime(notes = 5): void {
    duckMusic(MUSIC_DUCKS.bell.depth, MUSIC_DUCKS.bell.seconds + notes * 0.13); // the bell rings clear of the music
    const scale = [784, 880, 1047, 1175, 1319, 1568];
    for (let i = 0; i < notes; i++) {
      const f = scale[(i * 2 + (notes === 1 ? 3 : 0)) % scale.length];
      const at = i * 0.13;
      this.ping(f, 1.6, 0.06, at, 'sine');
      this.ping(f * 2.76, 0.5, 0.012, at, 'sine');
      this.ping(f * 0.5, 1.1, 0.02, at, 'triangle');
    }
  }

  /**
   * The Pongal pot boils over (seasons/pongal): fat bubbles, then the women's kulavai, two voices trilling high with the tongue. `level` 0..1:
   * softer for somebody else's shout
   */
  boil(level = 1): void {
    for (let i = 0; i < 11; i++) {
      const f = 190 + Math.random() * 260;
      this.ping(f, 0.09, 0.11 * level, i * 0.085 + Math.random() * 0.05, 'sine', f * 1.9);
    }
    this.burst(5200, 0.6, 1.3, 0.035 * level, 0.25, 'highpass'); // milk on the fire
    if (!this.ready) return;
    duckMusic(MUSIC_DUCKS.bell.depth, 2.6);
    const ctx = this.ctx!;
    ([[930, 11.6, 0.35], [1115, 12.9, 0.55]] as const).forEach(([pitch, rate, delay]) => {
      const t = ctx.currentTime + delay;
      const seconds = 1.75;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(pitch * 0.92, t);
      osc.frequency.linearRampToValueAtTime(pitch * 1.07, t + seconds);
      const trill = ctx.createOscillator();
      trill.frequency.value = rate;
      const bend = ctx.createGain();
      bend.gain.value = pitch * 0.11;
      trill.connect(bend).connect(osc.frequency);
      // the tongue shuts the note off as often as it bends it
      const flutter = ctx.createGain();
      flutter.gain.value = 0.55;
      const depth = ctx.createGain();
      depth.gain.value = 0.45;
      trill.connect(depth).connect(flutter.gain);
      const g = ctx.createGain();
      g.gain.setValueAtTime(1e-4, t);
      g.gain.exponentialRampToValueAtTime(0.055 * level, t + 0.12);
      g.gain.setValueAtTime(0.055 * level, t + seconds - 0.4);
      g.gain.exponentialRampToValueAtTime(1e-4, t + seconds);
      osc.connect(flutter).connect(g).connect(this.out!);
      osc.start(t);
      trill.start(t);
      osc.stop(t + seconds + 0.03);
      trill.stop(t + seconds + 0.03);
    });
  }

  /** A small, indignant car horn: meep-meep, the second a touch flat and longer */
  horn(): void {
    ([[0, 0.12, 1], [0.18, 0.27, 0.97]] as const).forEach(([delay, seconds, bend]) => {
      this.hold(415 * bend, seconds, 0.07, delay, 'square');
      this.hold(523 * bend, seconds, 0.05, delay, 'sawtooth');
    });
  }

  /** A guard's whistle: a pea trilling in a steel whistle. `long` for the second, sterner blast */
  whistle(long = false): void {
    if (!this.ready) return;
    const ctx = this.ctx!;
    const blasts: Array<[number, number]> = long ? [[0, 0.11], [0.17, 0.42]] : [[0, 0.16]];
    for (const [delay, seconds] of blasts) {
      const t = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2850, t);
      const trill = ctx.createOscillator();
      trill.frequency.value = 34;
      const depth = ctx.createGain();
      depth.gain.value = 170;
      trill.connect(depth).connect(osc.frequency);
      const g = ctx.createGain();
      g.gain.setValueAtTime(1e-4, t);
      g.gain.exponentialRampToValueAtTime(0.09, t + 0.015);
      g.gain.setValueAtTime(0.09, t + seconds - 0.04);
      g.gain.exponentialRampToValueAtTime(1e-4, t + seconds);
      osc.connect(g).connect(this.out!);
      osc.start(t);
      trill.start(t);
      osc.stop(t + seconds + 0.02);
      trill.stop(t + seconds + 0.02);
      this.burst(3200, 1.2, seconds * 0.8, 0.05, delay); // breath
    }
  }

  /** The lanyard's clip snapping shut, then the card settling */
  snap(): void {
    this.burst(4200, 4, 0.025, 0.5);
    this.ping(2300, 0.03, 0.14, 0, 'triangle');
    this.burst(2600, 3, 0.03, 0.22, 0.07);
  }

  /** A phone camera's shutter (Selfie Mode): a quick click and the second leaf */
  shutter(): void {
    duckMusic(MUSIC_DUCKS.shutter.depth, MUSIC_DUCKS.shutter.seconds);
    this.burst(5200, 2.5, 0.03, 0.45);
    this.ping(1750, 0.025, 0.12, 0, 'triangle');
    this.burst(3100, 2, 0.05, 0.32, 0.07);
  }

  /** Rummaging through a bag */
  rummage(): void {
    for (let i = 0; i < 5; i++) this.burst(900 + Math.random() * 900, 1.4, 0.12, 0.12, i * 0.22 + Math.random() * 0.08);
  }

  /** A guard's "hm?": two soft notes, the second higher */
  notice(): void {
    this.ping(520, 0.09, 0.08, 0, 'triangle');
    this.ping(700, 0.12, 0.08, 0.1, 'triangle');
  }

  /** PT Sir has you in his sight: a hard two-note sting, over his whistle */
  spotted(): void {
    this.ping(622, 0.09, 0.1, 0, 'square');
    this.ping(932, 0.26, 0.11, 0.08, 'square');
    this.burst(160, 1.2, 0.18, 0.16, 0.08, 'lowpass');
  }

  /** and he has lost it, or his hand closed on air: a rush of air past you, and two light notes */
  slipAway(): void {
    this.burst(1500, 0.8, 0.24, 0.07, 0, 'bandpass');
    this.ping(988, 0.12, 0.06, 0.07, 'triangle');
    this.ping(1319, 0.2, 0.06, 0.16, 'triangle');
  }

  tick(): void {
    this.ping(1200, 0.03, 0.08, 0, 'triangle');
  }

  private foot = 0;
  /** A soft footstep on paving, `strength` 0..1 (a sprint lands harder). Left and right differ a little */
  step(strength: number): void {
    const s = Math.min(1, Math.max(0, Number.isFinite(strength) ? strength : 0));
    if (s <= 0) return;
    this.foot ^= 1;
    this.burst(320 + this.foot * 70 + Math.random() * 60, 1.1, 0.055 + 0.03 * s, 0.05 + 0.07 * s, 0, 'lowpass');
    this.burst(2100 + Math.random() * 500, 2.2, 0.02, 0.012 + 0.02 * s, 0.006); // grit under the sole
  }

  /** Coins on a steel counter, then a glass set down: the canteen hand-off */
  coins(): void {
    [0, 0.07, 0.12].forEach((delay, i) => this.ping(3300 + i * 420 + Math.random() * 120, 0.09, 0.05, delay, 'triangle'));
    this.ping(1400, 0.06, 0.06, 0.32, 'triangle');
    this.burst(900, 1, 0.05, 0.12, 0.32);
  }

  /** A sip from a glass, or a crunch of something fried */
  eat(drink: boolean): void {
    if (drink) {
      this.burst(1700, 3, 0.12, 0.06);
      this.burst(1200, 3, 0.1, 0.05, 0.16);
      this.ping(520, 0.12, 0.04, 0.3, 'sine', 380); // the swallow
    } else for (let i = 0; i < 3; i++) this.burst(2400 + Math.random() * 1400, 1.6, 0.05, 0.16 / (i + 1), i * 0.13);
  }

  /** A campus dog's woof: a short throaty drop with a breath of noise. `happy` is higher and shorter */
  bark(happy = true): void {
    const f = happy ? 520 : 380;
    this.ping(f, 0.12, 0.13, 0, 'sawtooth', f * 0.55);
    this.ping(f * 1.5, 0.08, 0.05, 0, 'square', f * 0.8);
    this.burst(f * 1.6, 1.4, 0.1, 0.11, 0.005);
  }

  /** The little yip of a dog that is very pleased with you */
  yip(): void {
    this.ping(900, 0.07, 0.07, 0, 'triangle', 1300);
    this.ping(1100, 0.08, 0.06, 0.11, 'triangle', 1500);
  }

  /** One breath of panting: in and out */
  pant(): void {
    this.burst(1500, 0.9, 0.09, 0.05);
    this.burst(1100, 0.9, 0.1, 0.04, 0.13);
  }

  /** Munching: a dog wolfing down a snack */
  munch(): void {
    for (let i = 0; i < 4; i++) this.burst(1800 + Math.random() * 1200, 1.8, 0.04, 0.09, i * 0.17 + Math.random() * 0.04);
  }

  // ---- Ground League: a splash-and-tag Sports Day, so everything here is wet, elastic or festive, never a bang

  /** The rubber band let go: a twang that drops in pitch, and the flick of the paper */
  twang(): void {
    this.ping(210, 0.13, 0.11, 0, 'triangle', 92);
    this.ping(430, 0.07, 0.05, 0, 'sawtooth', 160);
    this.burst(3800, 3, 0.03, 0.12);
  }

  /** One squeeze of the bottle: the jet, and the thin plastic crackling in the fist */
  squirt(): void {
    this.burst(3800 + Math.random() * 900, 3.2, 0.02, 0.03);
    this.burst(1500 + Math.random() * 400, 1.3, 0.07, 0.05, 0, 'lowpass');
  }

  /** Two balloons lobbed: a soft whoosh and the rubber squeak */
  lob(): void {
    this.burst(700, 0.8, 0.18, 0.07);
    this.ping(1250, 0.05, 0.025, 0.02, 'triangle', 1600);
  }

  /** A splash lands: a wet slap, heavier for a balloon */
  splat(big = false): void {
    this.burst(big ? 520 : 900, 1.1, big ? 0.22 : 0.09, big ? 0.32 : 0.14, 0, 'lowpass');
    this.burst(2600, 2.2, big ? 0.12 : 0.05, big ? 0.08 : 0.04, 0.01);
    if (big) this.ping(240, 0.09, 0.06, 0, 'sine', 120);
  }

  /** Your splash found someone: a small bright tick, a step higher with every hit that runs on (`hits`, combatFeel.ts) */
  marker(hits = 1): void {
    const up = Math.pow(2, Math.min(12, Math.max(0, hits - 1)) / 14);
    // a short pop under the tick, so a landed splash is felt as well as seen at the crosshair
    this.burst(1700 * up, 1.1, 0.03, 0.22);
    this.ping(2300 * up, 0.035, 0.05, 0, 'triangle');
    this.ping(3100 * up, 0.03, 0.03, 0.03, 'triangle');
  }

  /** The dash: a short rush of air and the shoes biting the clay */
  dash(): void {
    this.burst(900, 0.7, 0.2, 0.12);
    this.burst(2400, 1.6, 0.09, 0.05, 0.02);
    this.burst(320, 0.9, 0.06, 0.12, 0, 'lowpass');
  }

  /** A streak called out: a quick run up, brighter the longer the chain (2, 3, 4...) */
  streak(level: number): void {
    const notes = [523, 659, 784, 1047, 1319].slice(0, Math.max(2, Math.min(5, level + 1)));
    notes.forEach((f, i) => this.ping(f, 0.13, 0.075, i * 0.065, 'triangle'));
    this.ping(notes[notes.length - 1] * 2, 0.22, 0.035, notes.length * 0.065, 'sine');
  }

  /** Soaked through: three falling notes, more "oops" than anything */
  soaked(): void {
    [660, 520, 392].forEach((f, i) => this.ping(f, 0.14, 0.07, i * 0.1, 'triangle'));
  }

  /** You soaked someone: a cheerful little rise */
  tagged(): void {
    [523, 784].forEach((f, i) => this.ping(f, 0.12, 0.08, i * 0.08, 'triangle'));
  }

  /** One bell of the lift's carol (seasons/christmas/carol.ts) */
  carolBell(hz: number): void {
    duckMusic(MUSIC_DUCKS.bell.depth, 2.4);
    this.ping(hz, 1.3, 0.12, 0, 'sine');
    this.ping(hz * 2.76, 0.45, 0.026, 0, 'sine');
    this.ping(hz * 2, 0.7, 0.03, 0, 'triangle');
  }
  /** The wrong bell: a dull tap, never a buzzer */
  carolMiss(): void {
    this.ping(150, 0.12, 0.1, 0, 'triangle', 110);
  }
  /** A parcel shaken: something knocks about in a cardboard box, harder each time (`n` 0, 1, 2) */
  parcelShake(n: number): void {
    for (let i = 0; i < 3 + n; i++) this.burst(300 + ((i * 137) % 260), 1.4, 0.06, 0.12 + n * 0.05, i * 0.07);
  }
  /** Paper torn open, and a bell */
  parcelOpen(): void {
    this.burst(3200, 0.8, 0.22, 0.12, 0, 'highpass');
    this.chime(3);
  }

  /** The three Spider-Men (presence/emotes.ts): three low brass hits going down, the last one held, as a comic's reveal */
  standoff(): void {
    ([[196, 0, 0.16], [185, 0.17, 0.16], [131, 0.36, 0.6]] as const).forEach(([f, at, long]) => {
      this.ping(f, long, 0.09, at, 'sawtooth', f * 0.985);
      this.ping(f * 1.5, long * 0.8, 0.045, at, 'square', f * 1.48);
      this.burst(900, 0.9, 0.05, 0.12, at, 'lowpass');
    });
  }

  /** A quick reaction's own little sound (presence/emotes.ts); `level` 0..1: softer for somebody else's */
  emote(kind: 'point' | 'wave' | 'laugh' | 'hype' | 'pt' | 'duel' | 'pongal', level = 1): void {
    const v = 0.07 * level;
    if (kind === 'point') {
      this.burst(1500, 1.2, 0.09, 1.6 * v, 0.06, 'highpass'); // the arm through the air
      this.ping(140, 0.16, 3 * v, 0.2, 'triangle', 70);
    } else if (kind === 'wave') [659, 880].forEach((f, i) => this.ping(f, 0.22, v, i * 0.09, 'triangle'));
    else if (kind === 'laugh') [520, 610, 500, 580, 470, 540].forEach((f, i) => this.ping(f, 0.09, v, i * 0.115, 'triangle', f * 0.82));
    else if (kind === 'hype') [392, 523, 659, 784].forEach((f, i) => this.ping(f, 0.16, v, i * 0.07, 'square', f * 1.02));
    else if (kind === 'pt') [0, 0.26].forEach((at) => this.ping(2350, at ? 0.42 : 0.16, 0.9 * v, at, 'square', 2280)); // his whistle
    else if (kind === 'duel') [0, 0.13].forEach((at) => this.ping(1850, 0.2, v, at, 'triangle', 1500));
  }

  /** Three tea glasses meet (New Year's Chai Cheers): thick glass, a short bright ring each */
  clink(): void {
    ([[2480, 0], [2790, 0.05], [2210, 0.11]] as const).forEach(([f, at]) => {
      this.ping(f, 0.34, 0.09, at, 'sine');
      this.ping(f * 1.52, 0.16, 0.035, at, 'triangle');
      this.burst(6200, 1.4, 0.03, 0.05, at, 'highpass');
    });
  }

  /** An arrear slip picked up: paper, and a note higher with each one in hand */
  slipFound(n: number): void {
    this.burst(2600, 0.9, 0.09, 0.09, 0, 'bandpass');
    this.ping(523 * Math.pow(2, Math.min(12, n * 2) / 12), 0.22, 0.12, 0.05, 'triangle');
  }

  /** The shredder at the reception: its motor through five slips */
  shred(): void {
    for (let i = 0; i < 5; i++) this.burst(1500 - i * 90, 1.6, 0.17, 0.13, i * 0.15, 'bandpass');
    this.ping(118, 0.85, 0.06, 0, 'sawtooth', 96);
  }

  /** A hand raised hello: two warm notes going up; `back` for someone waving at you, a third lower */
  hello(back = false): void {
    (back ? [523, 659, 880] : [659, 880]).forEach((f, i) => this.ping(f, 0.22, 0.07, i * 0.09, 'triangle'));
  }

  /** A cycle's bell, "tring tring": two rings of a small brass dome (a bright partial over its note, quickly fading), softer from someone
   *  else's cycle (`far`) */
  cycleBell(far = false): void {
    const g = far ? 0.45 : 1;
    // ring-ring: a thumb on the lever twice, the little hammers inside striking the dome five times each
    for (const at of [0, 0.31])
      for (let i = 0; i < 5; i++) {
        const last = i === 4;
        this.ping(2350, last ? 0.42 : 0.12, (last ? 0.07 : 0.055) * g, at + i * 0.043, 'sine');
        this.ping(i % 2 ? 5450 : 5180, last ? 0.2 : 0.06, 0.024 * g, at + i * 0.043, 'sine');
      }
  }

  /** Santa's sleigh bells (seasons/christmas/sleighRide.ts): a shaken jingle of small bright bells, `long` for take-off and landing, softer
   *  from afar (`far`) */
  sleighBells(long = false, far = false): void {
    const g = far ? 0.4 : 1;
    const notes = [2637, 3136, 2794, 3520, 2960];
    for (let i = 0; i < (long ? 10 : 5); i++) {
      const at = i * 0.075 + (i % 2) * 0.018;
      const f = notes[i % notes.length];
      this.ping(f, 0.22, 0.03 * g, at, 'sine');
      this.ping(f * 2.1, 0.09, 0.012 * g, at, 'triangle');
    }
  }

  /** Getting on a cycle: the stand kicked up, a click of the chain */
  cycleOn(): void {
    this.ping(420, 0.06, 0.08, 0, 'triangle', 260);
    this.ping(1900, 0.03, 0.05, 0.12, 'triangle');
  }

  /** A High-Five: the clap and a bright pair of notes */
  highFive(): void {
    this.burst(2200, 1.2, 0.05, 0.4);
    this.burst(1400, 1.4, 0.04, 0.2, 0.012);
    [880, 1175].forEach((f, i) => this.ping(f, 0.16, 0.06, 0.05 + i * 0.07, 'triangle'));
  }

  /** The countdown: three short beeps, `go` is the long high one */
  beep(go = false): void {
    this.ping(go ? 1046 : 660, go ? 0.36 : 0.12, 0.08, 0, 'square');
  }

  /** The crate wakes up, and the one who takes it */
  crate(taken: boolean): void {
    if (taken) [784, 988, 1319].forEach((f, i) => this.ping(f, 0.18, 0.06, i * 0.06, 'triangle'));
    else this.chime(2);
  }

  /** A Pop-Up Exam Desk unfolding with a clack, or folding away */
  desk(open: boolean): void {
    this.clack(open ? 0.7 : 0.4, 1.6);
    this.burst(open ? 700 : 500, 1.5, 0.1, 0.12, 0.03);
  }

  /** A gulal drum bursting: a soft whoomph and powder in the air */
  drum(): void {
    this.ping(130, 0.3, 0.22, 0, 'sine', 55);
    this.burst(600, 0.7, 0.5, 0.22, 0.02, 'lowpass');
    this.burst(3000, 1, 0.4, 0.05, 0.05);
  }

  /**
   * New Year (seasons/newYear). A shell bursting: a low thump and its rumble, softer and later from afar (`g` 0..1 by distance, `delay`
   * the sound's travel); `crackle` the willow's and the finale's glitter after it
   */
  boom(g: number, delay = 0, crackle = false): void {
    if (!(g > 0.03)) return;
    this.ping(92, 0.55, 0.34 * g, delay, 'sine', 36);
    this.burst(240, 0.7, 0.95, 0.5 * g, delay, 'lowpass');
    this.burst(1500, 0.8, 0.1, 0.1 * g, delay);
    if (crackle) for (let i = 0; i < 9; i++) this.burst(2800 + Math.random() * 2600, 5, 0.025, 0.13 * g * (1 - i / 12), delay + 0.3 + i * 0.075 + Math.random() * 0.05);
  }

  /** A rocket's climb: a thin rising whistle over a hiss */
  rocketUp(g = 1): void {
    if (!(g > 0.03)) return;
    this.ping(700, 1.3, 0.03 * g, 0, 'triangle', 2300);
    this.hiss(1.2, 0.05 * g, 4200);
  }

  /** Filtered noise held for a while (a sparkler, a chakkar spinning, a flower pot), looping the half second of noise. Returns a stop */
  hiss(seconds: number, gain: number, freq = 5200): () => void {
    if (!this.ready || !(seconds > 0)) return () => {};
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(1e-4, t);
    g.gain.exponentialRampToValueAtTime(Math.max(1e-4, gain), t + 0.15);
    g.gain.setValueAtTime(Math.max(1e-4, gain), t + Math.max(0.2, seconds - 0.6));
    g.gain.exponentialRampToValueAtTime(1e-4, t + seconds);
    src.connect(filter).connect(g).connect(this.out!);
    src.start(t, Math.random() * 0.3);
    src.stop(t + seconds + 0.05);
    return () => {
      try {
        const now = ctx.currentTime;
        g.gain.cancelScheduledValues(now);
        g.gain.setValueAtTime(Math.max(1e-4, g.gain.value), now);
        g.gain.exponentialRampToValueAtTime(1e-4, now + 0.25);
        src.stop(now + 0.3);
      } catch {
        // already stopped
      }
    };
  }

  /** A wish lantern let go: a soft breath of flame and two high notes */
  lantern(): void {
    this.burst(700, 0.6, 0.5, 0.08, 0, 'lowpass');
    this.ping(1319, 1.2, 0.035, 0.12);
    this.ping(1760, 1.4, 0.025, 0.3);
  }

  /** Short buzz in the hand, on phones that can */
  buzz(ms: number): void {
    if (muted.get() || typeof navigator === 'undefined') return;
    // before the first tap the browser refuses (and logs an intervention): nothing to buzz yet
    const active = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
    if (active && !active.hasBeenActive) return;
    try {
      navigator.vibrate?.(ms);
    } catch {
      // some browsers refuse: nothing lost
    }
  }
}

export const sfx = new Sfx();

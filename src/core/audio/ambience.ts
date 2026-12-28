import type { DayPart } from '../scenic/dayPart';
import type { Landmark } from '../world/seats';
import { muted, sfx } from './sfx';

/** The parts of a soundscape, each 0 (silent) .. 1 */
export interface Mix {
  /** low air */
  breeze: number;
  /** leaves in that air */
  leaves: number;
  water: number;
  crickets: number;
  birds: number;
  /** a tea stall: voices too far off to follow, now and then a glass */
  murmur: number;
  /** wind chimes: a warm high shimmer now and then (APJ Space at Christmas) */
  chimes?: number;
  /** a stadium crowd: a low murmur that swells (Ground League) */
  crowd?: number;
  /** a festival drum pulse, 0 silent .. 1 driving (the countdown, the last points) */
  drum?: number;
  /** rain on the leaves and the ground, 0 none .. 1 a downpour */
  rain?: number;
}

const AT: Record<Landmark, Mix> = {
  apj: { breeze: 0.8, leaves: 0.35, water: 0, crickets: 0.8, birds: 0.5, murmur: 0.15 },
  pond: { breeze: 0.55, leaves: 0.35, water: 1, crickets: 1, birds: 1, murmur: 0 },
  courtyard: { breeze: 0.75, leaves: 0.4, water: 0, crickets: 0.6, birds: 0.6, murmur: 0.3 },
  canteen: { breeze: 0.4, leaves: 0.15, water: 0, crickets: 0.4, birds: 0.35, murmur: 1 },
  park: { breeze: 0.6, leaves: 0.9, water: 0, crickets: 0.9, birds: 0.9, murmur: 0 },
  // under the shade trees at the park edge, a road and a gate a little way off
  steps: { breeze: 0.6, leaves: 0.8, water: 0, crickets: 0.85, birds: 0.85, murmur: 0.15 },
  // open sky over the earth, the shade trees rustling behind, a game somewhere far off
  ground: { breeze: 1, leaves: 0.6, water: 0, crickets: 0.8, birds: 0.7, murmur: 0.2 },
  // under the dome in the garden: leaves round it, a little company, the road beyond the balustrade
  vip: { breeze: 0.5, leaves: 0.55, water: 0, crickets: 0.75, birds: 0.6, murmur: 0.4 },
};
const DURING: Record<DayPart, Partial<Mix>> = {
  morning: { birds: 1, crickets: 0, breeze: 0.8, murmur: 0.8 },
  day: { birds: 0.45, crickets: 0, murmur: 1 },
  golden: { birds: 0.6, crickets: 0.35, murmur: 1 },
  night: { birds: 0, crickets: 1, murmur: 0.45 },
};

/** What you hear on a bench at this hour */
export function soundscape(landmark: Landmark, part: DayPart): Mix {
  const mix = { ...AT[landmark] };
  for (const [k, v] of Object.entries(DURING[part]) as Array<[keyof Mix, number]>) mix[k] *= v;
  return mix;
}

const LEVEL = 0.85;
const FADE_IN = 1.3;
const FADE_OUT = 0.35;
const NOISE_SECONDS = 5;

/**
 * A quiet place, synthesised: filtered noise for air, leaves and water, two thin tones for crickets, and small events (a bird, a drop, a
 * glass) thrown in at random. No files and no loops you could hear. Follows the mute switch, and goes silent in a hidden tab.
 */
export class Ambience {
  constructor(private readonly loudness = LEVEL) {}
  private mix: Mix | null = null;
  private drumGain: GainNode | null = null;
  private crowdGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private nextBeat = 0;
  private beat = 0;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private sources: AudioScheduledSourceNode[] = [];
  private timer = 0;
  private unhook: Array<() => void> = [];
  private ducked = false;

  /** Call after sfx.unlock(): without a tap or a key there is no sound yet, and this does nothing */
  start(mix: Mix): void {
    this.stop();
    const bus = sfx.bus();
    if (!bus) return;
    try {
      const { ctx, out } = bus;
      if (this.ctx !== ctx) this.noise = null;
      this.ctx = ctx;
      const master = ctx.createGain();
      master.gain.value = 0;
      master.connect(out);
      this.master = master;
      this.mix = { ...mix };
      this.air(mix);
      if (mix.water > 0) this.ripples(mix.water);
      if (mix.crickets > 0) this.cricketsIn(mix.crickets);
      if (mix.murmur > 0) this.voices(mix.murmur);
      if ((mix.crowd ?? 0) > 0) this.crowdIn(mix.crowd ?? 0);
      if (mix.drum !== undefined) this.drumIn(mix.drum);
      if (mix.rain) this.rainIn(mix.rain);
      let tick = 0;
      this.timer = window.setInterval(() => {
        this.pulse();
        if (++tick % 7 === 0 && this.mix) this.sprinkle(this.mix);
      }, 100);
      const onVisible = () => {
        if (!document.hidden) void ctx.resume().catch(() => undefined);
        this.level();
      };
      document.addEventListener('visibilitychange', onVisible);
      this.unhook = [muted.subscribe(() => this.level()), () => document.removeEventListener('visibilitychange', onVisible)];
      this.level();
    } catch {
      this.stop(); // a browser without one of these nodes: sit in silence
    }
  }

  /** Change the layers that come and go (birds, chimes, the drum) without starting over */
  tune(change: Partial<Pick<Mix, 'birds' | 'chimes' | 'drum' | 'crowd' | 'rain'>>): void {
    if (!this.mix) return;
    Object.assign(this.mix, change);
    const ctx = this.ctx;
    if (ctx && change.rain !== undefined) {
      if (!this.rainGain && change.rain > 0) this.rainIn(change.rain);
      else this.rainGain?.gain.setTargetAtTime(change.rain, ctx.currentTime, 2.5);
    }
    if (ctx && this.drumGain && change.drum !== undefined) this.drumGain.gain.setTargetAtTime(Math.max(0, change.drum) * 0.9, ctx.currentTime, 0.6);
    if (ctx && this.crowdGain && change.crowd !== undefined) this.crowdGain.gain.setTargetAtTime(Math.max(0, change.crowd), ctx.currentTime, 0.8);
  }

  /** The crowd lifts for a moment (a soak in Ground League) */
  cheer(strength = 1): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.noise || !this.mix?.crowd || ctx.state !== 'running' || muted.get() || document.hidden) return;
    const t = ctx.currentTime + 0.02;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.9 + Math.random() * 0.2;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900 + Math.random() * 300;
    filter.Q.value = 0.7;
    const g = ctx.createGain();
    const peak = 0.12 * Math.min(1, strength) * this.mix.crowd;
    g.gain.setValueAtTime(1e-4, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.35);
    g.gain.exponentialRampToValueAtTime(1e-4, t + 1.8);
    src.connect(filter).connect(g).connect(this.master);
    src.start(t, Math.random() * 3);
    src.stop(t + 1.9);
  }

  stop(): void {
    window.clearInterval(this.timer);
    this.unhook.splice(0).forEach((off) => off());
    this.mix = null;
    this.drumGain = null;
    this.crowdGain = null;
    this.rainGain = null;
    const { ctx, master, sources } = this;
    this.master = null;
    this.sources = [];
    this.ducked = false;
    if (!ctx || !master) return;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(0, ctx.currentTime, FADE_OUT);
    const end = ctx.currentTime + FADE_OUT * 6;
    sources.forEach((s) => s.stop(end));
    window.setTimeout(() => master.disconnect(), FADE_OUT * 7000);
  }

  /** Steps back while a recorded voice speaks (voiceClips.ts) */
  duck(on: boolean): void {
    this.ducked = on;
    this.level();
  }

  private level(): void {
    if (!this.ctx || !this.master) return;
    const quiet = muted.get() || document.hidden;
    this.master.gain.cancelScheduledValues(this.ctx.currentTime);
    this.master.gain.setTargetAtTime(quiet ? 0 : this.ducked ? this.loudness * 0.4 : this.loudness, this.ctx.currentTime, quiet ? 0.08 : FADE_IN);
  }

  private source(node: AudioScheduledSourceNode): void {
    node.start();
    this.sources.push(node);
  }

  /** Endless noise through a filter, into a gain of its own */
  private hiss(type: BiquadFilterType, freq: number, q: number, gain: number): { filter: BiquadFilterNode; gain: GainNode } {
    const ctx = this.ctx!;
    if (!this.noise) {
      this.noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * NOISE_SECONDS), ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    src.playbackRate.value = 0.85 + Math.random() * 0.3; // two layers never repeat together
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(filter).connect(g).connect(this.master!);
    this.source(src);
    return { filter, gain: g };
  }

  /** Slow wave on any setting */
  private sway(param: AudioParam, hz: number, depth: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.frequency.value = hz;
    const g = ctx.createGain();
    g.gain.value = depth;
    osc.connect(g).connect(param);
    this.source(osc);
  }

  private air({ breeze, leaves }: Mix): void {
    if (breeze > 0) {
      const low = this.hiss('lowpass', 460, 0.4, 0.42 * breeze);
      this.sway(low.gain.gain, 0.071, 0.18 * breeze);
      this.sway(low.filter.frequency, 0.113, 170);
    }
    if (leaves > 0) {
      const high = this.hiss('bandpass', 3400, 0.5, 0.045 * leaves);
      this.sway(high.gain.gain, 0.137, 0.026 * leaves);
      this.sway(high.gain.gain, 0.43, 0.012 * leaves);
    }
  }

  private ripples(amount: number): void {
    const body = this.hiss('bandpass', 620, 1.1, 0.26 * amount);
    this.sway(body.filter.frequency, 0.29, 210);
    this.sway(body.gain.gain, 0.47, 0.11 * amount);
    const shine = this.hiss('bandpass', 2100, 2.4, 0.07 * amount);
    this.sway(shine.filter.frequency, 0.61, 500);
    this.sway(shine.gain.gain, 0.83, 0.045 * amount);
  }

  /** Two of them, a little out of step: a thin tone that trembles, let through in short bursts */
  private cricketsIn(amount: number): void {
    const ctx = this.ctx!;
    for (const [tone, tremble, chirp] of [[4150, 31, 0.83], [4620, 27, 0.61]]) {
      const osc = ctx.createOscillator();
      osc.frequency.value = tone;
      const flutter = ctx.createGain();
      flutter.gain.value = 0.5;
      this.sway(flutter.gain, tremble, 0.5);
      const gate = ctx.createGain();
      gate.gain.value = 0.008 * amount;
      this.sway(gate.gain, chirp, 0.008 * amount);
      osc.connect(flutter).connect(gate).connect(this.master!);
      this.source(osc);
    }
  }

  /** Rain: a broad soft hiss on the leaves, a lower patter on the ground, neither ever quite even */
  private rainIn(amount: number): void {
    const ctx = this.ctx!;
    const bus = ctx.createGain();
    bus.gain.value = 0;
    bus.gain.setTargetAtTime(amount, ctx.currentTime, 2.5);
    bus.connect(this.master!);
    this.rainGain = bus;
    const master = this.master;
    this.master = bus;
    const leaves = this.hiss('bandpass', 5200, 0.35, 0.085);
    this.sway(leaves.gain.gain, 0.19, 0.016);
    const ground = this.hiss('bandpass', 1450, 0.5, 0.1);
    this.sway(ground.gain.gain, 0.11, 0.02);
    this.sway(ground.filter.frequency, 0.23, 260);
    this.master = master;
  }

  /** Thunder a long way off: a low roll that takes its time to go */
  thunder(): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.noise || ctx.state !== 'running' || muted.get() || document.hidden) return;
    const t = ctx.currentTime + 0.05;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    src.playbackRate.value = 0.5;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(190, t);
    f.frequency.exponentialRampToValueAtTime(70, t + 4.5);
    const g = ctx.createGain();
    g.gain.setValueAtTime(1e-4, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.5);
    g.gain.exponentialRampToValueAtTime(0.2, t + 1.3);
    g.gain.exponentialRampToValueAtTime(0.32, t + 1.9);
    g.gain.exponentialRampToValueAtTime(1e-4, t + 5);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random() * 3);
    src.stop(t + 5.1);
  }

  /** A stadium: a deep rumble of voices that breathes, with a brighter chatter over it */
  private crowdIn(amount: number): void {
    const ctx = this.ctx!;
    const bus = ctx.createGain();
    bus.gain.value = amount;
    bus.connect(this.master!);
    this.crowdGain = bus;
    const master = this.master;
    this.master = bus; // the hiss layers below go through the crowd's own level
    const low = this.hiss('bandpass', 420, 0.9, 0.3);
    this.sway(low.gain.gain, 0.17, 0.1);
    this.sway(low.filter.frequency, 0.07, 90);
    const chatter = this.hiss('bandpass', 1250, 1.6, 0.07);
    this.sway(chatter.gain.gain, 1.3, 0.035);
    this.sway(chatter.gain.gain, 0.31, 0.03);
    this.master = master;
  }

  /** The festival drum: its own level (tuned live), hits scheduled a little ahead by pulse() */
  private drumIn(level: number): void {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.value = Math.max(0, level) * 0.9;
    g.connect(this.master!);
    this.drumGain = g;
    this.nextBeat = ctx.currentTime + 0.1;
    this.beat = 0;
  }

  /** A low thump with a slap on top: dhol-like, synthesised */
  private hit(t: number, accent: boolean): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(accent ? 92 : 120, t);
    osc.frequency.exponentialRampToValueAtTime(accent ? 46 : 70, t + 0.18);
    const g = ctx.createGain();
    g.gain.setValueAtTime(1e-4, t);
    g.gain.exponentialRampToValueAtTime(accent ? 0.5 : 0.26, t + 0.006);
    g.gain.exponentialRampToValueAtTime(1e-4, t + (accent ? 0.34 : 0.2));
    osc.connect(g).connect(this.drumGain!);
    osc.start(t);
    osc.stop(t + 0.4);
    if (!this.noise) return;
    const slap = ctx.createBufferSource();
    slap.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = accent ? 1800 : 2600;
    f.Q.value = 1.2;
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(accent ? 0.16 : 0.09, t);
    sg.gain.exponentialRampToValueAtTime(1e-4, t + 0.07);
    slap.connect(f).connect(sg).connect(this.drumGain!);
    slap.start(t, Math.random() * 2);
    slap.stop(t + 0.08);
  }

  /** Keeps the drum's beat: 132 a minute, accent on one and three, a quick double on the last eighth */
  private pulse(): void {
    const ctx = this.ctx;
    if (!ctx || !this.drumGain || !this.mix || ctx.state !== 'running') return;
    if ((this.mix.drum ?? 0) <= 0.01 || muted.get() || document.hidden) {
      this.nextBeat = Math.max(this.nextBeat, ctx.currentTime + 0.05);
      return;
    }
    const step = 60 / 132 / 2;
    if (this.nextBeat < ctx.currentTime) this.nextBeat = ctx.currentTime + 0.05;
    while (this.nextBeat < ctx.currentTime + 0.25) {
      const k = this.beat % 8;
      if (k % 2 === 0 || k === 7) this.hit(this.nextBeat, k === 0 || k === 4);
      this.nextBeat += step;
      this.beat++;
    }
  }

  private voices(amount: number): void {
    const low = this.hiss('bandpass', 340, 1.4, 0.34 * amount);
    this.sway(low.gain.gain, 1.9, 0.12 * amount);
    this.sway(low.gain.gain, 0.37, 0.11 * amount);
    const mid = this.hiss('bandpass', 760, 2.2, 0.13 * amount);
    this.sway(mid.gain.gain, 2.7, 0.06 * amount);
    this.sway(mid.filter.frequency, 0.9, 190);
  }

  private note(from: number, to: number, seconds: number, gain: number, delay = 0): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime + 0.02 + delay;
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + seconds);
    const g = ctx.createGain();
    g.gain.setValueAtTime(1e-4, t);
    g.gain.exponentialRampToValueAtTime(gain, t + seconds * 0.25);
    g.gain.exponentialRampToValueAtTime(1e-4, t + seconds);
    osc.connect(g).connect(this.master!);
    osc.start(t);
    osc.stop(t + seconds + 0.03);
  }

  /** Now and then a bird, a drop, a glass or a chime */
  private sprinkle(mix: Mix): void {
    if (!this.ctx || !this.master || this.ctx.state !== 'running' || document.hidden || muted.get()) return;
    if (Math.random() < 0.22 * (mix.chimes ?? 0)) {
      // a few notes of a pentatonic chime, each with a soft inharmonic partial
      const scale = [1568, 1760, 2093, 2349, 2637, 3136];
      const n = 1 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) {
        const f = scale[Math.floor(Math.random() * scale.length)];
        this.note(f, f * 0.998, 1.6, 0.011, i * (0.12 + Math.random() * 0.2));
        this.note(f * 2.76, f * 2.75, 0.7, 0.0025, i * (0.12 + Math.random() * 0.2));
      }
    }
    if (Math.random() < 0.05 * (mix.crowd ?? 0)) this.cheer(0.5);
    if (Math.random() < 0.16 * mix.birds) {
      const tone = 2500 + Math.random() * 1500;
      const notes = 2 + Math.floor(Math.random() * 3);
      const up = Math.random() < 0.5 ? 1.22 : 0.84;
      for (let i = 0; i < notes; i++) this.note(tone * (1 + i * 0.03), tone * up, 0.09 + Math.random() * 0.07, 0.016 + Math.random() * 0.012, i * 0.17);
    }
    if (Math.random() < 0.3 * mix.water) {
      const tone = 420 + Math.random() * 420;
      this.note(tone, tone * 1.7, 0.07, 0.03);
    }
    if (Math.random() < 0.13 * mix.murmur) {
      this.note(2750, 2740, 0.22, 0.02);
      this.note(4180, 4170, 0.13, 0.01);
    }
  }
}

export const ambience = new Ambience();

/** The world's own soundscape while you walk or play (audio/worldAmbience.ts), quieter than a bench's */
export const roamAmbience = new Ambience(0.5);

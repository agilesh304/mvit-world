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
class Ambience {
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
      this.air(mix);
      if (mix.water > 0) this.ripples(mix.water);
      if (mix.crickets > 0) this.cricketsIn(mix.crickets);
      if (mix.murmur > 0) this.voices(mix.murmur);
      this.timer = window.setInterval(() => this.sprinkle(mix), 700);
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

  stop(): void {
    window.clearInterval(this.timer);
    this.unhook.splice(0).forEach((off) => off());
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
    this.master.gain.setTargetAtTime(quiet ? 0 : this.ducked ? LEVEL * 0.4 : LEVEL, this.ctx.currentTime, quiet ? 0.08 : FADE_IN);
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

  /** Now and then a bird, a drop or a glass */
  private sprinkle(mix: Mix): void {
    if (!this.ctx || !this.master || this.ctx.state !== 'running' || document.hidden || muted.get()) return;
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

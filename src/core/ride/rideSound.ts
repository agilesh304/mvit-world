import { duckMusic, holdMusicDuck } from '../audio/musicDuck';
import { muted, sfx } from '../audio/sfx';
import { DRIVE_SPECS, type MountId } from './drive';
import { ENGINES, FREEWHEEL, SHUT, START_AGAIN, SYNTH_RATE, dustSound, engineLoop, engineStart, engineStop, freewheelLoop, hornSound, landSound, spillSound, squealLoop, type EngineId, type HornId } from './rideSynth';
import { MIX, engineLevel, engineTone } from './rideMix';
import type { TrafficKind } from './rideRules';

/**
 * What a ride sounds like: the machines' voices (rideSynth.ts) given gears, a throttle and a road. An engine is five loops from its idle to flat out, each kept
 * near the pace it was made at and faded into the next, so it climbs like one engine; its gears, so it sings up, drops and sings again; the throttle
 * shut at speed, and it misses and crackles. A cycle only ticks and hums. Everything goes through the game's one sound switch (sfx.ts `muted`), nothing
 * plays until a tap has opened the sound, the music steps back while an engine runs, and all of it stops with `stop`
 */
export interface RideSound {
  /** every frame: the speed (units a second), the throttle 0..1, how much the tyres slide 0..1, grass under them, the boost, the wheels off the ground, whether it runs at all */
  run(kind: MountId, o: { speed: number; gas: number; skid: number; grass: boolean; boosting: boolean; air?: boolean; on: boolean }): void;
  /** the kick-start (`again`: only the second try, after a spill), and switched off */
  wake(kind: MountId, again?: boolean): void;
  still(kind: MountId): void;
  horn(kind: MountId): void;
  pass(side: 1 | -1, strength: number, oncoming: boolean): void;
  bump(): void;
  /** against a wall or a kerb, 0..1 */
  thud(hard: number): void;
  /** a hump or a kerb under the wheels, 0..1 */
  jolt(hard: number): void;
  /** down again after a leap, 0..1; over it goes; dusted off */
  land(kind: MountId, hard: number): void;
  spill(kind: MountId): void;
  dust(): void;
  /** someone you are in the way of */
  toot(vehicle: TrafficKind, side: number): void;
  goal(mult: number): void;
  boost(): void;
  bell(): void;
  stop(): void;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// ---------------------------------------------------------------- the sounds, made once each and kept
const made = new Map<string, AudioBuffer>();
let madeFor: AudioContext | null = null;
function sound(ctx: AudioContext, name: string, make: () => Float32Array): AudioBuffer {
  if (madeFor !== ctx) {
    made.clear();
    madeFor = ctx;
  }
  let b = made.get(name);
  if (!b) {
    const x = make();
    b = ctx.createBuffer(1, x.length, SYNTH_RATE);
    b.getChannelData(0).set(x);
    made.set(name, b);
  }
  return b;
}
/** A phone's own speaker has nothing under some 300 Hz: there the overtones are brought up, so a putt is still a putt */
const small = (): boolean => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches === true;

/** One horn (a cycle's is its bell), once: `far` 0 here .. 1 across the campus; `side` -1 left .. 1 right. Returns how long it sounds, 0 when nothing does */
export function blowHorn(id: HornId, far = 0, side = 0): number {
  const bus = sfx.bus();
  if (!bus || bus.ctx.state !== 'running' || muted.get()) return 0;
  const { ctx, out } = bus;
  const src = ctx.createBufferSource();
  src.buffer = sound(ctx, `horn ${id}`, () => hornSound(id));
  const dull = ctx.createBiquadFilter();
  dull.type = 'lowpass';
  dull.frequency.value = 9000 - 6800 * clamp(far, 0, 1);
  const g = ctx.createGain();
  g.gain.value = MIX.horn[id] * (1 - 0.78 * clamp(far, 0, 1));
  src.connect(dull).connect(g);
  if (side && typeof ctx.createStereoPanner === 'function') {
    const p = ctx.createStereoPanner();
    p.pan.value = clamp(side, -1, 1) * 0.7;
    g.connect(p).connect(out);
  } else g.connect(out);
  src.start();
  return src.buffer.duration;
}

// ---------------------------------------------------------------- the ride
interface Engine {
  id: EngineId;
  loops: Array<{ rate: number; src: AudioBufferSourceNode; gain: GainNode }>;
  shut: { src: AudioBufferSourceNode; gain: GainNode } | null;
  tone: BiquadFilterNode;
  level: GainNode;
  /** 0 at the idle .. 1 flat out; the gear; until when the clutch is in; from when it runs by itself */
  rev: number;
  gear: number;
  clutch: number;
  from: number;
}
/** How far along the pace each gear begins, and how far its revs have dropped when it does */
const THREE = [{ at: 0, low: 0.16 }, { at: 0.33, low: 0.5 }, { at: 0.66, low: 0.64 }] as const;
/** The motorbike has five, and is in the last by eighty */
const GEARS: Record<EngineId, ReadonlyArray<{ at: number; low: number }>> = { scooter: THREE, auto: THREE, moto: [{ at: 0, low: 0.16 }, { at: 0.17, low: 0.46 }, { at: 0.34, low: 0.55 }, { at: 0.53, low: 0.62 }, { at: 0.75, low: 0.68 }] };

export function createRideSound(): RideSound {
  let nodes: { ctx: AudioContext; out: AudioNode; master: GainNode; road: AudioNode; wind: GainNode; windTone: BiquadFilterNode; rush: GainNode; squeal: { src: AudioBufferSourceNode; gain: GainNode }; tick: { src: AudioBufferSourceNode; gain: GainNode }; noise: AudioBuffer; stops: AudioBufferSourceNode[] } | null = null;
  let engine: Engine | null = null;
  let done = false;
  let last = 0;
  let timer = 0;
  /** until when your own horn has the word */
  let hush = 0;

  const open = () => {
    if (nodes || done) return nodes;
    const bus = sfx.bus();
    if (!bus || bus.ctx.state !== 'running') return null;
    const { ctx, out } = bus;
    const master = ctx.createGain();
    master.gain.value = 0;
    const shelf = ctx.createBiquadFilter();
    shelf.type = 'highshelf';
    shelf.frequency.value = MIX.shelf.hz;
    shelf.gain.value = small() ? MIX.shelf.small : MIX.shelf.big;
    master.connect(shelf).connect(out);
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const stops: AudioBufferSourceNode[] = [];
    const loop = (buffer: AudioBuffer): AudioBufferSourceNode => {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.start();
      stops.push(src);
      return src;
    };
    const quiet = () => {
      const g = ctx.createGain();
      g.gain.value = 0;
      return g;
    };
    const src = loop(noise);
    const windTone = ctx.createBiquadFilter();
    windTone.type = 'bandpass';
    windTone.frequency.value = 500;
    windTone.Q.value = 0.6;
    const wind = quiet();
    src.connect(windTone).connect(wind).connect(master);
    // grass and gravel under the wheels
    const low = ctx.createBiquadFilter();
    low.type = 'bandpass';
    low.frequency.value = 420;
    low.Q.value = 0.7;
    const rush = quiet();
    src.connect(low).connect(rush).connect(master);
    const squeal = { src: loop(sound(ctx, 'squeal', squealLoop)), gain: quiet() };
    squeal.src.connect(squeal.gain).connect(master);
    const tick = { src: loop(sound(ctx, 'freewheel', freewheelLoop)), gain: quiet() };
    tick.src.connect(tick.gain).connect(master);
    nodes = { ctx, out, master, road: shelf, wind, windTone, rush, squeal, tick, noise, stops };
    return nodes;
  };

  const drop = (e: Engine | null) => {
    if (!e || !nodes) return;
    const t = nodes.ctx.currentTime;
    e.level.gain.setTargetAtTime(0, t, 0.05);
    for (const s of [...e.loops.map((l) => l.src), ...(e.shut ? [e.shut.src] : [])]) try { s.stop(t + 0.4); } catch { /* it had stopped */ }
  };
  /** The engine's loops, one a breath: the kick-start covers the making of them */
  const build = (id: EngineId, from: number): Engine | null => {
    const n = open();
    if (!n) return null;
    if (engine?.id === id) {
      engine.from = from;
      return engine;
    }
    drop(engine);
    window.clearTimeout(timer);
    const tone = n.ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 2400;
    tone.Q.value = 0.4;
    const level = n.ctx.createGain();
    level.gain.value = 0;
    tone.connect(level).connect(n.master);
    const e: Engine = { id, loops: [], shut: null, tone, level, rev: 0, gear: 0, clutch: 0, from };
    const add = (name: string, make: () => Float32Array) => {
      const src = n.ctx.createBufferSource();
      src.buffer = sound(n.ctx, name, make);
      src.loop = true;
      const gain = n.ctx.createGain();
      gain.gain.value = 0;
      src.connect(gain).connect(tone);
      src.start();
      return { src, gain };
    };
    const rates = [...ENGINES[id].loops];
    const next = () => {
      if (done || engine !== e) return;
      const rate = rates.shift();
      if (rate !== undefined) e.loops.push({ rate, ...add(`${id} ${rate}`, () => engineLoop(id, rate)) });
      else {
        e.shut = add(`${id} shut`, () => engineLoop(id, SHUT[id], true));
        return;
      }
      timer = window.setTimeout(next, 30);
    };
    engine = e;
    next();
    return e;
  };

  const ok = () => {
    const n = open();
    return n && !muted.get() ? n : null;
  };
  /** A made sound, once */
  const play = (name: string, make: () => Float32Array, gain: number, offset = 0, rate = 1) => {
    const n = ok();
    if (!n) return;
    const src = n.ctx.createBufferSource();
    src.buffer = sound(n.ctx, name, make);
    src.playbackRate.value = rate;
    const g = n.ctx.createGain();
    g.gain.value = gain;
    src.connect(g).connect(n.road);
    src.start(0, offset);
  };
  const ping = (freq: number, seconds: number, gain: number, delay = 0, type: OscillatorType = 'sine', to = freq) => {
    const n = ok();
    if (!n) return;
    const t = n.ctx.currentTime + delay;
    const o = n.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to !== freq) o.frequency.exponentialRampToValueAtTime(to, t + seconds);
    const g = n.ctx.createGain();
    g.gain.setValueAtTime(1e-4, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.setValueAtTime(gain, t + seconds * 0.6);
    g.gain.exponentialRampToValueAtTime(1e-4, t + seconds);
    o.connect(g).connect(n.out);
    o.start(t);
    o.stop(t + seconds + 0.03);
  };
  const noise = (from: number, to: number, seconds: number, gain: number, pan = 0, delay = 0) => {
    const n = ok();
    if (!n) return;
    const t = n.ctx.currentTime + delay;
    const s = n.ctx.createBufferSource();
    s.buffer = n.noise;
    const f = n.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 0.9;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + seconds);
    const g = n.ctx.createGain();
    g.gain.setValueAtTime(1e-4, t);
    g.gain.exponentialRampToValueAtTime(gain, t + seconds * 0.3);
    g.gain.exponentialRampToValueAtTime(1e-4, t + seconds);
    s.connect(f).connect(g);
    if (pan && typeof n.ctx.createStereoPanner === 'function') {
      const p = n.ctx.createStereoPanner();
      p.pan.setValueAtTime(pan * 0.5, t);
      p.pan.linearRampToValueAtTime(pan, t + seconds);
      g.connect(p).connect(n.out);
    } else g.connect(n.out);
    s.start(t, Math.random() * 0.4, seconds + 0.02);
  };

  /** The engine this frame: its revs from the throttle and the wheels, and the loops either side of them */
  const turnOver = (e: Engine, ctx: AudioContext, dt: number, k: number, gas: number, boosting: boolean, air: boolean) => {
    const t = ctx.currentTime;
    const v = ENGINES[e.id];
    const gears = GEARS[e.id];
    // up a gear as it gathers pace, down again a little later; the clutch in between
    const up = e.gear < gears.length - 1 && k > gears[e.gear + 1].at + 0.03 && gas > 0.2;
    const down = e.gear > 0 && k < gears[e.gear].at - 0.07;
    if (up || down) {
      e.gear += up ? 1 : -1;
      e.clutch = up ? 0.14 : 0.05;
    }
    e.clutch = Math.max(0, e.clutch - dt);
    const g = gears[e.gear];
    const end = gears[e.gear + 1]?.at ?? 1;
    const along = clamp((k - g.at) / (end - g.at), 0, 1.15);
    const wheels = k < 0.02 ? 0 : g.low + (1 - g.low) * along;
    // standing, the clutch slips and the throttle has the engine to itself; off the ground there is nothing to push against
    const want = e.clutch > 0 ? 0.36 : air ? wheels * 0.6 + 0.62 * gas : Math.max(wheels * (0.72 + 0.28 * gas), 0.44 * gas);
    e.rev += (want - e.rev) * (1 - Math.exp(-dt / (want > e.rev ? 0.075 : 0.16)));
    const flat = boosting ? v.boost : v.top;
    const firing = v.loops[0] + (flat - v.loops[0]) * clamp(e.rev, 0, 1.12);
    const closed = clamp((1 - gas * 3) * (e.rev - 0.24) * 2.4, 0, 0.85);
    const on = e.loops.length;
    let i = 0;
    while (i < on - 2 && firing > e.loops[i + 1].rate) i++;
    const mix = on > 1 ? clamp(Math.log(firing / e.loops[i].rate) / Math.log(e.loops[i + 1].rate / e.loops[i].rate), 0, 1) : 0;
    e.loops.forEach((l, j) => {
      const share = j === i ? Math.cos((mix * Math.PI) / 2) : j === i + 1 ? Math.sin((mix * Math.PI) / 2) : 0;
      l.gain.gain.setTargetAtTime(share * (1 - closed), t, 0.025);
      if (share > 0) l.src.playbackRate.setTargetAtTime(clamp(firing / l.rate, 0.45, 2.4), t, 0.02);
    });
    if (e.shut) {
      e.shut.gain.gain.setTargetAtTime(closed * 0.95, t, 0.04);
      e.shut.src.playbackRate.setTargetAtTime(clamp(firing / SHUT[e.id], 0.45, 2.2), t, 0.03);
    }
    e.tone.frequency.setTargetAtTime(engineTone(gas, e.rev), t, 0.05);
    const loud = engineLevel(e.id, gas, e.rev) * (e.clutch > 0 ? 0.6 : 1) * (t < hush ? MIX.hush.engine : 1);
    e.level.gain.setTargetAtTime(t < e.from ? 0 : loud, t, t < e.from ? 0.02 : 0.05);
  };

  return {
    run(kind, { speed, gas, skid, grass, boosting, air = false, on }) {
      const n = open();
      if (!n) return;
      const t = n.ctx.currentTime;
      const dt = clamp(t - last, 0, 0.1);
      last = t;
      const k = Math.min(1.4, Math.abs(speed) / DRIVE_SPECS[kind].cruise);
      const cycle = kind === 'cycle';
      n.master.gain.setTargetAtTime(on && !muted.get() ? 1 : 0, t, 0.05);
      if (!cycle && on && engine?.id !== kind) build(kind, t);
      if (engine) {
        if (cycle || !on) engine.level.gain.setTargetAtTime(0, t, 0.06);
        else turnOver(engine, n.ctx, dt, k, clamp(gas, 0, 1), boosting, air);
      }
      holdMusicDuck('ride', on && !cycle && !muted.get() ? MIX.duck : null);
      const pace = cycle ? k * 0.6 : k;
      n.wind.gain.setTargetAtTime(0.01 + 0.085 * pace * pace + (boosting ? 0.09 : 0) + (air ? 0.05 : 0), t, 0.2);
      n.windTone.frequency.setTargetAtTime(380 + 500 * k + (boosting ? 500 : 0), t, 0.2);
      n.rush.gain.setTargetAtTime(air ? 0 : (grass ? 0.17 : cycle ? 0.03 : 0.012) * Math.min(1, k * 1.6), t, 0.05);
      n.squeal.gain.gain.setTargetAtTime(grass || air ? 0 : (cycle ? 0.5 : 0.7) * Math.pow(clamp(skid, 0, 1), 1.3) * Math.min(1, k * 2.2), t, 0.045);
      n.squeal.src.playbackRate.setTargetAtTime((cycle ? 1.25 : kind === 'auto' ? 0.84 : 1) * (0.88 + 0.2 * clamp(skid, 0, 1)), t, 0.08);
      // the freewheel ticks while nobody pedals
      n.tick.gain.gain.setTargetAtTime(cycle && gas < 0.1 && k > 0.04 ? 0.8 : 0, t, 0.03);
      if (cycle) n.tick.src.playbackRate.setTargetAtTime(clamp((Math.abs(speed) * 2.7) / FREEWHEEL.rate, 0.2, 2.4), t, 0.05);
    },
    wake(kind, again = false) {
      if (kind === 'cycle') return void sfx.cycleOn();
      const n = open();
      if (!n) return;
      const skip = again ? START_AGAIN[kind] : 0;
      const start = sound(n.ctx, `${kind} start`, () => engineStart(kind));
      build(kind, n.ctx.currentTime + start.duration - skip - 0.16);
      if (engine) Object.assign(engine, { rev: 0.06, gear: 0, clutch: 0 });
      play(`${kind} start`, () => engineStart(kind), MIX.start, skip);
    },
    still(kind) {
      if (kind === 'cycle') return;
      if (engine && nodes) {
        engine.from = Infinity;
        engine.level.gain.setTargetAtTime(0, nodes.ctx.currentTime, 0.03);
      }
      play(`${kind} stop`, () => engineStop(kind), MIX.stop);
      holdMusicDuck('ride', null);
    },
    horn(kind) {
      const long = blowHorn(kind);
      if (!long) return;
      hush = (nodes?.ctx.currentTime ?? 0) + long * 0.8;
      duckMusic(MIX.hush.music, long);
    },
    pass(side, strength, oncoming) {
      noise(oncoming ? 900 : 700, oncoming ? 240 : 380, oncoming ? 0.34 : 0.42, 0.25 + 0.3 * strength, side);
      ping(980 + 260 * strength, 0.09, 0.09, 0.02, 'triangle', 1500 + 300 * strength);
    },
    bump() {
      noise(420, 110, 0.32, 0.6);
      ping(150, 0.2, 0.35, 0, 'sine', 62);
      ping(520, 0.16, 0.12, 0.06, 'triangle', 300);
    },
    thud(hard) {
      noise(260 + 160 * hard, 90, 0.16 + 0.12 * hard, 0.2 + 0.42 * hard);
      ping(120, 0.12 + 0.08 * hard, 0.12 + 0.24 * hard, 0, 'sine', 55);
    },
    jolt(hard) {
      ping(92, 0.1, 0.14 + 0.16 * hard, 0, 'sine', 48);
      noise(700, 260, 0.09, 0.05 + 0.08 * hard, 0, 0.02);
    },
    land(kind, hard) {
      play(`${kind} land`, () => landSound(kind), 0.35 + 0.9 * clamp(hard, 0, 1), 0, 1.12 - 0.2 * clamp(hard, 0, 1));
    },
    spill(kind) {
      play(`${kind} spill`, () => spillSound(kind), 1.25);
    },
    dust() {
      play('dust', dustSound, 1);
    },
    toot(vehicle, side) {
      if (vehicle === 'cycle') for (const d of [0, 0.12]) ping(1760, 0.16, 0.08, d, 'triangle', 1725);
      else if (ok()) blowHorn(vehicle === 'bike' ? 'scooter' : vehicle === 'lorry' ? 'bus' : vehicle, 0.45, side);
    },
    goal(mult) {
      [659, 784, 988, 1319].forEach((f, i) => ping(f * (1 + 0.02 * (mult - 1)), 0.2, 0.17, i * 0.07, 'triangle'));
      noise(3200, 6400, 0.4, 0.07, 0, 0.1);
    },
    boost() {
      noise(300, 2200, 0.55, 0.32);
      ping(180, 0.4, 0.12, 0, 'sawtooth', 420);
    },
    bell() {
      // the college bell: a hand on an iron rail, eight strokes
      for (let i = 0; i < 8; i++) {
        ping(1180, 0.32, 0.17, i * 0.17, 'triangle', 1165);
        ping(2870, 0.18, 0.07, i * 0.17, 'sine');
      }
    },
    stop() {
      done = true;
      window.clearTimeout(timer);
      holdMusicDuck('ride', null);
      const n = nodes;
      if (!n) return;
      drop(engine);
      engine = null;
      nodes = null;
      n.master.gain.setTargetAtTime(0, n.ctx.currentTime, 0.06);
      window.setTimeout(() => {
        for (const s of n.stops) try { s.stop(); } catch { /* it had stopped */ }
        n.master.disconnect();
        // what was played once (switching off) still rings out
        window.setTimeout(() => n.road.disconnect(), 1600);
      }, 400);
    },
  };
}

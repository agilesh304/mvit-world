import { muted, sfx } from '../audio/sfx';
import { DRIVE_SPECS, type RideVehicleId } from './drive';
import type { TrafficKind } from './rideRules';

/**
 * The ride's own sounds, made on the spot like every effect of the game (sfx.ts): the engine (a scooter's thin purr, an auto's two-stroke
 * "tuk-tuk"), the wind, the horn, the whoosh of a close pass from its own side. Nothing plays until a tap has opened the sound, and all of it
 * stops with `stop`
 */
export interface RideSound {
  /** every frame: the speed (units a second), the throttle 0..1, how much the tyres slide 0..1, grass under them, the boost, whether it runs at all */
  run(vehicle: RideVehicleId, o: { speed: number; gas: number; skid: number; grass: boolean; boosting: boolean; on: boolean }): void;
  horn(vehicle: RideVehicleId): void;
  pass(side: 1 | -1, strength: number, oncoming: boolean): void;
  bump(): void;
  /** against a wall or a kerb, 0..1 */
  thud(hard: number): void;
  /** a hump or a kerb under the wheels, 0..1 */
  jolt(hard: number): void;
  /** someone you are in the way of */
  toot(vehicle: TrafficKind, side: number): void;
  goal(mult: number): void;
  boost(): void;
  bell(): void;
  stop(): void;
}

export function createRideSound(): RideSound {
  let nodes: { ctx: AudioContext; out: AudioNode; master: GainNode; osc: OscillatorNode; sub: OscillatorNode; chop: OscillatorNode; chopGain: GainNode; engine: GainNode; tone: BiquadFilterNode; wind: GainNode; windTone: BiquadFilterNode; skid: GainNode; skidTone: BiquadFilterNode; noise: AudioBuffer; stops: Array<OscillatorNode | AudioBufferSourceNode> } | null = null;
  let done = false;

  const open = () => {
    if (nodes || done) return nodes;
    const bus = sfx.bus();
    if (!bus || bus.ctx.state !== 'running') return null;
    const { ctx, out } = bus;
    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(out);
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    // the engine: two saws a hair apart, chopped by the cylinder's beat, dulled by its casing
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 500;
    tone.Q.value = 1.1;
    const engine = ctx.createGain();
    engine.gain.value = 0.16;
    const chopped = ctx.createGain();
    chopped.gain.value = 0.6;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 60;
    const sub = ctx.createOscillator();
    sub.type = 'square';
    sub.frequency.value = 30;
    const chop = ctx.createOscillator();
    chop.type = 'square';
    chop.frequency.value = 16;
    const chopGain = ctx.createGain();
    chopGain.gain.value = 0.3;
    chop.connect(chopGain).connect(chopped.gain);
    osc.connect(tone);
    sub.connect(tone);
    tone.connect(chopped).connect(engine).connect(master);
    // the wind
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const windTone = ctx.createBiquadFilter();
    windTone.type = 'bandpass';
    windTone.frequency.value = 500;
    windTone.Q.value = 0.6;
    const wind = ctx.createGain();
    wind.gain.value = 0;
    src.connect(windTone).connect(wind).connect(master);
    // the tyres: the same noise through a narrow band, a squeal on asphalt and a rush on grass
    const skidTone = ctx.createBiquadFilter();
    skidTone.type = 'bandpass';
    skidTone.frequency.value = 1500;
    skidTone.Q.value = 5;
    const skid = ctx.createGain();
    skid.gain.value = 0;
    src.connect(skidTone).connect(skid).connect(master);
    for (const o of [osc, sub, chop]) o.start();
    src.start();
    nodes = { ctx, out, master, osc, sub, chop, chopGain, engine, tone, wind, windTone, skid, skidTone, noise, stops: [osc, sub, chop, src] };
    return nodes;
  };

  const ok = () => {
    const n = open();
    return n && !muted.get() ? n : null;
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

  return {
    run(vehicle, { speed, gas, skid, grass, boosting, on }) {
      const n = open();
      if (!n) return;
      const t = n.ctx.currentTime;
      const k = Math.min(1.25, Math.abs(speed) / DRIVE_SPECS[vehicle].cruise);
      // it answers the throttle before the wheels do: that is the engine
      const rev = 0.1 + 0.3 * gas + 0.62 * k;
      const auto = vehicle === 'auto';
      n.master.gain.setTargetAtTime(on && !muted.get() ? 1 : 0, t, 0.12);
      n.osc.frequency.setTargetAtTime((auto ? 40 : 62) + rev * (auto ? 64 : 132) + (boosting ? 26 : 0), t, 0.07);
      n.sub.frequency.setTargetAtTime((auto ? 20 : 31) + rev * (auto ? 32 : 66), t, 0.07);
      n.chop.frequency.setTargetAtTime((auto ? 8 : 13) + rev * (auto ? 13 : 28), t, 0.07);
      n.chopGain.gain.setTargetAtTime(auto ? 0.42 : 0.2, t, 0.1);
      n.tone.frequency.setTargetAtTime((auto ? 300 : 420) + rev * 420 + gas * 260 + (boosting ? 500 : 0), t, 0.07);
      n.engine.gain.setTargetAtTime(0.055 + 0.04 * k + 0.04 * gas, t, 0.07);
      n.wind.gain.setTargetAtTime(0.012 + 0.09 * k * k + (boosting ? 0.1 : 0), t, 0.2);
      n.windTone.frequency.setTargetAtTime(380 + 500 * k + (boosting ? 500 : 0), t, 0.2);
      n.skidTone.frequency.setTargetAtTime(grass ? 420 : 1350 + 500 * skid, t, 0.05);
      n.skidTone.Q.setTargetAtTime(grass ? 0.7 : 7, t, 0.05);
      n.skid.gain.setTargetAtTime(grass ? 0.16 * Math.min(1, k * 1.6) : 0.34 * skid * Math.min(1, k * 2), t, 0.05);
    },
    horn(vehicle) {
      // a scooter's two short pips; an auto's bulb horn, "pom-pom"
      if (vehicle === 'auto') for (const d of [0, 0.2]) {
        ping(196, 0.15, 0.32, d, 'sawtooth', 180);
        ping(294, 0.13, 0.12, d, 'square', 270);
      } else for (const d of [0, 0.15]) {
        ping(466, 0.11, 0.2, d, 'square');
        ping(587, 0.11, 0.16, d, 'square');
      }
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
    toot(vehicle, side) {
      const low = vehicle === 'bus' ? 220 : vehicle === 'car' ? 330 : vehicle === 'auto' ? 262 : vehicle === 'cycle' ? 1760 : 415;
      if (vehicle === 'cycle') for (const d of [0, 0.12]) ping(low, 0.16, 0.08, d, 'triangle', low * 0.98);
      else {
        ping(low, vehicle === 'bus' ? 0.4 : 0.2, 0.1, 0, 'square');
        ping(low * 1.26, vehicle === 'bus' ? 0.4 : 0.2, 0.07, 0, 'square');
      }
      noise(900, 700, 0.12, 0.03, side);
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
      const n = nodes;
      nodes = null;
      if (!n) return;
      n.master.gain.setTargetAtTime(0, n.ctx.currentTime, 0.06);
      window.setTimeout(() => {
        for (const s of n.stops) try { s.stop(); } catch { /* it had stopped */ }
        n.master.disconnect();
      }, 400);
    },
  };
}

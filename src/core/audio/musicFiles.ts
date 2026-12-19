import { MUSIC_TRACKS, type TrackId } from './musicManifest';

/**
 * The recorded loops for soundtrack.ts: fetched only after the first tap or key (and only while the sound is on), decoded on demand. A
 * decoded minute of stereo is ~20 MB, so a phone keeps the one playing, the one it fades from and the chase (pinned: a chase punches in
 * at once, it never waits on a decode); a third calm track replaces the one least recently played.
 */
export class TrackStore {
  private readonly bytes = new Map<TrackId, ArrayBuffer>();
  private readonly fetching = new Map<TrackId, Promise<ArrayBuffer | null>>();
  private readonly decoded = new Map<TrackId, AudioBuffer>();
  private readonly decoding = new Set<TrackId>();
  private readonly failed = new Set<TrackId>();
  private readonly used = new Map<TrackId, number>();

  constructor(
    private readonly ctx: AudioContext,
    /** a track has decoded, or failed (soundtrack.ts swaps it in, or the synth, if the moment wants it) */
    private readonly onReady: (track: TrackId) => void,
    /** the tracks not to evict right now */
    private readonly keep: () => TrackId[],
  ) {}

  buffer(track: TrackId): AudioBuffer | null {
    const b = this.decoded.get(track) ?? null;
    if (b) this.used.set(track, performance.now());
    return b;
  }

  hasFailed(track: TrackId): boolean {
    return this.failed.has(track);
  }

  /** Fetch the compressed file (once) */
  private fetch(track: TrackId): Promise<ArrayBuffer | null> {
    const had = this.bytes.get(track);
    if (had) return Promise.resolve(had);
    let p = this.fetching.get(track);
    if (!p) {
      p = fetch(MUSIC_TRACKS[track].file)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${r.status}`))))
        .then((b) => {
          this.bytes.set(track, b);
          return b;
        })
        .catch(() => {
          this.failed.add(track); // the synth plays this one's moments from now on
          return null;
        })
        .finally(() => this.fetching.delete(track));
      this.fetching.set(track, p);
    }
    return p;
  }

  /** Make `track` playable: fetch and decode it if it is not, and say when it is */
  want(track: TrackId): void {
    if (this.decoded.has(track) || this.decoding.has(track) || this.failed.has(track)) return;
    this.decoding.add(track);
    void this.fetch(track)
      .then((bytes) => {
        if (!bytes) return null;
        // decodeAudioData detaches what it is given: keep the bytes for a decode after an eviction
        return new Promise<AudioBuffer>((resolve, reject) => {
          const p = this.ctx.decodeAudioData(bytes.slice(0), resolve, reject);
          if (p && typeof p.catch === 'function') p.catch(reject);
        });
      })
      .then((buffer) => {
        if (!buffer) return this.onReady(track); // failed to fetch
        this.decoded.set(track, buffer);
        this.used.set(track, performance.now());
        this.evict(track);
        this.onReady(track);
      })
      .catch(() => {
        this.failed.add(track);
        this.onReady(track);
      })
      .finally(() => this.decoding.delete(track));
  }

  /** Fetch (not decode) the others in the background, one by one, so a chase never waits on the network */
  prefetch(tracks: TrackId[]): void {
    void tracks.reduce<Promise<unknown>>((chain, t) => chain.then(() => this.fetch(t)), Promise.resolve());
  }

  private evict(fresh: TrackId): void {
    const keep = new Set([...this.keep(), ...PINNED, fresh]);
    while (this.decoded.size > 2 + PINNED.length) {
      const victim = [...this.decoded.keys()].filter((t) => !keep.has(t)).sort((a, b) => (this.used.get(a) ?? 0) - (this.used.get(b) ?? 0))[0];
      if (!victim) return;
      this.decoded.delete(victim);
    }
  }
}

/** Always kept decoded once it is */
const PINNED: TrackId[] = ['chase'];

interface Segment {
  source: AudioBufferSourceNode;
  /** context time it starts */
  at: number;
  /** loop offset it starts from */
  from: number;
  /** seconds it plays */
  length: number;
}

/**
 * One recorded track playing in loop cycles: each cycle its own buffer source started sample-exactly where the last one ends (an optional
 * breath of silence between them every few cycles), so it can pause on a hidden tab or the mute switch and resume at the same beat.
 * `out` is its fader (soundtrack.ts crossfades on it), `filter` its low-pass.
 */
export class TrackVoice {
  readonly out: GainNode;
  readonly filter: BiquadFilterNode;
  private readonly breathGain: GainNode;
  private readonly length: number;
  private segments: Segment[] = [];
  private cycles = 0;
  private paused: number | null = null;
  private stopped = false;

  constructor(
    private readonly ctx: AudioContext,
    readonly track: TrackId,
    private readonly buffer: AudioBuffer,
    dest: AudioNode,
    from: number,
  ) {
    const t = MUSIC_TRACKS[track];
    this.length = t.loopEnd - t.loopStart;
    this.breathGain = ctx.createGain();
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = OPEN_HZ;
    this.filter.Q.value = 0.5;
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.breathGain.connect(this.filter).connect(this.out).connect(dest);
    this.paused = ((from % this.length) + this.length) % this.length;
  }

  /** Where in the loop it is at context time `t` */
  position(t = this.ctx.currentTime): number {
    if (this.paused !== null) return this.paused;
    const s = this.segments.find((g) => t >= g.at && t < g.at + g.length) ?? this.segments.find((g) => g.at > t);
    if (!s) return 0;
    return t < s.at ? s.from : s.from + (t - s.at);
  }

  /** Keep a cycle scheduled ahead (soundtrack.ts's tick, every 60 ms) */
  schedule(): void {
    if (this.stopped || this.paused !== null) return;
    const now = this.ctx.currentTime;
    this.segments = this.segments.filter((g) => g.at + g.length > now - 0.5);
    const last = this.segments[this.segments.length - 1];
    if (last && last.at + last.length > now + 1.2) return;
    const t = MUSIC_TRACKS[this.track];
    let at = last ? last.at + last.length : now + 0.03;
    if (last) {
      this.cycles++;
      const { every, seconds } = t.breath;
      if (every > 0 && seconds > 0 && this.cycles % every === 0) {
        // a breath: the last bar fades, a moment of silence, the top of the loop again
        const bar = (4 * 60) / t.bpm;
        const g = this.breathGain.gain;
        g.setValueAtTime(1, Math.max(now, at - bar));
        g.linearRampToValueAtTime(0, at);
        at += seconds;
        g.setValueAtTime(1, at);
      }
    }
    this.play(at, last ? 0 : this.position(at));
  }

  private play(at: number, from: number): void {
    const t = MUSIC_TRACKS[this.track];
    const source = this.ctx.createBufferSource();
    source.buffer = this.buffer;
    source.connect(this.breathGain);
    const length = this.length - from;
    source.start(at, t.loopStart + from, length);
    this.segments.push({ source, at, from, length });
  }

  pause(): void {
    if (this.stopped || this.paused !== null) return;
    this.paused = this.position();
    for (const g of this.segments) this.halt(g.source, this.ctx.currentTime);
    this.segments = [];
  }

  resume(): void {
    if (this.stopped || this.paused === null) return;
    const from = this.paused;
    this.paused = null;
    this.breathGain.gain.cancelScheduledValues(this.ctx.currentTime);
    this.breathGain.gain.setValueAtTime(1, this.ctx.currentTime);
    this.play(this.ctx.currentTime + 0.03, from);
  }

  /** Stops at context time `at` and lets go of its nodes after */
  stop(at = this.ctx.currentTime): void {
    if (this.stopped) return;
    this.stopped = true;
    for (const g of this.segments) this.halt(g.source, at);
    window.setTimeout(() => this.out.disconnect(), Math.max(0, (at - this.ctx.currentTime) * 1000) + 300);
  }

  get playing(): boolean {
    return !this.stopped && this.paused === null;
  }

  private halt(source: AudioBufferSourceNode, at: number): void {
    try {
      source.stop(Math.max(at, this.ctx.currentTime));
    } catch {
      // never started or already stopped
    }
  }
}

/** A low-pass this high is open */
export const OPEN_HZ = 20000;

/**
 * Moves an AudioParam from where it is now to `to` over `seconds`: equal-power when one side is silence ('in' rises as a sine, 'out'
 * falls as a cosine), otherwise smooth. Short linear ramps, so it never clashes with what was scheduled before (no value curves)
 */
export function rampParam(ctx: BaseAudioContext, param: AudioParam, to: number, seconds: number, shape: 'in' | 'out' | 'smooth' = 'smooth'): void {
  const t0 = ctx.currentTime;
  const v0 = param.value;
  param.cancelScheduledValues(t0);
  param.setValueAtTime(v0, t0);
  if (seconds <= 0.03) {
    param.linearRampToValueAtTime(to, t0 + 0.03);
    return;
  }
  const steps = 14;
  for (let i = 1; i <= steps; i++) {
    const p = i / steps;
    const s = shape === 'in' ? Math.sin((p * Math.PI) / 2) : shape === 'out' ? 1 - Math.cos((p * Math.PI) / 2) : 0.5 - 0.5 * Math.cos(p * Math.PI);
    param.linearRampToValueAtTime(v0 + (to - v0) * s, t0 + p * seconds);
  }
}

/** The low-pass's move: exponential, as the ear hears it */
export function rampFilter(ctx: BaseAudioContext, filter: BiquadFilterNode, hz: number, seconds: number): void {
  const t0 = ctx.currentTime;
  const f = filter.frequency;
  const v0 = Math.max(20, f.value);
  f.cancelScheduledValues(t0);
  f.setValueAtTime(v0, t0);
  f.exponentialRampToValueAtTime(Math.max(20, hz), t0 + Math.max(0.03, seconds));
}

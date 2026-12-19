import { useEffect } from 'react';
import { createStore } from '../activities/store';
import { duckMusic, musicDuckLevel, onMusicDuck } from './musicDuck';
import { OPEN_HZ, TrackStore, TrackVoice, rampFilter, rampParam } from './musicFiles';
import { MUSIC_CUES, MUSIC_FADES, MUSIC_FILES_ON, MUSIC_TRACKS, musicFade, type MusicCue, type TrackId } from './musicManifest';
import { muted, sfx } from './sfx';

/**
 * The music: three recorded loops (musicManifest.ts: day, night, chase), and a synthesised song per mood that stands in while a file
 * loads, if one fails, or with `?music=synth`: a soft electric piano, plucks, a warm pad, a round bass and a few quiet drums, scheduled a
 * fifth of a second ahead. All on the one AudioContext sfx.ts opens on the first tap or key (nothing is fetched before it). It follows
 * the mute switch, its own volume (⚙), a hidden tab (paused, and resumed on the beat it left), dips under voices (musicDuck.ts), and
 * crossfades between moods (equal-power; a chase punches in, a cool-down after it):
 *
 *   title  the title screen: warm synthwave lo-fi in D, a veena-like pluck sliding into its notes (a Kollywood touch)
 *   day    morning and day on campus: a bright plucked groove
 *   dusk   golden hour: warm electric-piano chords, brushed and slow
 *   night  late: an ambient pad with a few bell notes, no drums
 *   watch  Conduct under 50, PT Sir on patrol: a ticking stopwatch pulse, low and light
 *   chase  PT Sir chasing, or his lap: a driving pulse; Last Bench Dodge at a high streak
 *   class  the Main Block classroom: the day track behind the room's walls, a warm low-pass (the synth: day's song)
 *   lounge Sheru Bhai's lounge under the gazebo's dome: the night track behind a warm low-pass (the synth: dusk's song)
 *   league Ground League: the chase track low under its own crowd and drum (no synth)
 *   off    the cut-scene
 *
 * Nothing runs while the mode is `off`, the switch is muted or the tab hidden: no notes are scheduled, no loop plays.
 */
export type MusicMode = 'title' | 'day' | 'dusk' | 'night' | 'lounge' | 'watch' | 'chase' | 'league' | 'class' | 'off';
/** The moods the synth knows: Sheru Bhai's lounge borrows dusk's; Ground League has none (its own crowd and drum) */
type SynthMode = 'title' | 'day' | 'dusk' | 'night' | 'watch' | 'chase';
const SYNTH_FOR: Record<MusicMode, SynthMode | null> = { title: 'title', day: 'day', dusk: 'dusk', night: 'night', lounge: 'dusk', watch: 'watch', chase: 'chase', league: null, class: 'day', off: null };

// ---------------------------------------------------------------- Volume, kept on the device
const VOL_KEY = 'mvit_world_music_volume';
/** Under the sounds that matter (footsteps, bells, the whistle) */
export const MUSIC_DEFAULT = 0.28;
const readVolume = (): number => {
  try {
    const raw = window.localStorage.getItem(VOL_KEY);
    const v = raw === null ? NaN : Number(raw);
    return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : MUSIC_DEFAULT;
  } catch {
    return MUSIC_DEFAULT;
  }
};
/** 0..1 */
export const musicVolume = createStore<number>(typeof window !== 'undefined' ? readVolume() : MUSIC_DEFAULT);
export function setMusicVolume(value: number): void {
  const v = Math.min(1, Math.max(0, Number.isFinite(value) ? value : MUSIC_DEFAULT));
  musicVolume.set(v);
  try {
    window.localStorage.setItem(VOL_KEY, v.toFixed(2));
  } catch {
    // private browsing: the level lasts for this visit
  }
}

// ---------------------------------------------------------------- Which music, for this moment (pure: verify checks it)
export interface MusicMoment {
  /** the title screen, before the first arrival */
  title: boolean;
  /** Ground League, or the cut-scene: they bring their own sound */
  quiet: boolean;
  /** PT Sir whistling or running, or his lap */
  chase: boolean;
  /** Conduct under 50 with PT Sir on patrol (ptEligible) */
  watch: boolean;
  /** Ground League on */
  league?: boolean;
  /** inside Sheru Bhai's gazebo lounge */
  lounge?: boolean;
  /** in the Main Block classroom: `calm`, or `rush` once Last Bench Dodge's streak runs high (classroomMusic) */
  classroom?: 'calm' | 'rush';
  /** the hour, IST */
  hour: number;
}

/** The mood for an hour: day from five, dusk from a quarter past four in the afternoon (as dayPartOf), night from half past seven */
export function musicForHour(hour: number): 'day' | 'dusk' | 'night' {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 5 && h < 16.25) return 'day';
  if (h >= 16.25 && h < 19.5) return 'dusk';
  return 'night';
}

export function pickMusic(m: MusicMoment): MusicMode {
  if (m.title) return 'title';
  if (m.quiet) return 'off';
  if (m.league) return 'league';
  if (m.classroom) return m.classroom === 'rush' ? 'chase' : 'class';
  if (m.chase) return 'chase';
  if (m.watch) return 'watch';
  if (m.lounge) return 'lounge';
  return musicForHour(m.hour);
}

// ---------------------------------------------------------------- The songs
interface Chord {
  /** MIDI note of the bass */
  bass: number;
  /** MIDI notes of the voicing, low to high */
  tones: number[];
}
interface Song {
  bpm: number;
  /** share of a sixteenth the off-beats are late by */
  swing: number;
  /** this mood's level against the others */
  trim: number;
  /** how quickly it fades in, seconds (time constant) */
  fadeIn: number;
  /** share of the sound sent to the echo */
  echo: number;
  chords: Chord[];
  /** schedule what sounds on sixteenth `step` (0..15) of bar `bar`, at time `t`; `s` is a sixteenth in seconds */
  play(v: Voices, chord: Chord, step: number, bar: number, t: number, s: number): void;
}

/** The instruments a song plays (Soundtrack implements them) */
interface Voices {
  keys(t: number, midi: number, seconds: number, vel: number): void;
  pluck(t: number, midi: number, vel: number, slide?: boolean): void;
  bass(t: number, midi: number, seconds: number, vel: number): void;
  pad(t: number, midis: number[], seconds: number, vel: number): void;
  stab(t: number, midis: number[], vel: number): void;
  kick(t: number, vel: number): void;
  snare(t: number, vel: number): void;
  hat(t: number, vel: number, open?: boolean): void;
  chance(p: number): boolean;
}

const A_MINOR_PENTA = [69, 72, 74, 76, 79, 81, 84];
/** title's tune: [step, note, slide] per bar of four */
const TITLE_TUNE: Array<Array<[number, number, boolean?]>> = [
  [[3, 78], [6, 76], [8, 74], [11, 76, true], [14, 71]],
  [[0, 74], [3, 71], [6, 69], [10, 71, true]],
  [[3, 74], [6, 76], [8, 78, true], [11, 81], [14, 78]],
  [[0, 76], [4, 74, true], [8, 71], [12, 69]],
];
const DAY_ARP = [0, 1, 2, 3, 2, 1, 0, 2, 1, 2, 3, 2, 1, 3, 2, 1];
const D_MINOR: Chord[] = [
  { bass: 38, tones: [50, 53, 57, 62] },
  { bass: 38, tones: [50, 53, 57, 62] },
  { bass: 46, tones: [50, 53, 58, 62] },
  { bass: 45, tones: [49, 52, 57, 61] },
];

const SONGS: Record<SynthMode, Song> = {
  title: {
    bpm: 82,
    swing: 0.12,
    trim: 1,
    fadeIn: 0.9,
    echo: 0.28,
    chords: [
      { bass: 38, tones: [62, 66, 69, 73, 76] },
      { bass: 47, tones: [59, 62, 66, 69, 73] },
      { bass: 43, tones: [55, 59, 62, 66, 69] },
      { bass: 45, tones: [57, 62, 64, 66, 69] },
    ],
    play(v, c, step, bar, t, s) {
      const tones = bar % 4 === 3 && step >= 8 ? [57, 61, 64, 66, 69] : c.tones; // A sus resolves to A
      if (step === 0) {
        v.pad(t, tones.slice(0, 3).map((n) => n - 12), s * 16, 0.32);
        tones.slice(0, 4).forEach((n) => v.keys(t, n, s * 6, 0.55));
      }
      if (step === 7) tones.slice(2, 4).forEach((n) => v.keys(t, n, s * 2, 0.28));
      if (step === 10) tones.slice(1, 4).forEach((n) => v.keys(t, n, s * 4, 0.36));
      if (step === 0) v.bass(t, c.bass, s * 6, 0.6);
      if (step === 10) v.bass(t, c.bass + 7, s * 3, 0.42);
      if (step === 14) v.bass(t, c.bass, s * 2, 0.36);
      if (step === 0 || step === 10) v.kick(t, step ? 0.42 : 0.55);
      if (step === 4 || step === 12) v.snare(t, 0.26);
      if (step % 2 === 0) v.hat(t, step % 4 === 2 ? 0.1 : 0.06);
      // the tune two cycles in three, a note now and then left out
      if (Math.floor(bar / 4) % 3 !== 0)
        for (const [at, note, slide] of TITLE_TUNE[bar % 4]) if (at === step && v.chance(0.88)) v.pluck(t, note, 0.32, slide);
    },
  },
  day: {
    bpm: 100,
    swing: 0.06,
    trim: 0.9,
    fadeIn: 1.2,
    echo: 0.18,
    chords: [
      { bass: 45, tones: [57, 61, 64, 71] },
      { bass: 40, tones: [56, 59, 64, 68] },
      { bass: 42, tones: [54, 57, 61, 64] },
      { bass: 38, tones: [54, 57, 62, 64] },
    ],
    play(v, c, step, bar, t, s) {
      if (step !== 5 && step !== 13) v.pluck(t, c.tones[DAY_ARP[step]] + 12, step % 4 === 0 ? 0.3 : 0.2);
      if (step === 0) c.tones.forEach((n) => v.keys(t, n, s * 3, 0.26));
      const line: Record<number, number> = { 0: 0, 3: 0, 6: 12, 8: 0, 11: 0, 14: 7 };
      if (line[step] !== undefined) v.bass(t, c.bass + line[step], s * 2, 0.5);
      if (step === 0 || step === 8) v.kick(t, 0.5);
      if (step === 4 || step === 12) v.snare(t, 0.2);
      v.hat(t, step % 2 ? 0.05 : 0.035);
      if (bar % 8 === 7 && step === 14) v.pluck(t, 76, 0.22, true);
    },
  },
  dusk: {
    bpm: 84,
    swing: 0.14,
    trim: 1,
    fadeIn: 1.4,
    echo: 0.3,
    chords: [
      { bass: 41, tones: [53, 57, 60, 64] },
      { bass: 40, tones: [52, 55, 59, 62] },
      { bass: 38, tones: [53, 57, 60, 64] },
      { bass: 36, tones: [52, 55, 59, 62] },
    ],
    play(v, c, step, bar, t, s) {
      if (step === 0) c.tones.forEach((n) => v.keys(t, n, s * 7, 0.48));
      if (step === 6) c.tones.slice(2).forEach((n) => v.keys(t, n, s * 2, 0.24));
      if (step === 11) c.tones.forEach((n) => v.keys(t, n, s * 4, 0.3));
      if ((step === 3 || step === 14) && v.chance(0.55)) v.keys(t, c.tones[(bar + step) % c.tones.length] + 12, s * 3, 0.22);
      if (step === 0) v.bass(t, c.bass, s * 8, 0.5);
      if (step === 10) v.bass(t, c.bass + 7, s * 5, 0.36);
      if (step === 0) v.kick(t, 0.34);
      if (step === 9) v.kick(t, 0.2);
      if (step === 12) v.snare(t, 0.16);
      if (step % 4 === 2) v.hat(t, 0.045);
    },
  },
  night: {
    bpm: 66,
    swing: 0,
    trim: 1,
    fadeIn: 2,
    echo: 0.42,
    chords: [
      { bass: 45, tones: [57, 60, 64, 71] },
      { bass: 41, tones: [53, 57, 60, 64] },
      { bass: 36, tones: [55, 60, 62, 64] },
      { bass: 40, tones: [55, 59, 62, 64] },
    ],
    play(v, c, step, bar, t, s) {
      if (step === 0) {
        v.pad(t, c.tones, s * 18, 0.42);
        v.bass(t, c.bass, s * 14, 0.26);
      }
      if ((step === 0 || step === 6 || step === 10) && v.chance(0.34)) v.keys(t, A_MINOR_PENTA[(bar * 3 + step) % A_MINOR_PENTA.length], s * 6, 0.2);
    },
  },
  watch: {
    bpm: 108,
    swing: 0,
    trim: 0.8,
    fadeIn: 0.6,
    echo: 0.14,
    chords: D_MINOR,
    play(v, c, step, bar, t, s) {
      if (step === 0) v.pad(t, c.tones.slice(0, 3), s * 16, 0.24);
      if (step % 2 === 0) v.bass(t, c.bass + (step % 8 === 6 ? 12 : 0), s * 1.2, 0.36);
      // his stopwatch
      if (step % 2 === 0) v.hat(t, step % 4 === 0 ? 0.07 : 0.045);
      if (step === 0) v.kick(t, 0.38);
      if (bar % 4 === 3 && step === 12) v.pluck(t, 69, 0.24, true);
    },
  },
  chase: {
    bpm: 136,
    swing: 0,
    trim: 0.95,
    fadeIn: 0.15,
    echo: 0.1,
    chords: D_MINOR,
    play(v, c, step, bar, t, s) {
      if (step % 2 === 0) v.bass(t, c.bass + (step % 4 === 2 ? 12 : 0), s * 1.4, 0.5);
      if (step % 4 === 0) v.kick(t, 0.6);
      if (step === 4 || step === 12) v.snare(t, 0.38);
      v.hat(t, step % 2 ? 0.07 : 0.045, step === 14);
      if (step === 3 || step === 6 || step === 11) v.stab(t, c.tones.slice(1), 0.2);
      if (step === 0) v.pad(t, [c.tones[0], c.tones[2]], s * 16, 0.2);
      // two short notes like his whistle, every other bar
      if (bar % 2 === 1 && (step === 12 || step === 14)) v.pluck(t, step === 12 ? 81 : 86, 0.16);
    },
  },
};

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

// ---------------------------------------------------------------- The engine
class Soundtrack implements Voices {
  private ctx: AudioContext | null = null;
  /** volume, mute and the duck: everything goes through here */
  private master: GainNode | null = null;
  /** the current mood's own fader; the last one fades out behind it */
  private bus: GainNode | null = null;
  private echoIn: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private mode: MusicMode = 'off';
  /** the synth's song playing (null: none) */
  private synth: SynthMode | null = null;
  private wanted: MusicMode = 'off';
  /** the dips under voices (musicDuck.ts), after the master */
  private duck: GainNode | null = null;
  private store: TrackStore | null = null;
  /** the recorded track playing now, and the ones fading out behind it */
  private voice: TrackVoice | null = null;
  private leaving: Array<{ voice: TrackVoice; until: number }> = [];
  /** where each track was left, to come back to it on the same beat (the campus after a chase) */
  private readonly resumeAt: Partial<Record<TrackId, number>> = {};
  private prefetched = false;
  /** the synth stands in for a file still decoding after this long (nothing playing before it: silence, not a flash of another song) */
  private standIn = 0;
  /** `?musicdebug=1`: the music's level after the glue, for headless checks */
  private meter: AnalyserNode | null = null;
  private readonly filesOn = MUSIC_FILES_ON && !(typeof window !== 'undefined' && /[?&]music=synth\b/.test(window.location.search));
  private ducked = false;
  private next = 0;
  private step = 0;
  private bar = 0;

  /** The mood to play; `duck` lowers it (a bench's own soundscape) */
  setMode(mode: MusicMode, duck = false): void {
    this.wanted = mode;
    this.ducked = duck;
    if (!this.ctx) return;
    this.level();
    if (mode !== this.mode) this.switchTo(mode);
  }

  /** Once sfx has its AudioContext (a tap or a key has unlocked it) */
  start(): void {
    if (this.ctx) return;
    const bus = sfx.bus();
    if (!bus) return;
    const ctx = bus.ctx;
    try {
      const master = ctx.createGain();
      master.gain.value = 0;
      // a gentle limiter, so stacked chords never push the sound effects aside
      const glue = ctx.createDynamicsCompressor();
      glue.threshold.value = -20;
      glue.knee.value = 12;
      glue.ratio.value = 3;
      glue.attack.value = 0.01;
      glue.release.value = 0.25;
      const duck = ctx.createGain();
      master.connect(duck).connect(glue).connect(bus.out);
      if (/[?&]musicdebug=1\b/.test(window.location.search)) {
        this.meter = ctx.createAnalyser();
        this.meter.fftSize = 2048;
        glue.connect(this.meter);
      }
      // the echo: a dotted-eighth-ish tape delay, darkened on every repeat
      const echoIn = ctx.createGain();
      const delay = ctx.createDelay(1.5);
      delay.delayTime.value = 0.42;
      const feedback = ctx.createGain();
      feedback.gain.value = 0.32;
      const tone = ctx.createBiquadFilter();
      tone.type = 'lowpass';
      tone.frequency.value = 2200;
      echoIn.connect(delay).connect(tone).connect(feedback).connect(delay);
      tone.connect(master);
      const length = Math.floor(ctx.sampleRate * 0.6);
      this.noise = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
      this.ctx = ctx;
      this.master = master;
      this.duck = duck;
      this.echoIn = echoIn;
      if (this.filesOn)
        this.store = new TrackStore(ctx, (t) => this.trackReady(t), () => [this.voice, ...this.leaving.map((l) => l.voice)].filter((v): v is TrackVoice => !!v).map((v) => v.track));
    } catch {
      this.ctx = null; // a browser without one of these nodes: no music, and no harm done
      return;
    }
    const onVisible = () => {
      this.level();
      if (!document.hidden) this.next = 0; // pick the beat up again from now, not from where the tab left it
    };
    document.addEventListener('visibilitychange', onVisible);
    // one soundtrack for the page's whole life: these are never taken down
    muted.subscribe(() => this.level());
    musicVolume.subscribe(() => this.level());
    onMusicDuck(() => this.applyDuck());
    if (typeof window !== 'undefined' && /[?&]musicdebug=1\b/.test(window.location.search)) Object.assign(window, { __music: () => this.state(), __musicSet: (m: MusicMode) => this.setMode(m), __musicDuck: duckMusic });
    window.setInterval(() => this.tick(), 60);
    this.switchTo(this.wanted);
    this.level();
  }

  /** Silent at once (the teaser opening): the mood is kept for when the page comes back */
  hush(): void {
    if (!this.ctx || !this.master) return;
    this.master.gain.cancelScheduledValues(this.ctx.currentTime);
    this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    this.switchTo('off');
  }

  private get silent(): boolean {
    return muted.get() || (typeof document !== 'undefined' && document.hidden) || musicVolume.get() <= 0.001;
  }

  private level(): void {
    if (!this.ctx || !this.master) return;
    const target = this.silent ? 0 : musicVolume.get() * 1.1 * (this.ducked ? 0.45 : 1);
    this.master.gain.cancelScheduledValues(this.ctx.currentTime);
    this.master.gain.setTargetAtTime(target, this.ctx.currentTime, target ? 0.4 : 0.08);
    // the loops pause while silent (muted, hidden, volume at zero) and go on from the same beat
    const silent = this.silent;
    for (const v of [this.voice, ...this.leaving.map((l) => l.voice)]) if (v) (silent ? v.pause() : v.resume());
    const cue = this.cueFor(this.mode);
    if (!silent && cue && this.store && !this.store.buffer(cue.track)) this.store.want(cue.track);
  }

  private applyDuck(): void {
    if (!this.ctx || !this.duck) return;
    const level = musicDuckLevel();
    const g = this.duck.gain;
    const now = this.ctx.currentTime;
    const down = level < g.value;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.setTargetAtTime(level, now, down ? 0.06 : 0.35);
  }

  private cueFor(mode: MusicMode): MusicCue | null {
    return mode === 'off' || !this.store ? null : MUSIC_CUES[mode];
  }

  /** A loop has decoded: if this moment wants it, the record takes over (from the last record: a full crossfade; from the synth or silence: quicker) */
  private trackReady(track: TrackId): void {
    if (this.store?.hasFailed(track)) {
      if (this.cueFor(this.mode)?.track === track) this.switchTo(this.mode, MUSIC_FADES.mood); // the synth takes this moment
      return;
    }
    if (this.cueFor(this.mode)?.track === track && this.voice?.track !== track) this.switchTo(this.mode, this.voice ? MUSIC_FADES.mood : MUSIC_FADES.mood * 0.6);
    if (!this.prefetched && this.store) {
      this.prefetched = true;
      // the rest in the background once the first plays: the chase decoded (it punches in), the other calm track fetched
      window.setTimeout(() => {
        if (this.silent) {
          this.prefetched = false; // muted meanwhile: on the next track
          return;
        }
        this.store?.want('chase');
        this.store?.prefetch((Object.keys(MUSIC_TRACKS) as TrackId[]).filter((t) => t !== track && t !== 'chase'));
      }, 4000);
    }
  }

  /** For headless checks (`?musicdebug=1`) */
  state(): object {
    return {
      mode: this.mode,
      synth: this.synth,
      track: this.voice?.track ?? null,
      playing: this.voice?.playing ?? false,
      position: this.voice ? +this.voice.position().toFixed(2) : null,
      leaving: this.leaving.length,
      duck: this.duck ? +this.duck.gain.value.toFixed(2) : null,
      context: this.ctx?.state ?? null,
      failed: (Object.keys(MUSIC_TRACKS) as TrackId[]).filter((t) => this.store?.hasFailed(t)),
      files: this.filesOn,
      filter: this.voice ? Math.round(this.voice.filter.frequency.value) : null,
      rms: this.rms(),
    };
  }

  private rms(): number | null {
    if (!this.meter) return null;
    const data = new Float32Array(this.meter.fftSize);
    this.meter.getFloatTimeDomainData(data);
    let sum = 0;
    for (const v of data) sum += v * v;
    return +(20 * Math.log10(Math.sqrt(sum / data.length) + 1e-9)).toFixed(1);
  }

  /**
   * To a new moment: a recorded track if it is decoded (the same track: only its level and filter move; another: an equal-power crossfade),
   * otherwise the synth's song for it, while the file loads. `fade` overrides how long the move takes
   */
  private switchTo(mode: MusicMode, fade?: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const from = this.mode;
    this.mode = mode;
    const seconds = fade ?? (from === mode ? MUSIC_FADES.filter : musicFade(from, mode));
    const cue = this.cueFor(mode);
    const buffer = cue && this.store ? this.store.buffer(cue.track) : null;
    if (cue && !buffer && this.store && !this.silent) this.store.want(cue.track);
    window.clearTimeout(this.standIn);
    if (cue && !buffer && this.store && !this.store.hasFailed(cue.track) && mode !== 'chase') {
      // its file is on its way (trackReady crossfades to it): a record playing goes on meanwhile; from nothing, a moment's silence,
      // then the synth if the file is slow
      if (this.voice) return;
      this.endSynth(Math.min(seconds, 1));
      this.standIn = window.setTimeout(() => {
        const late = this.cueFor(this.mode);
        if (!this.voice && late && !this.store?.buffer(late.track)) this.startSynth(SYNTH_FOR[this.mode], false);
      }, 2500);
      return;
    }
    if (cue && buffer) {
      this.endSynth(seconds);
      const level = cue.gain * MUSIC_TRACKS[cue.track].gain;
      if (this.voice?.track === cue.track) {
        rampParam(ctx, this.voice.out.gain, level, seconds);
        rampFilter(ctx, this.voice.filter, cue.lowpass ?? OPEN_HZ, Math.max(seconds, MUSIC_FADES.filter));
        return;
      }
      this.retire(seconds);
      // a track that was fading out comes back from where it is
      const back = this.leaving.findIndex((l) => l.voice.track === cue.track);
      const voice = back >= 0 ? this.leaving.splice(back, 1)[0].voice : new TrackVoice(ctx, cue.track, buffer, this.master, cue.fromTop ? 0 : (this.resumeAt[cue.track] ?? 0));
      if (back < 0) {
        voice.filter.frequency.value = cue.lowpass ?? OPEN_HZ;
        if (!this.silent) voice.resume();
      } else rampFilter(ctx, voice.filter, cue.lowpass ?? OPEN_HZ, seconds);
      rampParam(ctx, voice.out.gain, level, seconds, 'in');
      this.voice = voice;
      return;
    }
    this.retire(seconds);
    this.startSynth(SYNTH_FOR[mode], mode === 'chase');
  }

  /** The recorded track fades out (equal-power) and stops after */
  private retire(seconds: number): void {
    const v = this.voice;
    if (!v || !this.ctx) return;
    this.voice = null;
    this.resumeAt[v.track] = v.position();
    rampParam(this.ctx, v.out.gain, 0, seconds, 'out');
    this.leaving.push({ voice: v, until: this.ctx.currentTime + seconds + 0.1 });
  }

  private endSynth(seconds: number): void {
    const was = this.bus;
    if (!was || !this.ctx) return;
    rampParam(this.ctx, was.gain, 0, seconds, 'out');
    window.setTimeout(() => was.disconnect(), seconds * 1000 + 1500);
    this.bus = null;
    this.synth = null;
  }

  private startSynth(name: SynthMode | null, punch: boolean): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    if (name && name === this.synth && this.bus) return; // the same song goes on (dusk into the lounge)
    const was = this.bus;
    const song = name ? SONGS[name] : null;
    if (was) {
      was.gain.cancelScheduledValues(ctx.currentTime);
      was.gain.setTargetAtTime(0, ctx.currentTime, song && punch ? 0.12 : 0.6);
      window.setTimeout(() => was.disconnect(), 5000);
    }
    this.bus = null;
    this.synth = name;
    if (!song) return;
    const bus = ctx.createGain();
    bus.gain.value = 0;
    bus.gain.setTargetAtTime(song.trim, ctx.currentTime, song.fadeIn);
    bus.connect(this.master);
    const send = ctx.createGain();
    send.gain.value = song.echo;
    bus.connect(send).connect(this.echoIn!);
    this.bus = bus;
    this.step = 0;
    this.bar = 0;
    this.next = 0;
  }

  /** Schedules every sixteenth that falls within the next fifth of a second */
  private tick(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (ctx.state === 'running' && !this.silent) {
      this.voice?.schedule();
      for (const l of this.leaving) l.voice.schedule();
    }
    this.leaving = this.leaving.filter((l) => {
      if (ctx.currentTime < l.until) return true;
      l.voice.stop();
      return false;
    });
    if (!this.bus || !this.synth || ctx.state !== 'running' || this.silent) return;
    const song = SONGS[this.synth];
    const s = 60 / song.bpm / 4;
    if (this.next < ctx.currentTime) this.next = ctx.currentTime + 0.05;
    while (this.next < ctx.currentTime + 0.2) {
      const t = this.next + (this.step % 2 ? song.swing * s : 0);
      try {
        song.play(this, song.chords[this.bar % song.chords.length], this.step, this.bar, t, s);
      } catch {
        // a node this browser refuses: skip the note
      }
      this.next += s;
      if (++this.step === 16) {
        this.step = 0;
        this.bar++;
      }
    }
  }

  // ---- The instruments. Every note is a few short-lived nodes that stop and free themselves
  private amp(t: number, peak: number, attack: number, decay: number, out: AudioNode = this.bus!): GainNode {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.setTargetAtTime(0.0001, t + attack, decay);
    g.connect(out);
    return g;
  }

  private osc(type: OscillatorType, freq: number, t: number, end: number, to: AudioNode): OscillatorNode {
    const o = this.ctx!.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.connect(to);
    o.start(t);
    o.stop(end);
    return o;
  }

  chance(p: number): boolean {
    return Math.random() < p;
  }

  /** Electric piano: a sine bent by a sine at the same pitch, the bend fading (the tine's bark, then the bell) */
  keys(t: number, midi: number, seconds: number, vel: number): void {
    const ctx = this.ctx!;
    const f = mtof(midi);
    const end = t + seconds + 1.6;
    const g = this.amp(t, 0.11 * vel, 0.006, (seconds + 0.6) / 3);
    const carrier = this.osc('sine', f, t, end, g);
    const depth = ctx.createGain();
    depth.gain.setValueAtTime(f * 1.6 * vel, t);
    depth.gain.setTargetAtTime(f * 0.12, t, 0.18);
    depth.connect(carrier.frequency);
    this.osc('sine', f, t, end, depth);
  }

  /** A plucked string; `slide` comes up into the note from a semitone under, like a veena's gamaka */
  pluck(t: number, midi: number, vel: number, slide = false): void {
    const ctx = this.ctx!;
    const f = mtof(midi);
    const g = this.amp(t, 0.12 * vel, 0.004, 0.16);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 2;
    filter.frequency.setValueAtTime(4200, t);
    filter.frequency.setTargetAtTime(900, t, 0.09);
    filter.connect(g);
    const o = this.osc('sawtooth', slide ? f * 0.944 : f, t, t + 0.9, filter);
    if (slide) o.frequency.setTargetAtTime(f, t + 0.02, 0.05);
  }

  /** Round bass: a sine with a little triangle for small speakers */
  bass(t: number, midi: number, seconds: number, vel: number): void {
    const ctx = this.ctx!;
    const f = mtof(midi);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.22 * vel, t + 0.012);
    g.gain.setTargetAtTime(0.16 * vel, t + 0.012, 0.12);
    g.gain.setTargetAtTime(0.0001, t + seconds, 0.05);
    g.connect(this.bus!);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    filter.connect(g);
    this.osc('sine', f, t, t + seconds + 0.3, filter);
    this.osc('triangle', f * 2, t, t + seconds + 0.3, this.amp(t, 0.25, 0.01, seconds / 2, filter));
  }

  /** Warm pad: two detuned saws a note, slow in and out, through one soft filter */
  pad(t: number, midis: number[], seconds: number, vel: number): void {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime((0.05 * vel) / Math.sqrt(midis.length), t + Math.min(1.2, seconds * 0.3));
    g.gain.setTargetAtTime(0.0001, t + seconds * 0.85, seconds * 0.12);
    g.connect(this.bus!);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1000;
    filter.Q.value = 0.6;
    filter.connect(g);
    const end = t + seconds * 1.3 + 0.2;
    for (const m of midis) {
      const f = mtof(m);
      this.osc('sawtooth', f * 0.996, t, end, filter);
      this.osc('sawtooth', f * 1.004, t, end, filter);
    }
  }

  /** A short bright chord */
  stab(t: number, midis: number[], vel: number): void {
    const ctx = this.ctx!;
    const g = this.amp(t, (0.08 * vel) / Math.sqrt(midis.length), 0.004, 0.07);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2600, t);
    filter.frequency.setTargetAtTime(700, t, 0.06);
    filter.connect(g);
    for (const m of midis) this.osc('sawtooth', mtof(m + 12), t, t + 0.4, filter);
  }

  kick(t: number, vel: number): void {
    const g = this.amp(t, 0.55 * vel, 0.002, 0.09);
    const o = this.osc('sine', 130, t, t + 0.45, g);
    o.frequency.setTargetAtTime(44, t, 0.035);
  }

  private hiss(t: number, seconds: number, vel: number, type: BiquadFilterType, freq: number, q: number): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    src.connect(filter).connect(this.amp(t, vel, 0.002, seconds / 3));
    src.start(t, Math.random() * 0.3, seconds + 0.05);
  }

  /** A soft lo-fi snare: a noise body and a little tone */
  snare(t: number, vel: number): void {
    this.hiss(t, 0.16, 0.3 * vel, 'bandpass', 1900, 0.8);
    this.osc('triangle', 190, t, t + 0.12, this.amp(t, 0.18 * vel, 0.002, 0.03));
  }

  hat(t: number, vel: number, open = false): void {
    this.hiss(t, open ? 0.14 : 0.035, 0.5 * vel, 'highpass', 7200, 0.7);
  }
}

export const soundtrack = new Soundtrack();

/**
 * Plays `mode` from now on. Browsers allow sound only after a tap or a key, so the music begins with the first one (title screen
 * included); before that nothing exists
 */
export function useSoundtrack(mode: MusicMode, duck = false): void {
  useEffect(() => {
    soundtrack.setMode(mode, duck);
  }, [mode, duck]);
  useEffect(() => {
    const begin = () => {
      sfx.unlock();
      window.setTimeout(() => soundtrack.start(), 0);
    };
    soundtrack.start(); // already unlocked (a remount)
    window.addEventListener('pointerdown', begin);
    window.addEventListener('keydown', begin);
    return () => {
      window.removeEventListener('pointerdown', begin);
      window.removeEventListener('keydown', begin);
    };
  }, []);
}

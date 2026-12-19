import type { MusicMode } from './soundtrack';

/**
 * The recorded soundtrack: three seamless loops cut from the full tracks by scripts/music-loops.py (bar-aligned, crossfaded at the seam,
 * loudness-normalised to -16 LUFS), and which moment plays which. soundtrack.ts plays them; wherever a file is off, still loading or
 * failed, the synthesised song for the moment plays instead, so the game never waits on a file.
 *
 *   day    daytime on campus
 *   night  the title screen, golden hour, dusk and night (crossfades in from day at a quarter past four), and Sheru Bhai's lounge
 *          under a warm low-pass (any hour)
 *   chase  PT Sir chasing, or his lap; low-passed and low under his patrol (so a chase opens the filter: the same song, punched in);
 *          Ground League, under its crowd; Last Bench Dodge at a high streak (punched in, as a chase)
 *   (day)  also the Main Block classroom: the day track through the room's walls, behind a warm low-pass
 *
 * No pure function here touches Web Audio: verify checks them.
 */
export type TrackId = 'day' | 'night' | 'chase';

export interface MusicTrack {
  /** served from public/ */
  file: string;
  /** the file's size, for the handoff and verify's budget */
  bytes: number;
  bpm: number;
  bars: number;
  /** the loop, seconds into the file: the file pads it on both sides with its own ends, so a decoder's offset changes nothing */
  loopStart: number;
  loopEnd: number;
  /** the track's level against the others, after loudness normalisation (all three at -16 LUFS: these sit them at the synth's level,
   * about -29 dBFS after the glue at the default volume, under the sounds that matter) */
  gain: number;
  /** optional: after every `every` cycles, `seconds` of silence (the last bar fades first). 0 cycles: none */
  breath: { every: number; seconds: number };
}

/** From scripts/music-loops.py's output (re-run it and paste here if the raw tracks change) */
export const MUSIC_TRACKS: Record<TrackId, MusicTrack> = {
  day: { file: '/audio/day.mp3', bytes: 611_310, bpm: 95.09, bars: 20, loopStart: 0.2, loopEnd: 50.6736, gain: 0.66, breath: { every: 0, seconds: 0 } },
  night: { file: '/audio/night.mp3', bytes: 624_789, bpm: 93.01, bars: 20, loopStart: 0.2, loopEnd: 51.7996, gain: 0.68, breath: { every: 0, seconds: 0 } },
  chase: { file: '/audio/chase.mp3', bytes: 644_798, bpm: 126.28, bars: 24, loopStart: 0.2, loopEnd: 45.7886, gain: 0.66, breath: { every: 0, seconds: 0 } },
};

/** Recorded music on (the synth stands in while loading or if a file fails); `?music=synth` forces the synth for a visit */
export const MUSIC_FILES_ON = true;

/** The moments the recorded music knows beyond the synth's: Ground League's arena and Sheru Bhai's lounge */
export type CueMode = Exclude<MusicMode, 'off'>;

export interface MusicCue {
  track: TrackId;
  /** this moment's level (times the track's gain) */
  gain: number;
  /** a low-pass, Hz (absent: open) */
  lowpass?: number;
  /** start the track from its loop's top rather than where it was left */
  fromTop?: boolean;
}

export const MUSIC_CUES: Record<CueMode, MusicCue | null> = {
  title: { track: 'night', gain: 1 },
  day: { track: 'day', gain: 1 },
  dusk: { track: 'night', gain: 0.95 },
  night: { track: 'night', gain: 0.9 },
  lounge: { track: 'night', gain: 0.85, lowpass: 1500 },
  watch: { track: 'chase', gain: 0.55, lowpass: 650 },
  chase: { track: 'chase', gain: 1, fromTop: true },
  league: { track: 'chase', gain: 0.5, fromTop: true },
  class: { track: 'day', gain: 0.8, lowpass: 1100 },
};

/** Seconds: an equal-power crossfade between moods; a chase punches in; after it, a cool-down back to the campus */
export const MUSIC_FADES = { mood: 3.5, punchIn: 0.5, coolDown: 2.5, filter: 0.6 } as const;

/** How long the move from one moment to the next takes (a filter or level change on the same track takes as long) */
export function musicFade(from: MusicMode, to: MusicMode): number {
  if (to === 'chase') return MUSIC_FADES.punchIn;
  if (from === 'chase') return MUSIC_FADES.coolDown;
  if (to === 'watch' || from === 'watch') return MUSIC_FADES.coolDown;
  return MUSIC_FADES.mood;
}

/** How far the music dips (share of its level) under a voice or a sound that matters, and for how long, seconds */
export const MUSIC_DUCKS = {
  /** a student's card open (held while it is) */
  dialogue: 0.3,
  /** each of Sheru Bhai's lines */
  sheru: { depth: 0.28, seconds: 2.8 },
  /** the APJ Christmas tree's bell */
  bell: { depth: 0.33, seconds: 2.4 },
  /** the selfie shutter */
  shutter: { depth: 0.3, seconds: 0.9 },
} as const;

/** Equal-power crossfade gains at share `p` (0..1) of the fade: the outgoing and the incoming */
export function equalPower(p: number): [out: number, into: number] {
  const q = Math.min(1, Math.max(0, p));
  return [Math.cos((q * Math.PI) / 2), Math.sin((q * Math.PI) / 2)];
}

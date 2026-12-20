/**
 * The gameplay films, as data. Two cuts, each a list of shots laid end to end on its music's bars:
 *
 * - `day` (FILM, 44 s, `tmp_launch/mvit-world-gta-16x9.mp4`), A DAY ON CAMPUS: the game's own third-person camera feel with the campus map
 *   in the corner, music synthesised offline (`filmScore.ts`, 90 BPM). Main Gate and Biscuit, a friend live (a wave, a handshake, a selfie
 *   together), the West Parking cycle, Sheru Bhai's lounge, a race through the Bus Yard, Last Bench Dodge ending on a slow-motion knockout.
 * - `sa` (FILM_SA, 61 s, `tmp_launch/mvit-world-gta-san-andreas-16x9.mp4`), the architecture cut: drone flights over the real campus (the
 *   red glass tower, the Main Block, Central Park, APJ Space, the Gazebo, the Bus Yard, the campus lit at dusk) between unhurried
 *   third-person play, the light going from a sunny morning through golden hour and sunset to dusk. Cut to a song the user supplies
 *   (`SA_SONG`, kept in `tmp_launch/`, never in `public/` or `dist/`; `filmSong.ts` edits it on its bars): the intro's riser over the
 *   first flight, the beat as the tower comes round, its lead as the cycle bell rings, a tape stop on the knockout, its last bars and
 *   final chord under the dusk flight and the title.
 *
 * `scripts/film.mjs --cut=<id>` records every shot from the real game the way `scripts/trailer.mjs` does (one page, a stepped clock) and saves
 * where the player and the camera were on every frame; `FilmCompositor.ts` (`?teaser=film&cut=<id>`) lays the map, the place names and the
 * end card over the frames. Plain data and erasable types only: Node reads this file as it is.
 */
import type { CamMove, Key } from './edit';

export const FILM_FPS = 30;
export const FILM_BPM = 90;
export const FILM_BEAT = 60 / FILM_BPM;
export const FILM_BAR = FILM_BEAT * 4;

export interface FilmShot {
  id: string;
  /** on screen from, and for how long, in the film (seconds) */
  at: number;
  len: number;
  /** the game's staging params, after `?autospawn&solo=1&nosound=1&cine=1&ultra=1&lowspec=0` */
  q: string;
  /** seconds of real time after the picture appears before the clock is held */
  live?: number;
  /** stepped seconds before the first frame */
  warm?: number;
  cam?: CamMove;
  keys?: Key[];
  cues?: { name: string; at: number }[];
  /** the place's name, shown as the shot opens (none: no name), or `titleAt` seconds into it */
  title?: string;
  titleAt?: number;
  /** the lens's exposure for the shot (`__cine.exposure`; the game's is 1.05): dusk comes up a little */
  exposure?: number;
  /** the end card (the name and the address) over this shot, from this many seconds into it */
  outro?: number;
  /** a line in the corner, the way a game says who came online */
  feed?: { at: number; name: string; text: string };
  /** the map in the corner (outdoors only) */
  radar: boolean;
  /**
   * Last Bench Dodge's knockout: the recorder plays on until the knockout starts, keeps the last `before` seconds, and goes on at `slow`
   * times the speed from there
   */
  knock?: { before: number; slow: number };
}

const B = FILM_BAR;
/** a bar is 80 frames exactly (90 BPM at 30 fps), so quarter bars fall on whole frames: no rounding */
const at = (bars: number) => bars * B;

export const FILM: FilmShot[] = [
  // MAIN GATE: the crane over the arch, then in through it with Biscuit at heel
  {
    id: 'arch',
    at: 0,
    len: at(1),
    q: 'id=1&time=09:40&at=1.2,30,0',
    radar: true,
    title: 'Main Gate',
    cam: { kind: 'path', ease: 'inout', keys: [
      { pos: [7.5, 1.6, 30.5], look: [0.5, 3.2, 15], fov: 44 },
      { pos: [4.0, 5.0, 26.0], look: [0, 5.6, 6], fov: 46 },
    ] },
  },
  {
    id: 'biscuit',
    at: at(1),
    len: at(1.5),
    q: 'id=1&time=09:40&dog=follow&at=1.2,25,0',
    live: 9,
    warm: 2.6,
    radar: true,
    keys: [{ code: 'KeyW', from: -0.4, to: 99 }],
    // low behind the two of them, the dog trotting at heel, the arch ahead
    cam: { kind: 'track', offset: [[1.0, -0.2, 3.4], [0.75, -0.1, 2.9]], lookY: 0.2, fov: 54 },
  },
  // A FRIEND, LIVE: Arjun walks up and waves, a handshake, then his selfie with you in it
  {
    id: 'friends',
    at: at(2.5),
    len: at(3),
    q: 'id=1&time=10:20&at=0,12,0&mate=Arjun',
    radar: true,
    feed: { at: 0.2, name: 'Arjun', text: 'is on campus' },
    warm: 3.8,
    cues: [
      { name: 'mate-in', at: -3.6 },
      { name: 'mate-wave', at: 0.4 },
      { name: 'mate-shake', at: 1.6 },
      { name: 'mate-selfie', at: 5.2 },
    ],
    keys: [
      { code: 'KeyF', from: 0.9 },
      { code: 'KeyY', from: 2.0 },
      { code: 'KeyY', from: 5.6 },
    ],
    cam: { kind: 'path', ease: 'linear', player: true, keys: [
      { pos: [1.1, 2.0, 15.2], look: [0, 1.25, 8.5], fov: 46 },
      { pos: [2.4, 1.55, 11.9], look: [0, 1.2, 11.0], fov: 44 },
      { pos: [2.35, 1.5, 11.2], look: [0, 1.2, 11.0], fov: 42 },
      { pos: [0.6, 1.5, 13.9], look: [0.3, 1.3, 10.4], fov: 42 },
    ] },
  },
  // WEST PARKING: off the stand and down the tree-lined road
  {
    id: 'cycle',
    at: at(5.5),
    len: at(2),
    q: 'id=1&time=10:40&ride=0',
    live: 11,
    radar: true,
    title: 'West Parking',
    keys: [
      { code: 'KeyW', from: -0.5, to: 99 },
      { code: 'KeyA', from: 0.6, to: 1.05 },
      { code: 'KeyD', from: 1.45, to: 1.85 },
      { code: 'KeyH', from: 2.8 },
    ],
    cam: { kind: 'track', offset: [[1.2, 0.75, 4.4], [0.7, 0.55, 3.9]], lookY: 0.15, fov: 52 },
  },
  // SHERU BHAI'S LOUNGE: on the velvet sofa beside him, and it rains
  {
    id: 'sheru',
    at: at(7.5),
    len: at(2),
    q: 'id=1&time=17:20&seat=vip-sofa',
    live: 12,
    radar: true,
    title: "Sheru Bhai's Lounge",
    cues: [{ name: 'rain', at: 0.7 }],
    // from the red carpet, pushing in on the sofa
    cam: { kind: 'path', ease: 'out', player: true, keys: [
      { pos: [-26.0, 1.45, 23.0], look: [-24.7, 1.05, 17.3], fov: 46 },
      { pos: [-25.6, 1.3, 21.3], look: [-24.7, 1.1, 17.4], fov: 42 },
    ] },
  },
  // THE BUS YARD: a race past the college buses, Arjun on your shoulder
  {
    id: 'bus',
    at: at(9.5),
    len: at(2),
    q: 'id=1&time=17:40&at=2,-131,-1.5708&mate=Arjun',
    radar: true,
    title: 'Bus Yard',
    cues: [{ name: 'mate-race', at: -0.6 }],
    keys: [{ code: 'KeyW', from: -0.4, to: 99 }, { code: 'ShiftLeft', from: -0.4, to: 99 }],
    cam: { kind: 'track', offset: [[-2.6, 0.2, 4.6], [2.2, 0.45, 4.0]], lookY: 0.1, fov: 50 },
  },
  // LAST BENCH DODGE: the bot reads every throw; then nobody does, and the bench goes over in slow motion
  {
    id: 'dodge',
    at: at(11.5),
    len: at(1.25),
    q: 'play=class&class=bench&dodge=bot',
    live: 19,
    radar: false,
    title: 'Last Bench Dodge',
  },
  {
    id: 'ko',
    at: at(12.75),
    len: at(1.75),
    q: 'play=class&class=bench',
    // held early (when the knockout comes after arrival varies from run to run): the recorder plays on, stepped, until it does
    live: 2,
    radar: false,
    knock: { before: 0.9, slow: 0.28 },
  },
  // THE ADDRESS: up over the courtyard at golden hour
  {
    id: 'outro',
    at: at(14.5),
    len: at(2),
    q: 'id=1&time=17:45&at=0,6,0',
    radar: false,
    outro: 0.5,
    cam: { kind: 'path', ease: 'out', keys: [
      { pos: [11.5, 8.5, 27], look: [0, 6.5, -6], fov: 46 },
      { pos: [15, 15.5, 33], look: [0, 8, -14], fov: 48 },
    ] },
  },
];

export const FILM_LENGTH = FILM[FILM.length - 1].at + FILM[FILM.length - 1].len;

// ---------------------------------------------------------------------------------------------------------------- the architecture cut

/** The song the `sa` cut is edited to: the user's own file, in `tmp_launch/` (gitignored), served to the compositor by the recorder only */
export const SA_SONG = 'Grand-Theft-Auto-San-Andreas-Theme-Song.mp3';
/** Its grid, measured (onset strength against a beat grid, steady to 5 ms over all six minutes): 97 BPM, the first beat 0.285 s in */
export const SA_BPM = 97;
export const SA_BEAT = 60 / SA_BPM;
export const SA_BAR = SA_BEAT * 4;
export const SA_ONE = 0.285;
/** bar k's downbeat in the song (and in the film, before the first edit) */
const bar = (k: number) => SA_ONE + k * SA_BAR;
/** a shot from bar `a` to bar `b` of the film */
const bars = (a: number, b: number) => ({ at: a === 0 ? 0 : bar(a), len: bar(b) - (a === 0 ? 0 : bar(a)) });

export const FILM_SA_LENGTH = 61;

export const FILM_SA: FilmShot[] = [
  // THE SKYLINE: the intro's riser, a slow flight in over the campus from the fields, the tower at its heart
  {
    id: 'skyline',
    ...bars(0, 2),
    q: 'id=1&time=09:30',
    radar: false,
    cam: { kind: 'path', ease: 'linear', keys: [
      { pos: [-78, 66, 164], look: [0, 14, -18], fov: 42 },
      { pos: [-32, 39, 82], look: [0, 12, -18], fov: 45 },
    ] },
  },
  // THE TOWER: the beat comes in as the red glass drum comes round, the wings and APJ Space behind it
  {
    id: 'tower',
    ...bars(2, 4),
    q: 'id=1&time=10:00',
    radar: false,
    title: 'Main Block',
    titleAt: 1.2,
    cam: { kind: 'orbit', center: [0, 0, -18.2], radius: [28, 23], height: [18, 12], angle: [-0.35, 0.85], lookY: [12, 10], fov: 50 },
  },
  // CENTRAL PARK TO THE GATE: high over the lawns, down to the street as you walk in with Biscuit at heel
  {
    id: 'park',
    ...bars(4, 6),
    q: 'id=1&time=10:15&dog=follow&at=1.2,30,0',
    live: 9,
    warm: 1,
    radar: false,
    title: 'Central Park',
    titleAt: 0.3,
    keys: [{ code: 'KeyW', from: -0.3, to: 99 }],
    cam: { kind: 'path', ease: 'inout', player: true, keys: [
      { pos: [-14, 30, 72], look: [0, 6, 10], fov: 50 },
      { pos: [-4, 12, 44], look: [1, 3, 18], fov: 48 },
      { pos: [1.9, 2.3, 18.6], look: [1.2, 1.3, 11], fov: 46 },
    ] },
  },
  // A FRIEND, LIVE: Arjun walks up and waves, a handshake (shoulder to shoulder, never in each other), then his selfie with you in it
  {
    id: 'friends',
    ...bars(6, 9),
    q: 'id=1&time=10:30&at=0,12,0&mate=Arjun',
    radar: true,
    title: 'Main Gate',
    titleAt: 3.6,
    feed: { at: 0.2, name: 'Arjun', text: 'is on campus' },
    warm: 3.8,
    cues: [
      { name: 'mate-in', at: -3.6 },
      { name: 'mate-wave', at: 0.25 },
      { name: 'mate-shake', at: 1.35 },
      { name: 'mate-selfie', at: 4.55 },
    ],
    keys: [
      { code: 'KeyF', from: 0.75 },
      { code: 'KeyY', from: 1.75 },
      { code: 'KeyY', from: 4.95 },
    ],
    cam: { kind: 'path', ease: 'linear', player: true, keys: [
      { pos: [1.1, 2.0, 15.2], look: [0, 1.25, 8.5], fov: 46 },
      { pos: [2.4, 1.55, 11.9], look: [0, 1.2, 11.0], fov: 44 },
      { pos: [2.35, 1.5, 11.2], look: [0, 1.2, 11.0], fov: 42 },
      { pos: [0.6, 1.5, 13.9], look: [0.3, 1.3, 10.4], fov: 42 },
    ] },
  },
  // SHERU BHAI'S LOUNGE: round the pergola by the Gazebo, you on the velvet sofa beside him, and it rains
  {
    id: 'lounge',
    ...bars(9, 10),
    q: 'id=1&time=11:30&seat=vip-sofa',
    live: 12,
    radar: false,
    title: "Sheru Bhai's Lounge",
    cues: [{ name: 'rain', at: 0.3 }],
    cam: { kind: 'orbit', center: [-24.7, 0, 17.3], radius: [8.4, 7.2], height: [3.1, 2.5], angle: [0.0, 0.7], lookY: [1.05, 1.05], fov: 42, player: true },
  },
  // WEST PARKING: on the lead, onto the red cycle, the bell, and off round the parking guard (he stands in the stand's line, 5 m on)
  {
    id: 'mount',
    ...bars(10, 11),
    q: 'id=1&time=15:30&at=-39.6,-22.5,0',
    live: 9,
    radar: true,
    title: 'West Parking',
    keys: [
      { code: 'KeyE', from: 0.12 },
      { code: 'KeyW', from: 0.95, to: 99 },
      { code: 'KeyD', from: 0.95, to: 2.0 },
      { code: 'KeyH', from: 1.45 },
    ],
  },
  // DOWN THE WEST ROAD: the lens lifts off behind you to a drone's height and looks on down the road, past the rooftops to the pond
  // and the Bus Yard's buses
  {
    id: 'ride',
    ...bars(11, 13),
    q: 'id=1&time=16:00&ride=0&at=-47,-31,0',
    live: 11,
    warm: 1.2,
    radar: true,
    keys: [{ code: 'KeyW', from: -1.2, to: 99 }],
    cam: { kind: 'track', offset: [[1.2, 0.8, 4.4], [-2, 22, 18]], lookY: 0.3, look: [[0, 0.3, 0], [3, 0, -14]], fov: 56 },
  },
  // THE BUS YARD AT GOLDEN HOUR: from high over the lined-up college buses, down beside you as you cruise past them
  {
    id: 'busyard',
    ...bars(13, 16),
    q: 'id=1&time=16:50&ride=0&at=-4,-128.5,-1.5708',
    live: 11,
    warm: 1.2,
    radar: true,
    title: 'Bus Yard',
    keys: [{ code: 'KeyW', from: -1.0, to: 99 }],
    cam: { kind: 'track', offset: [[-11, 17, 13], [2.6, 1.5, 6.2]], lookY: 0.5, fov: 52 },
  },
  // THE MAIN BLOCK AT SUNSET: low behind you on the way to its doors, the red tower going up and up
  {
    id: 'doors',
    ...bars(16, 17),
    q: 'id=1&time=17:45&at=3.2,4,0',
    radar: true,
    keys: [{ code: 'KeyW', from: -0.3, to: 99 }],
    cam: { kind: 'path', ease: 'linear', player: true, keys: [
      { pos: [5.0, 0.8, 9.5], look: [0, 8, -18.2], fov: 58 },
      { pos: [4.0, 1.0, 3.0], look: [0, 9, -18.2], fov: 56 },
    ] },
  },
  // THE CLASSROOM: in at the back, the Digital Board and the chalkboard ahead
  {
    id: 'class',
    ...bars(17, 18),
    q: 'play=class&time=17:50',
    live: 14,
    radar: false,
    title: 'The Classroom',
    cam: { kind: 'path', ease: 'out', player: true, keys: [
      { pos: [2.6, 1.75, -30.9], look: [-1.6, 1.8, -40], fov: 58 },
      { pos: [1.7, 1.65, -33.2], look: [-1.8, 1.8, -40], fov: 52 },
    ] },
  },
  // LAST BENCH DODGE: the bot reads every throw; then nobody does, and the bench goes over in slow motion as the music stops
  {
    id: 'dodge',
    ...bars(18, 19),
    q: 'play=class&class=bench&dodge=bot&time=17:50',
    live: 19,
    radar: false,
    title: 'Last Bench Dodge',
  },
  {
    id: 'ko',
    ...bars(19, 21),
    q: 'play=class&class=bench&time=17:50',
    live: 2,
    radar: false,
    knock: { before: 0.9, slow: 0.28 },
  },
  // DUSK: up and away over the lit campus and the glowing tower, the song's last bars, the name on its final chord
  {
    id: 'finale',
    at: bar(21),
    len: FILM_SA_LENGTH - bar(21),
    q: 'id=1&time=18:45&at=0,6,0',
    radar: false,
    exposure: 1.25,
    outro: 4.6,
    cam: { kind: 'path', ease: 'out', keys: [
      { pos: [9, 8, 5], look: [0, 11, -18.2], fov: 50 },
      { pos: [20, 26, 44], look: [0, 10, -18], fov: 48 },
      { pos: [36, 58, 104], look: [0, 6, -26], fov: 46 },
    ] },
  },
];

/** A song edited to a film: pieces of it laid end to end on the film's time */
export interface SongEdit {
  file: string;
  /** a piece runs from film time `at` (playing the song from `from`) until the next piece starts */
  pieces: { at: number; from: number }[];
  /** this piece stops like a tape on the knockout (the recorder finds it) */
  tapeStop: number;
  /** a filtered-noise riser into the beat, film seconds */
  riser: [number, number];
}
/** The `sa` cut's music: the first ten bars as they are (the intro, the beat), then from bar 14 (its lead comes in on the cycle), stopped
 *  like a tape on the knockout; after the slow motion, bar 144 on: its last two bars and final chord, ringing out under the end card.
 *  Every edit falls on a downbeat, and on the same bar of the bass's two-bar line */
export const SA_EDIT: SongEdit = {
  file: SA_SONG,
  pieces: [
    { at: 0, from: 0 },
    { at: bar(10), from: bar(14) },
    { at: bar(21), from: bar(144) },
  ],
  tapeStop: 1,
  riser: [0.9, bar(2)],
};

export interface FilmCut {
  id: string;
  shots: FilmShot[];
  length: number;
  /** the copy to share, in `tmp_launch/`, and the full-quality master in `tmp_launch/film/` */
  file: string;
  master: string;
  /** synthesised (filmScore.ts) or the song, edited (filmSong.ts) */
  music: { kind: 'score' } | ({ kind: 'song' } & SongEdit);
}
export const CUTS: Record<string, FilmCut> = {
  day: { id: 'day', shots: FILM, length: FILM_LENGTH, file: 'mvit-world-gta-16x9.mp4', master: 'master.mp4', music: { kind: 'score' } },
  sa: { id: 'sa', shots: FILM_SA, length: FILM_SA_LENGTH, file: 'mvit-world-gta-san-andreas-16x9.mp4', master: 'mvit-world-gta-san-andreas-master.mp4', music: { kind: 'song', ...SA_EDIT } },
};

/** The shot on screen at film time t, and its frame (the `day` cut unless another is given) */
export function filmAt(t: number, shots: FilmShot[] = FILM, length = FILM_LENGTH): { shot: FilmShot; frame: number } | null {
  if (t < 0 || t >= length) return null;
  let shot = shots[0];
  for (const s of shots) if (s.at <= t + 1e-6) shot = s;
  return { shot, frame: Math.floor((t - shot.at) * FILM_FPS + 1e-6) };
}

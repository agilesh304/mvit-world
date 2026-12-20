/**
 * A DAY ON CAMPUS, the gameplay film: 16:9, 44 s, the game's own third-person camera feel with the campus map in the corner, chill music,
 * almost no words. Main Gate and Biscuit, a friend live (a wave, a handshake, a selfie together), the West Parking cycle, Sheru Bhai's
 * lounge, a race through the Bus Yard, Last Bench Dodge ending on a slow-motion knockout, and the address.
 *
 * `scripts/film.mjs` records every `FILM` shot from the real game the way `scripts/trailer.mjs` does (one page, a stepped clock) and saves
 * where the player and the camera were on every frame; `FilmCompositor.ts` (`?teaser=film`) lays the map, the place names and the end card
 * over the frames, and `filmScore.ts` plays the music to the same bars. Plain data and erasable types only: Node reads this file as it is.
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
  /** the place's name, shown as the shot opens (none: no name) */
  title?: string;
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
    cam: { kind: 'path', ease: 'out', keys: [
      { pos: [11.5, 8.5, 27], look: [0, 6.5, -6], fov: 46 },
      { pos: [15, 15.5, 33], look: [0, 8, -14], fov: 48 },
    ] },
  },
];

export const FILM_LENGTH = FILM[FILM.length - 1].at + FILM[FILM.length - 1].len;

/** The shot on screen at film time t, and its frame */
export function filmAt(t: number): { shot: FilmShot; frame: number } | null {
  if (t < 0 || t >= FILM_LENGTH) return null;
  let shot = FILM[0];
  for (const s of FILM) if (s.at <= t + 1e-6) shot = s;
  return { shot, frame: Math.floor((t - shot.at) * FILM_FPS + 1e-6) };
}

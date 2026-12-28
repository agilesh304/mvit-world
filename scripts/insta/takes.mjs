/**
 * Every take of the seven reels (`scripts/insta.mjs` films them). `q`: the game's own test links that stage it; `len`: seconds of picture;
 * `live`: seconds of ordinary time before the clock is held; `skip`, `until`, `warm`: on to the moment; `cam(t, h)`, `rate(t, h)`,
 * `hour(t, h)`: functions of the take's own time, run inside the page (`stage.js`: only `t`, `h` and their own names exist there);
 * `blur`: sub-frames laid over each other; `keys`, `cues`: played by the take's time.
 *
 * Coordinates: +z is towards the Main Gate, -x the west road, the Buddha stands at the origin, the Red Tower at (0, -14).
 */
const NY = 'newyear=1&time=23:59';
const FINALE = `${NY}&nycountdown=9`;
const BENCH = 'season=default&play=class&class=bench&dodge=bot&time=14:10';
/** the bench's score as it goes up, for the cut's counter */
const marks = (t, h) => { const s = h.dodge?.score ?? 0; const m = (h.mem.marks ??= []); if (t >= 0 && m.at(-1)?.[1] !== s) m.push([Math.round(t * 1000) / 1000, s]); };
/** midnight's show filmed again from the same place, some seconds earlier or later (laid over each other in the cut) */
const again = (take, by) => ({ ...take, skip: take.skip + by });

export const TAKES = {
  // ================================================================ 1. New Year
  /** the hero, small, before the tower as the last minute runs round its ring */
  'ny-tower': {
    q: `${NY}&nycountdown=48&at=0.4,8.2,0`, len: 2.7, live: 7, player: true,
    cam: (t, h) => h.held({ ...h.path([[0, [1.5, 0.8, 13.0], [0.2, 11.4, -14], 74], [4, [0.95, 0.95, 11.4], [0.1, 12.2, -14], 71]], t) }, t, 1),
  },
  /** three friends and their chai */
  'ny-gang': {
    q: `${NY}&nycountdown=400&emote=cheers&friends=2&at=0,9.6,0`, len: 2.1, live: 13, warm: 0.4, player: true, cues: [{ name: 'cheer', at: 0.35 }],
    cam: (t, h) => h.held({ ...h.path([[0, [0.3, 1.35, 14.0], [0.12, 2.1, 8], 66], [4, [-0.02, 1.25, 13.4], [0.12, 2.4, 8], 64]], t) }, t, 1),
  },
  /** over the roofs, everything lit */
  'ny-air': {
    q: `${NY}&nycountdown=400&at=0.4,8.2,0`, len: 2.5, live: 6,
    cam: (t, h) => h.path([[0, [20, 21, 47], [2, 7, -8], 60], [4, [9, 25, 52], [0, 9, -10], 58]], t),
  },
  /** a sparkler in the hand */
  'ny-spark': {
    q: `${NY}&nycountdown=400&at=0,7.4,3.1416`, len: 4, live: 6, warm: 1.2, player: true, cues: [{ name: 'sparkler', at: -1.1 }],
    cam: (t, h) => h.held({ ...h.path([[0, [0.9, 1.15, 10.6], [0.1, 1.5, 7.4], 40], [4, [0.4, 1.2, 9.9], [0.05, 1.6, 7.4], 38]], t) }, t, 1),
  },
  /** 5, 4, 3, 2, 1: a second each, nearer every time */
  'ny-count': {
    q: `${NY}&nycountdown=45&at=0.4,8.2,0`, len: 5, live: 7, player: true, warm: 0,
    until: (h) => h.midnight <= 5,
    cam: (t, h) => {
      const [i, k] = [Math.min(4, Math.floor(t)), h.out(t % 1, 2)];
      const s = [
        [[0, 1.2, 27], [0, 1.6, 24.4], [0, 5.5, -8], 60, 54],
        [[9.5, 1.5, 38], [8.6, 1.5, 38.8], [6.6, 2.4, 45], 60, 54],
        [[3.4, 0.7, 5.6], [2.8, 0.75, 4.9], [0, 1.9, 0], 56, 50],
        [[0.8, 1.7, 9.9], [0.7, 1.7, 9.6], [0.4, 1.6, 8.2], 44, 38],
        [[0, 9, 6], [0, 11.5, 0.5], [0, 16.5, -14], 50, 40],
      ][i];
      return { from: h.mix(s[0], s[1], k), at: s[2], fov: h.lerp(s[3], s[4], k) };
    },
  },
  /** the finale over the gate road, from the ground */
  'ny-boom': {
    q: `${FINALE}&at=0.4,8.2,0`, len: 2.8, live: 7, skip: 162, skipStep: 400, warm: 1, player: true,
    cam: (t, h) => h.held({ ...h.path([[0, [0, 1.1, 27.5], [0, 13, -10], 78], [4.5, [0, 1.6, 24.5], [0, 16, -10], 74]], t) }, t, 1.4),
  },
  /** ...from behind the hero... */
  'ny-boom-hero': {
    q: `${FINALE}&at=0.2,9.6,0`, len: 3.6, live: 7, skip: 166, skipStep: 400, warm: 1, player: true, seed: 11,
    cam: (t, h) => h.held({ ...h.path([[0, [0.75, 0.75, 12.2], [0.1, 6.5, -12], 74], [4, [0.6, 0.9, 11.6], [0.1, 8.5, -12], 72]], t) }, t, 1.2),
  },
  /** ...and from the air, among them */
  'ny-boom-air': {
    q: `${FINALE}&at=0.4,8.2,0`, len: 4.6, live: 7, skip: 163, skipStep: 400, warm: 1, seed: 13,
    cam: (t, h) => h.path([[0, [26, 20, 40], [0, 17, -12], 72], [6, [9, 31, 58], [0, 17, -8], 66]], t),
  },
  /** a sky of lanterns after it all */
  'ny-lantern': {
    q: `${NY}&nycountdown=400&at=0.4,8.2,0`, len: 3.7, live: 6, warm: 6, player: true, cues: [{ name: 'lanterns', at: -5.8 }],
    cam: (t, h) => h.held({ ...h.path([[0, [0.9, 0.7, 12.4], [0.2, 5.2, -6], 70], [5, [1.3, 0.8, 13.2], [0.2, 7.2, -6], 70]], t) }, t, 1),
  },

  // (the take again, at other moments of the finale: `again`, below)

  // ================================================================ 2. Kick the Stone
  /** this is a stone */
  'st-stone': {
    q: 'season=default&at=-20.4,-61.4,-1.5708&time=09:20', len: 2, exposure: () => 1.3, live: 7,
    cam: (t, h) => h.path([[0, [-15.3, 0.2, -60.7], [-16.02, 0.08, -61.4], 36], [3, [-15.48, 0.17, -60.88], [-16.02, 0.09, -61.4], 28]], t),
  },
  /** this is an engineering student */
  'st-face': {
    q: 'season=default&at=-18.2,-61.4,-1.5708&time=09:20', len: 2.1, exposure: () => 1.6, live: 7, player: true,
    cam: (t, h) => ({ from: [-16.55 - t * 0.1, 1.5, -61.05], at: [h.player[0], 1.42, h.player[2]], fov: 27 - t * 1.6 }),
  },
  /** eye to eye: the stone in front, him behind it */
  'st-duel': {
    q: 'season=default&at=-20.4,-61.4,-1.5708&time=09:20', len: 1.9, exposure: () => 1.45, live: 7, player: true,
    cam: (t, h) => h.path([[0, [-14.9, 0.16, -61.15], [-18.4, 0.72, -61.4], 40], [3, [-15.25, 0.15, -61.3], [-18.4, 0.75, -61.4], 36]], t),
  },
  /** the run-up and the kick, time all but standing still as the foot meets it */
  'st-kick': {
    q: 'season=default&at=-22.6,-61.4,-1.5708&time=09:20', len: 4.4, exposure: () => 1.4, live: 7, warm: 0.2, player: true, blur: 6,
    keys: [{ code: 'KeyW', from: 0, to: 9 }, { code: 'ShiftLeft', from: 0, to: 9 }, { code: 'KeyK', from: 0.62, to: 0.9 }],
    rate: (t, h) => {
      if (h.mem.hit === undefined && h.stone[3] > 0.5) h.mem.hit = t;
      if (h.mem.hit === undefined) return h.stone[0] - h.player[0] < 1.9 ? 0.16 : 0.9;
      return h.lerp(0.07, 0.8, h.smooth((t - h.mem.hit - 1.1) / 0.8));
    },
    cam: (t, h) => {
      const near = h.smooth((h.player[0] + 21) / 4.5);
      const s = h.stone;
      const x = h.mem.hit === undefined ? -16 : h.lerp(-16, s[0], h.smooth((t - h.mem.hit - 0.9) / 1.2));
      return { from: [x + h.lerp(1.9, 1.35, near), h.lerp(0.42, 0.24, near), -60.05], at: [x - h.lerp(1.6, 0.35, near), h.lerp(0.75, 0.42, near), -61.4], fov: h.lerp(58, 46, near) };
    },
  },
  /** after it, at a stone's height */
  'st-chase': {
    q: 'season=default&at=-22.6,-61.4,-1.5708&time=09:20', len: 4.1, exposure: () => 1.4, live: 7, warm: 0.2, player: true, blur: 6,
    keys: [{ code: 'KeyW', from: 0, to: 9 }, { code: 'ShiftLeft', from: 0, to: 9 }, { code: 'KeyK', from: 0.62, to: 0.9 }],
    rate: (t, h) => (h.stone[3] > 0.5 || h.mem.go ? ((h.mem.go = 1), 0.5) : 1),
    cam: (t, h) => ({ from: [h.stone[0] + 1.7, 0.3, h.stone[2] + 0.75], at: [h.stone[0] - 0.9, 0.45, h.stone[2]], fov: 56 }),
  },
  /** nobody asked: the stone at rest, two shoes, the lines of a referee's screen */
  'st-var': {
    q: 'season=default&at=-22.6,-61.4,-1.5708&time=09:20', len: 1.7, exposure: () => 1.3, live: 7, warm: 4.4, player: true,
    keys: [{ code: 'KeyW', from: -4.4, to: -1.75 }, { code: 'ShiftLeft', from: -4.4, to: -1.9 }, { code: 'KeyK', from: -3.75, to: -3.4 }],
    cam: (t, h) => ({ from: [h.stone[0] + 0.1, 3.3 - t * 0.1, h.stone[2] + 1.5], at: [h.stone[0] - 0.12, 0.1, h.stone[2] - 0.12], fov: 44 }),
  },
  /** the celebration nobody needed */
  'st-hype': {
    q: 'season=default&at=-8,-61.4,-1.5708&time=09:20', len: 2.8, exposure: () => 1.4, live: 7, warm: 0.6, player: true, cues: [{ name: 'emote-hype', at: -0.4 }], rate: () => 0.55,
    // from before him, whichever way he turned to cheer
    cam: (t, h) => { h.mem.yaw ??= h.yaw; h.mem.now = h.yaw; return { ...h.orbit([h.player[0], 0, h.player[2]], 2.7, 0.5, h.yaw + 0.3 + t * 0.12, 1.25), fov: 58 }; },
  },
  /** how far home is */
  'st-wide': {
    q: 'season=default&at=-8,-61.4,-1.5708&time=09:20', len: 3.6, exposure: () => 1.2, live: 7, player: true,
    keys: [{ code: 'KeyW', from: 0.2, to: 9 }],
    cam: (t, h) => h.path([[0, [-15.5, 2.2, -60.6], [6, 1.0, -61.4], 50], [3.5, [-19.5, 7.5, -59.8], [10, 0.5, -61.4], 52]], t),
  },

  // ================================================================ 3. Sitting and looking
  /** the red ground, the sun going down over the blocks */
  'vb-ground': {
    q: 'season=default&seat=ground-east&time=17:50', len: 6.6, live: 8, exposure: () => 1.35, player: true, hour: (t, h) => 17.83 + t * 0.055,
    cam: (t, h) => h.path([[0, [126.7, 1.2, -161.7], [112, 2.3, -160.9], 50], [6.6, [126.2, 1.3, -160.8], [112, 2.5, -160.9], 47]], t),
  },
  'vb-face': {
    q: 'season=default&seat=ground-east&time=18:05', len: 5.8, live: 8, player: true,
    cam: (t, h) => h.path([[0, [120.6, 1.25, -159.2], [122.9, 1.12, -161], 34], [5, [120.4, 1.2, -160.3], [122.9, 1.12, -161], 32]], t),
  },
  /** the pond at blue hour */
  'vb-pond': {
    q: 'season=default&seat=pond-east&time=18:50', len: 6.6, live: 8, player: true, hour: (t, h) => 18.72 + t * 0.05,
    cam: (t, h) => h.path([[0, [0.7, 1.42, -95.3], [-13, 1.7, -92.0], 50], [6, [0.3, 1.36, -94.2], [-13, 2.1, -92.6], 48]], t),
  },
  /** low over the water, back at them */
  'vb-water': {
    q: 'season=default&seat=pond-east&time=19:05', len: 5.8, live: 8, player: true,
    cam: (t, h) => h.path([[0, [-7.3, 0.55, -95.5], [-3.3, 1.75, -94], 50], [5, [-6.9, 0.6, -93.7], [-3.3, 1.8, -94], 47]], t),
  },
  /** the black steps, the dome across the road */
  'vb-steps': {
    q: 'season=default&seat=steps-west&time=19:10', len: 5, live: 8, player: true,
    cam: (t, h) => h.path([[0, [-19.6, 1.9, 55.2], [-25.6, 1.5, 47], 50], [5, [-20.6, 1.75, 55.6], [-25.4, 1.6, 47], 46]], t),
  },
  /** the lounge under the dome, a friend and a lamp */
  'vb-sofa': {
    q: 'season=default&seat=vip-sofa&time=20:20', len: 5, live: 9, player: true,
    cam: (t, h) => h.path([[0, [-26.7, 1.3, 21.2], [-24.95, 1.35, 17.4], 52], [5, [-25.4, 1.2, 21.7], [-24.75, 1.4, 17.4], 48]], t),
  },
  /** night at APJ Space */
  'vb-night': {
    q: 'season=default&seat=apj-middle&time=20:40', len: 7.1, live: 8, player: true,
    cam: (t, h) => h.path([[0, [39.6, 1.2, 12.0], [36.4, 2.2, 0], 56], [6, [38.9, 1.5, 12.6], [35.8, 5.2, 0], 60]], t),
  },
  /** the courtyard, windows waking one by one */
  'vb-dusk': {
    q: 'season=default&seat=courtyard-sw&time=18:40', len: 5.8, live: 8, player: true, hour: (t, h) => 18.55 + t * 0.14,
    cam: (t, h) => h.path([[0, [-10.0, 1.5, 8.2], [-2.8, 5.0, -6], 62], [6, [-9.3, 1.55, 8.9], [-2.4, 5.8, -7], 62]], t),
  },

  // ================================================================ 4. Back Bench Dodge
  /** the room, the board, one voice */
  'dg-room': {
    q: BENCH, len: 3, ready: 'dodge', warm: 0,
    cam: (t, h) => h.held(h.path([[0, [2.9, 2.5, -30.8], [-0.6, 0.9, -37.6], 66], [3, [2.4, 2.15, -31.4], [-0.6, 1.0, -37.6], 60]], t), t, 1),
  },
  /** the two of them, the whole room between: over the back bench's shoulder */
  'dg-over': {
    q: BENCH, len: 2.6, ready: 'dodge', warm: 0, rate: () => 0.27,
    cam: (t, h) => h.held({ from: [0.34 - t * 0.02, 1.24, -30.3], at: [-0.12, 1.3, -38.2], fov: 44 - t * 1.2 }, t, 0.8),
  },
  'dg-sir': {
    q: BENCH, len: 2, ready: 'dodge', warm: 0, until: (h) => (h.dodge?.time ?? 0) > 1.45, rate: () => 0.28,
    cam: (t, h) => { const x = (h.mem.x = h.lerp(h.mem.x ?? h.dodge?.sirs[0] ?? -0.3, h.dodge?.sirs[0] ?? -0.3, 0.2)); return h.held({ from: [x + 0.18, 1.42, -36.7 - t * 0.12], at: [x, 1.6, -39.0], fov: 34 - t * 2 }, t, 0.7); },
  },
  /** ...and his eyes */
  'dg-glare': {
    q: BENCH, len: 1.4, ready: 'dodge', warm: 0, until: (h) => (h.dodge?.time ?? 0) > 1.5, rate: () => 0.2,
    cam: (t, h) => { const x = (h.mem.x = h.lerp(h.mem.x ?? h.dodge?.sirs[0] ?? -0.3, h.dodge?.sirs[0] ?? -0.3, 0.3)); return { from: [x + 0.03, 1.66, -37.2], at: [x, 1.665, -39.0], fov: 12.5 - t * 0.8 }; },
  },
  'dg-eyes': {
    q: BENCH, len: 1.4, ready: 'dodge', warm: 0, rate: () => 0.5,
    cam: (t, h) => { const p = h.dodge?.head ?? [0, 1.2, -31.7]; return { from: [0.12, 1.24, -33.0 + t * 0.12], at: [0, p[1], p[2]], fov: 34 - t * 2.4 }; },
  },
  /** nothing but the eyes */
  'dg-stare': {
    q: BENCH, len: 1.4, ready: 'dodge', warm: 0, rate: () => 0.4,
    cam: (t, h) => { const p = h.dodge?.head ?? [0, 1.2, -31.7]; return { from: [0.05, 1.23, -33.1], at: [0, p[1] + 0.035, p[2]], fov: 11.5 - t * 0.8 }; },
  },
  /** one chalk, all the time in the world */
  'dg-matrix': {
    q: BENCH, len: 5.6, ready: 'dodge', warm: 0, blur: 3,
    until: (h) => !!h.dodge?.throws.find((x) => x.kind === 'straight' && x.at),
    rate: () => 0.085,
    cam: (t, h) => {
      const c = (h.mem.c ??= h.dodge?.throws.find((x) => x.kind === 'straight' && x.at)?.id);
      const x = h.dodge?.throws.find((q) => q.id === c);
      if (x) h.mem.lane = [x.lane, x.impact - h.dodge.time];
      if (x?.at) h.mem.x = x.at;
      const p = h.mem.x ?? [0, 1.5, -38];
      const head = h.dodge?.head ?? [0, 1.2, -31.7];
      if (x && h.dodge.time >= x.impact) h.mem.hit ??= t;
      const near = h.smooth((p[2] + 35) / 2.4);
      // with it, until the last arm's length: there he is, and it goes on by itself
      return { from: [h.lerp(p[0] + 0.1, 0.1, near), h.lerp(p[1] + 0.07, 1.24, near), Math.min(p[2] - 0.46, -33.05)], at: h.mix([p[0] * 0.55, p[1] + 0.02, p[2] + 1.4], [head[0] * 0.62, head[1] + 0.02, head[2]], near), fov: h.lerp(54, 47, near) };
    },
  },
  /** faster and faster */
  'dg-fast': {
    q: BENCH, len: 4.4, ready: 'dodge', skip: 41, warm: 0.5, seed: 21, each: marks,
    cam: (t, h) => { const p = h.dodge?.head ?? [0, 1.2, -31.7]; const m = (h.mem.at = h.mix(h.mem.at ?? p, p, 0.12)); return { from: [0.4, 1.38, -33.7], at: [m[0] * 0.6, 1.12, -31.7], fov: 50 }; },
  },
  /** ...from the back wall */
  'dg-back': {
    q: BENCH, len: 2.6, ready: 'dodge', skip: 34, warm: 0.5, seed: 6, each: marks,
    cam: (t, h) => h.held({ from: [0.62, 1.62, -30.5], at: [-0.12, 1.0, -36], fov: 56 }, t, 2),
  },
  /** ...from the side, the first of them alone */
  'dg-side': {
    q: BENCH, len: 5, ready: 'dodge', skip: 13, warm: 0.5, seed: 8, each: marks,
    cam: (t, h) => h.held({ from: [-1.75, 1.3, -33.2], at: [0.05, 1.02, -31.7], fov: 50 }, t, 1.6),
  },
  /** the one that got him */
  'dg-hit': {
    q: BENCH, len: 7.8, ready: 'dodge', skip: 11, warm: 0.2, blur: 3, cues: [{ name: 'caught', at: -0.2 }],
    rate: (t, h) => {
      const c = h.dodge?.throws.find((x) => x.at && x.state === 'coming');
      if (h.dodge?.phase === 'out') h.mem.out ??= t;
      if (h.mem.out !== undefined) return h.lerp(0.35, 1, h.smooth((t - h.mem.out - 1.4) / 1));
      return c && c.impact - h.dodge.time < 0.22 ? 0.12 : 1;
    },
    cam: (t, h) => h.held({ from: [1.75, 1.35, -33.0], at: [0.05, 0.95, -31.6], fov: 52 }, t, 1),
  },

  // ================================================================ 5. The campus, filmed
  /** through the Arch Gate at sunrise */
  'cn-gate': {
    q: 'season=default&at=-37,150,0&time=06:35', len: 5, live: 7, hour: (t, h) => 6.55 + t * 0.05,
    cam: (t, h) => h.path([[0, [-39.6, 2.4, 197], [-40.4, 4.0, 168], 62], [2.6, [-37.5, 1.9, 176.5], [-37.6, 3.0, 158], 62], [3.7, [-37.2, 2.4, 164], [-35.5, 3.0, 140], 62], [5, [-36.4, 6.6, 153], [-28, 3.4, 104], 60]], t),
  },
  /** a racing drone up the avenue */
  'cn-fpv': {
    q: 'season=default&at=-26.3,100,0&time=07:40', len: 4.5, live: 7, blur: 4,
    cam: (t, h) => h.path([[0, [-34, 3.2, 141], [-29, 2.6, 128], 84], [1.1, [-27.2, 1.5, 116], [-26.2, 1.6, 98], 90], [2.3, [-26.2, 1.3, 86], [-27.4, 1.7, 68], 90], [3.3, [-30, 2.4, 58], [-26, 2.4, 36], 88], [4.5, [-19, 4.6, 31], [0, 4.4, 10], 82]], t),
  },
  /** under the gate's arch and up the tower */
  'cn-main': {
    q: 'season=default&at=6,20,0&time=08:20', len: 4.4, live: 7,
    cam: (t, h) => h.path([[0, [0, 1.0, 21.5], [0, 2.4, 0], 58], [2.6, [0, 1.25, 11.6], [0, 4.6, -10], 58], [5, [0, 2.0, 5.4], [0, 12.5, -14], 62]], t),
  },
  /** the globe, leaves going by */
  'cn-globe': {
    q: 'season=default&at=-14,30,0&time=16:40', len: 5, live: 7,
    cam: (t, h) => ({ ...h.orbit([6.6, 1.0, 45], 9.2 - t * 0.35, 1.5 + t * 0.35, -0.9 + t * 0.2, 1.4), fov: 50 }),
  },
  /** straight down on it all */
  'cn-top': {
    q: 'season=default&at=0,20,0&time=15:50', len: 2.9, live: 7,
    cam: (t, h) => { const a = 0.35 + t * 0.09; const y = 34 + t * 3.4; return { from: [Math.sin(a) * 1.2, y, -2 + Math.cos(a) * 1.2], at: [0, 0, -2], fov: 60 }; },
  },
  /** the scooter in the rush */
  'cn-ride': {
    q: 'season=default&play=ride&go=1&rider=bot&vehicle=scooter&seen=chase&seed=4&bell=200', len: 3.9, ready: 'ride', skip: 22, warm: 0, player: false, blur: 4, rate: () => 0.8,
    cam: (t, h) => { const k = h.smooth(t / 4.2); return { ...h.beside(h.lerp(3.3, 2.1, k), h.lerp(3.9, 3.5, k), h.lerp(2.9, 2.35, k), h.lerp(1.0, 0.85, k), h.lerp(1.6, 0.3, k)), fov: 60 }; },
  },
  /** the canteen's dog */
  'cn-dog': {
    q: 'season=default&hold=samosa&at=4.6,-67.8,3.14&time=17:00', len: 3, live: 8, warm: 2.5, player: true, exposure: () => 1.55,
    cam: (t, h) => h.path([[0, [5.45, 0.75, -64.3], [4.28, 1.0, -69.5], 48], [4, [5.1, 0.62, -65.0], [4.3, 1.02, -69.5], 44]], t),
  },
  /** from gold to blue, the windows coming on */
  'cn-lapse': {
    q: 'season=default&at=0,-4,3.14&time=17:20', len: 6, live: 7, hour: (t, h) => 17.4 + h.smooth(t / 5.7) * 2.4,
    cam: (t, h) => h.path([[0, [-15, 8.5, 21], [0, 6.2, -14], 60], [6, [-7, 11.5, 22.5], [0, 6.6, -14], 58]], t),
  },
  /** last light over everything */
  'cn-night': {
    q: 'season=default&at=0,8,0&time=19:48', len: 6.4, live: 7,
    cam: (t, h) => h.path([[0, [-7, 11.5, 22.5], [0, 6.6, -14], 58], [6.4, [7, 31, 54], [0, 5.5, -9], 56]], t),
  },

  // ================================================================ 6. New Year together
  /** nobody: one student on a bench, the lights on */
  'gt-alone': {
    q: 'newyear=1&nycountdown=5000&seat=courtyard-sw&time=22:10', len: 4, live: 9, player: true,
    cam: (t, h) => h.held(h.path([[0, [-11.6, 2.3, 10.6], [-5.6, 1.7, 1.5], 50], [4, [-10.9, 2.0, 9.8], [-5.4, 1.7, 1.5], 47]], t), t, 1),
  },
  /** ...and then not */
  'gt-come': {
    q: `${NY}&nycountdown=400&emote=cheers&friends=2&mates=figures&at=0,9.6,0`, len: 3, live: 13, warm: 0.2, player: true, cues: [{ name: 'emote-hype', at: 0.4 }],
    cam: (t, h) => h.held({ ...h.path([[0, [2.6, 1.7, 14.6], [0, 1.5, 9.8], 58], [3, [1.2, 1.45, 13.9], [0, 1.6, 9.8], 54]], t) }, t, 1),
  },
  /** the phone in the hand: a thumb on the stick, a thumb on the picture */
  'gt-walk': {
    ui: true, q: 'newyear=1&nycountdown=2900&time=23:11&at=0.4,31,0', clock: '2026-12-31T23:11:40+05:30', len: 4.6, live: 11, warm: 1,
    touches: [{ from: 0.25, to: 4.5, path: [[82, 632], [82, 588]], glide: 0.3 }],
  },
  /** everybody writes to everybody */
  'gt-chat': {
    ui: true, q: 'newyear=1&time=23:24&nycountdown=2150&look=0.2&friends=2&at=0.4,31,0', clock: '2026-12-31T23:24:20+05:30', hide: '.chat-only', len: 7.2, live: 14, warm: 4,
    does: [{ at: -3.6, on: '[aria-label^="Chat with everyone"]' }, { at: 3.0, on: '.chat-input', type: 'on my way! save me a cracker' }, { at: 4.1, on: '.chat-send' }],
    chat: [[-9, 'Divya', 'ECE', 'who is here tonight?'], [-8, 'Karthik', 'MECH', 'me! near the Buddha'], [0.4, 'Praveen', 'CSE', 'bringing crackers 🔥'], [1.6, 'Divya', 'ECE', 'half an hour to go, come fast'], [4.9, 'Karthik', 'MECH', 'welcome da 🎉']],
  },
  /** lights in the hand and a rocket off the ground */
  'gt-rocket': {
    q: `${NY}&nycountdown=400&at=0.3,8.0,0`, len: 4, live: 9, warm: 0.6, player: true, cues: [{ name: 'pot', at: -0.4 }, { name: 'rocket', at: 0.1 }],
    cam: (t, h) => h.held(h.path([[0, [0.7, 1.0, 14.6], [0, 2.2, 6], 60], [1.3, [0.6, 1.05, 22.5], [0, 12, 6], 74], [4, [0.3, 1.1, 25.5], [0, 14.5, 6], 78]], t), t, 1),
  },
  /** out on the highway, the lamp on */
  'gt-ride': {
    q: 'season=default&ride=6&at=-172.7,1174.25,-2.99&seen=chase&time=18:35', len: 4, live: 16, warm: 2.6, keys: [{ code: 'KeyW', from: -2.6, to: 9 }], blur: 4, player: true,
    cam: (t, h) => { const y = h.yaw + 2.72 - t * 0.12; return { from: [h.player[0] + Math.sin(y) * 3.6, h.player[1] + 0.15, h.player[2] + Math.cos(y) * 3.6], at: [h.player[0], h.player[1] + 0.05, h.player[2]], fov: 62 }; },
  },

  // ================================================================ 7. After the rain
  /** the first drops on the plaza, a hand's height over the water */
  'mn-drops': {
    q: 'season=default&weather=rain&time=09:10&at=4.4,-1.2,0', len: 4.6, live: 8, exposure: () => 1.1, player: true,
    cam: (t, h) => h.held(h.path([[0, [7.4, 0.42, 3.4], [3.6, 1.5, -8], 56], [4.6, [6.7, 0.55, 2.4], [3.0, 2.4, -9], 54]], t), t, 0.5),
  },
  /** straight up the tower into it */
  'mn-tower': {
    q: 'season=default&weather=storm&time=09:20&at=0,20,0', len: 3.6, live: 8,
    cam: (t, h) => h.path([[0, [2.6, 0.9, -4.2], [0, 11, -13], 74], [3.6, [1.6, 1.0, -5.4], [0, 14, -13], 78]], t),
  },
  /** dry, looking out: the lobby's doors and the grey behind them */
  'mn-door': {
    q: 'season=default&weather=rain&time=09:40&at=0,-13.5,0', len: 3.8, live: 9, player: true,
    cam: (t, h) => h.path([[0, [1.5, 1.9, -17.6], [0, 1.5, -6], 54], [3.8, [0.9, 1.85, -16.4], [0, 1.5, -5], 52]], t),
  },
  /** rain on the pond */
  'mn-pond': {
    q: 'season=default&weather=rain&time=10:20&at=0.4,-98,0', len: 3.4, live: 8,
    cam: (t, h) => h.path([[0, [-5.2, 0.9, -96.2], [-15, 1.4, -91], 52], [3.4, [-6.1, 1.0, -95.6], [-15, 1.6, -90.6], 50]], t),
  },
  /** it stops: the sun under the cloud, the ground still wet */
  'mn-gold': {
    q: 'season=default&weather=after&time=17:25&at=-1.4,17.5,3.1416', len: 5.2, live: 8, player: true, keys: [{ code: 'KeyW', from: -0.8, to: 9 }],
    cam: (t, h) => h.path([[0, [2.8, 0.42, 23.2], [-0.4, 2.0, 6], 56], [5.2, [1.6, 0.75, 19.8], [-0.4, 3.6, 0], 58]], t),
  },
  /** low along the avenue, into the light */
  'mn-fly': {
    q: 'season=default&weather=after&time=17:35&at=-26.3,100,0', len: 4.6, live: 8, blur: 4,
    cam: (t, h) => h.path([[0, [-26.4, 0.8, 74], [-26.6, 1.4, 92], 82], [1.6, [-26.0, 1.2, 98], [-28, 1.8, 116], 86], [3.2, [-29.5, 4.2, 126], [-36, 3.6, 146], 82], [4.6, [-34, 11, 141], [-44, 4, 176], 74]], t),
  },
  /** the globe against the sun */
  'mn-globe': {
    q: 'season=default&weather=after&time=17:45&at=-14,30,0', len: 3.4, live: 11,
    cam: (t, h) => ({ ...h.orbit([6.6, 0.8, 45], 7.6 - t * 0.3, 0.6 + t * 0.12, 2.1 + t * 0.12, 1.7), fov: 52 }),
  },
  /** the highway home */
  'mn-road': {
    q: 'season=default&weather=after&ride=6&at=-172.7,1174.25,-2.99&seen=chase&time=17:50', len: 5, live: 16, warm: 3, keys: [{ code: 'KeyW', from: -3, to: 9 }], blur: 4, player: true,
    cam: (t, h) => { const y = h.yaw + 3.75 - t * 0.2; return { from: [h.player[0] + Math.sin(y) * (4.6 - t * 0.15), h.player[1] - 0.1 + t * 0.12, h.player[2] + Math.cos(y) * (4.6 - t * 0.15)], at: [h.player[0], h.player[1] + 0.1, h.player[2]], fov: 60 }; },
  },
  /** night in the puddles */
  'mn-night': {
    q: 'season=default&weather=after&time=19:35&at=0,8,0', len: 6, live: 8,
    cam: (t, h) => h.path([[0, [7.4, 0.42, 3.4], [1.6, 4.2, -12], 64], [3, [7.6, 3.4, 5.2], [0.6, 5.4, -13], 63], [6, [6.4, 11.5, 8.8], [0, 6.4, -13], 62]], t),
  },
};
for (const id of ['ny-boom', 'ny-boom-hero', 'ny-boom-air']) {
  TAKES[`${id}-b`] = again(TAKES[id], 6.5);
  TAKES[`${id}-c`] = again(TAKES[id], -9);
}

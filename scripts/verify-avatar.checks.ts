/**
 * Character Engine 2.0 (src/core/avatar, characters/heroRig.ts, heroCrowd.ts) and the avatar studio (ui/studio), played by `npm run verify`
 * (scripts/verify-world.checks.tsx calls all four, each in a block of its own; the draw calls of a whole frame are counted in its sweep of the map).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import * as THREE from 'three';
import { COPY } from '../src/core/copy/dictionary';
import { FACE } from '../src/core/avatar/body';
import { crowdLook, instancedLook } from '../src/core/avatar/crowdLook';
import { FOOT, Locomotion, dutyOf, phaseStep, strideLength } from '../src/core/avatar/gait';
import { EYES, MOUTH, paintAvatar } from '../src/core/avatar/paint';
import { BONE_PARENT, ELBOW_STRAIGHT, HERO_BONE, HERO_HIP_Y, heroJoints } from '../src/core/avatar/skeleton';
import {
  BEARDS, BOTTOM_COLOURS, BROW_SHAPES, EYEWEAR, EYE_COLOURS, EYE_SHAPES, HAIR_COLOURS, HAIR_STYLES, LOOK_BITS, LOOK_COUNTS, MOUTHS, NOSE_SHAPES, OUTFITS, PRESETS, SHIRT_COLOURS, SHOES, SKIN_TONES,
  cleanLook, decodeLook, defaultLook, encodeLook, lookFromYaw, lookIntoYaw, packLook, plainYaw, randomLook, sameLook, unpackLook, type AvatarLookSpec,
} from '../src/core/avatar/spec';
import { FRAMINGS, POSES, STUDIO_TABS, TAB_SHOT, Turntable, fromPreset, poseIn, sameDraft, shuffled, studioLens, studioStage, studioTab, withField, withStyle, type StudioDraft } from '../src/core/avatar/studio';
import { StudioStage } from '../src/core/avatar/StudioScene';
import { AVATAR_STYLES, type AvatarStyle } from '../src/core/characters/avatarMesh';
import { HERO_REMOTES, HeroCrowd, type HeroDress } from '../src/core/characters/heroCrowd';
import { createHeroRig, heroForearm, heroFace, heroGreetHand, heroHand, heroMark, heroTriangles, poseHero, PHONE, PHONE_KINDS, type HeroPose, type HeroRig } from '../src/core/characters/heroRig';
import { EMOTE_KINDS, EMOTE_SECONDS, POINT, STANDOFF, emoteCode } from '../src/core/presence/emotes';
import { GREET, GREET_HAND, greetHandMotion } from '../src/core/presence/greet';
import { LiveCrowd, packPose, readCard, readPose, type PoseRow } from '../src/core/presence/crowd';
import { ROOM_LIMITS, RoomCore, type RoomPort } from '../src/core/room/roomCore';
import { PHONE_HIDE } from '../src/core/characters/AvatarKit';

type Check = (name: string, ok: boolean, detail?: string) => void;
const REST: HeroPose = { phase: 0, amount: 0, speed: 0, sit: 0, seat: 0, arm: 0, wave: 0, lean: 0, hip: 0, kick: 0, time: 0, idle: 0, steady: false };
const V = () => new THREE.Vector3();
/** The same numbers on every run */
const dice = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const anyLook = (rand: () => number): AvatarLookSpec => Object.fromEntries(Object.entries(LOOK_COUNTS).map(([k, n]) => [k, Math.floor(rand() * n)])) as unknown as AvatarLookSpec;
const near = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

// ================================================================ The look: saved, sent, and read back
export function avatarLookChecks(check: Check): void {
  console.log('\n== Avatar looks ==');
  const rand = dice(7);
  const looks = [...AVATAR_STYLES.map((s) => defaultLook(s)), ...PRESETS.map((p) => p.look), ...Array.from({ length: 3000 }, () => anyLook(rand))];
  // every option of every field at least once, its last one included
  for (const [k, n] of Object.entries(LOOK_COUNTS)) for (let i = 0; i < n; i++) looks.push({ ...defaultLook('boy'), [k]: i });
  let longest = 0;
  const wrong: string[] = [];
  for (const look of looks) {
    const code = encodeLook(look);
    longest = Math.max(longest, code.length);
    if (!sameLook(decodeLook(code), look) || !sameLook(unpackLook(packLook(look)), look) || JSON.stringify(decodeLook(code)) !== JSON.stringify(cleanLook(look))) wrong.push(code);
  }
  check('an avatar is saved as one short text and read back exactly: every option of every part, the presets and 3,000 mixed looks', wrong.length === 0 && longest <= 9 && LOOK_BITS <= 36, wrong.slice(0, 3).join(', ') || `${looks.length} looks, ${longest} characters at most, ${LOOK_BITS} bits`);

  // whatever is in the storage or in somebody's message, a whole look comes out, and nothing throws
  const junk: unknown[] = [null, undefined, '', 'a1', 'a1!!', 'a1zzzzzzzzzz', 'a1zzzzzzzzz', 'a2abc', 'b1abc', 42, NaN, Infinity, -1, 1e300, {}, [], { skin: 99 }, '<script>', 'a1' + 'z'.repeat(5000), true, () => 1, '{"skin":1}', 'a1-5', 'a1 5', ' a1abc'];
  const whole = (l: AvatarLookSpec) => Object.entries(LOOK_COUNTS).every(([k, n]) => Number.isInteger(l[k as keyof AvatarLookSpec]) && l[k as keyof AvatarLookSpec] >= 0 && l[k as keyof AvatarLookSpec] < n);
  const bad: string[] = [];
  const say = (what: string, f: () => boolean) => {
    try {
      if (!f()) bad.push(what);
    } catch (e) {
      bad.push(`${what} threw ${(e as Error).message}`);
    }
  };
  for (const j of junk)
    for (const style of AVATAR_STYLES) {
      const at = `${String(j).slice(0, 14)}`;
      say(`decode ${at}`, () => whole(decodeLook(j, style)) && (String(j).startsWith('a1zzzzzzzzz') || typeof j !== 'string' || /^a1[0-9a-z]+$/.test(j) || sameLook(decodeLook(j, style), defaultLook(style))));
      say(`clean ${at}`, () => whole(cleanLook(j, style)));
      say(`unpack ${at}`, () => (unpackLook(j) === null ? true : whole(unpackLook(j)!)));
      say(`yaw ${at}`, () => lookFromYaw(j as number) === null || whole(lookFromYaw(j as number)!));
    }
  for (let i = 0; i < 4000; i++) say('noise', () => whole(decodeLook(`a1${Math.floor(rand() * 2 ** 38).toString(36)}`)) && (unpackLook(Math.floor(rand() * 2 ** 40)) === null || true));
  const field = cleanLook({ skin: 3, hair: 2.5, beard: '1', glasses: -1, outfit: 4, id: 7 });
  check('a broken, foreign or tampered avatar never breaks anything: it reads as a whole look, the wrong parts back at the default',
    bad.length === 0 && field.skin === 3 && field.outfit === 4 && field.hair === defaultLook('boy').hair && field.beard === 0 && field.glasses === 0 && field.id === 1, bad.slice(0, 4).join('; ') || `${junk.length} kinds of junk in every silhouette, 4,000 made-up codes`);

  // ---- on the wire: whole turns on top of the heading, through the room as it is deployed (no change to the Worker)
  let off = 0;
  const lost: string[] = [];
  for (const look of looks.slice(0, 600)) {
    const yaw = (rand() * 2 - 1) * 9;
    const row = packPose(1.234, 0.5, -7.7, lookIntoYaw(yaw, look), false, false);
    const read = readPose(JSON.parse(JSON.stringify(row)));
    if (!read) {
      lost.push('refused');
      continue;
    }
    for (const sent of [read[3], Math.round(read[3] * 100) / 100, Math.round(read[3] * 10) / 10]) {
      const back = lookFromYaw(sent);
      if (!back || !sameLook(back, look)) lost.push(encodeLook(look));
      off = Math.max(off, near(sent, yaw)); // what an older page makes of the number: sin and cos of it
    }
  }
  const quiet = [0, 3.1, -3.1, 6.2, -9, 12.6, 25, 1000, 1e6].every((y) => lookFromYaw(y) === null) && Math.abs(plainYaw(lookIntoYaw(0.7, null)) - 0.7) < 1e-9;
  check('the look travels inside the heading: an older page turns the student the same way, a newer one reads every look back, exact and rounded rows alike; an ordinary heading is never taken for a look', lost.length === 0 && off < 0.06 && quiet, `${lost.length} lost, the heading at most ${(off * 57.3).toFixed(1)} degrees off (the far rows' own rounding)`);

  // the real room: three players, one of them on an older page
  {
    let t = Date.UTC(2026, 11, 23, 6);
    let timerAt = 0;
    const inbox = new Map<string, Array<Record<string, unknown>>>();
    const port: RoomPort = {
      send: (id, text) => void (inbox.get(id) ?? inbox.set(id, []).get(id)!).push(JSON.parse(text)),
      close: () => {},
      keep: () => {},
      lastPing: () => 0,
      later: (at) => void (timerAt = timerAt && timerAt <= at ? timerAt : at),
      save: () => {},
    };
    const room = new RoomCore(port, () => t, [], null, ROOM_LIMITS.pv);
    const run = (ms: number) => {
      const end = t + ms;
      while (timerAt && timerAt <= end) {
        t = timerAt;
        timerAt = 0;
        room.tick();
      }
      t = end;
    };
    const mine = PRESETS[0].look;
    const card = (name: string, style: AvatarStyle) => ({ name, dept: 'CSE', colour: '#2f7f83', style, skin: 0, wear: 0 });
    const join = (id: string, style: AvatarStyle, yaw: number, x: number) => {
      room.open(id);
      room.message(id, JSON.stringify({ t: 'hi', card: card(id, style) }));
      room.message(id, JSON.stringify({ t: 'p', p: packPose(x, 0, 2, yaw, false, false) }));
      run(400);
    };
    join('new', 'boy', lookIntoYaw(1.1, mine), 0);
    join('old', 'girl', -2, 3); // an older page: a plain heading
    join('late', 'neutral', lookIntoYaw(0.4, PRESETS[2].look), -80); // far from both, in the rough rows
    room.message('new', JSON.stringify({ t: 'p', p: packPose(0.5, 0, 2, lookIntoYaw(1.3, mine), false, false) }));
    run(1500);
    // what the last one's page makes of it all, as campusNet does: the roster, then the rows
    const seen = new LiveCrowd();
    const people = new Map<string, unknown>();
    const rows: Array<[string, PoseRow]> = [];
    for (const m of inbox.get('late') ?? []) {
      const who = [...((m.who as Array<[string, unknown, number[] | null]>) ?? []), ...(m.t === '+' ? [[m.id, m.card, m.p ?? null] as [string, unknown, number[] | null]] : [])];
      for (const [id, c, p] of who) {
        people.set(id, c);
        const r = readPose(p);
        if (r) rows.push([id, r]);
      }
      for (const w of [...((m.s as number[][]) ?? []), ...((m.f as number[][]) ?? [])]) {
        const r = readPose((w as unknown as [string, ...number[]]).slice(1));
        if (r) rows.push([String(w[0]), r]);
      }
    }
    seen.roster([...people].map(([id, c]) => ({ id, card: readCard(c) })));
    for (const [id, r] of rows) seen.place(id, r);
    const a = seen.people.get('new');
    const b = seen.people.get('old');
    const src = readFileSync('src/core/room/roomCore.ts', 'utf8') + readFileSync('workers/campus-room/src/index.ts', 'utf8');
    check('through the campus room as it is deployed (its code knows nothing of looks): a newcomer sees a look sent from across the campus, and an older page\'s student with none, both turned the right way',
      !!a && !!b && sameLook(a.look, mine) && b.look === null && near(a.yaw, 1.1) < 0.4 && Math.abs(a.to[3]) <= Math.PI && near(b.to[3], -2) < 0.11 && !/avatar\/spec|lookFromYaw|lookIntoYaw/.test(src),
      `${rows.length} rows; ${a ? encodeLook(a.look ?? defaultLook('boy')) : 'nobody'}, heading ${a?.to[3].toFixed(2)}`);
    // a page that sends the look only now and then keeps it on the others' screens in between
    if (a) seen.place('new', [1, 0, 2, 0.2, 0]);
    check('a place without the look (sent now and then on the move) leaves the known one on', !!a && sameLook(a.look, mine));
  }
  // older pages and bots: a look of their own from their id, the same every time, never the same person over and over
  const crowd = Array.from({ length: 60 }, (_, i) => crowdLook(`peer-${i * 7}`, AVATAR_STYLES[i % 3]));
  const kinds = new Set(crowd.map((l) => packLook(l))).size;
  const same = sameLook(crowdLook('peer-7', 'girl'), crowdLook('peer-7', 'girl'));
  const plain = crowd.every((l, i) => {
    const o = instancedLook(l, '#123456', false, true);
    return whole(l) && /^#[0-9a-f]{6}$/.test(o.hair + '') && /^#/.test(o.skin) && o.kurta === (l.outfit === 1) && o.backpack === (l.bag === 1) && (AVATAR_STYLES[i % 3] === 'boy' || l.beard === 0);
  });
  check('a player whose page sends no look gets one from their id: steady, and hardly two alike in sixty; far off, the shared body wears its colours', kinds > 54 && same && plain, `${kinds} different of 60`);
}

// ================================================================ The body and the joints
const rigFrames = (rig: HeroRig) => rig.bones.flatMap((b) => [...b.quaternion.toArray(), ...b.position.toArray()]);
/** The mesh's points as the shader places them now */
function skinned(rig: HeroRig): Float32Array {
  const g = rig.mesh.geometry;
  const pos = g.attributes.position as THREE.BufferAttribute;
  const si = g.attributes.skinIndex as THREE.BufferAttribute;
  const sw = g.attributes.skinWeight as THREE.BufferAttribute;
  rig.mesh.updateMatrixWorld(true);
  const m = rig.bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, rig.mesh.skeleton.boneInverses[i]).elements);
  const out = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    for (let k = 0; k < 4; k++) {
      const w = sw.getComponent(i, k);
      if (!w) continue;
      const e = m[si.getComponent(i, k)];
      out[i * 3] += w * (e[0] * x + e[4] * y + e[8] * z + e[12]);
      out[i * 3 + 1] += w * (e[1] * x + e[5] * y + e[9] * z + e[13]);
      out[i * 3 + 2] += w * (e[2] * x + e[6] * y + e[10] * z + e[14]);
    }
  }
  return out;
}

export function avatarRigChecks(check: Check): void {
  console.log('\n== Avatar rig ==');
  const rand = dice(21);
  const rig = createHeroRig();
  const far = createHeroRig(true);
  const faults: string[] = [];
  const span = { near: [Infinity, 0], far: [Infinity, 0] };
  const wearing: Array<Parameters<HeroRig['dress']>[0]> = [
    ...PRESETS.map((p) => ({ look: p.look, style: p.style, shirt: p.shirt ?? '#2d6a9f' })),
    ...HAIR_STYLES.map((_, hair) => ({ look: { ...defaultLook(hair < 6 ? 'boy' : 'girl'), hair, beard: hair % 6, glasses: hair % 4, outfit: hair % 5, shoes: hair % 3, bag: hair % 2 }, style: AVATAR_STYLES[hair % 3], shirt: SHIRT_COLOURS[hair] })),
    { look: defaultLook('boy'), style: 'boy', shirt: '#2d6a9f', wear: 31, id: true },
    { look: { ...defaultLook('girl'), hair: 7 }, style: 'girl', shirt: '#2d6a9f', wear: 26, hat: true, id: true },
    ...Array.from({ length: 6 }, () => ({ look: anyLook(rand), style: AVATAR_STYLES[Math.floor(rand() * 3)], shirt: '#888888' })),
  ];
  let most = 0;
  for (const [i, d] of wearing.entries())
    for (const r of [rig, far]) {
      r.dress(d);
      const g = r.mesh.geometry;
      const at = `look ${i}${r === far ? ' (far)' : ''}`;
      const tris = heroTriangles(r);
      const s = r === far ? span.far : span.near;
      s[0] = Math.min(s[0], tris);
      s[1] = Math.max(s[1], tris);
      if (g.groups.length || Array.isArray(r.mesh.material) || r.mesh.castShadow) faults.push(`${at}: more than one draw call`);
      const uv = g.attributes.uv.array;
      const pos = g.attributes.position.array;
      if (!Array.from(uv).every((v) => v >= 0 && v <= 1)) faults.push(`${at}: a UV outside the picture`);
      if (!Array.from(pos).every(Number.isFinite) || !Array.from(g.attributes.normal.array).every(Number.isFinite)) faults.push(`${at}: a point that is not a number`);
      const sw = g.attributes.skinWeight as THREE.BufferAttribute;
      const si = g.attributes.skinIndex as THREE.BufferAttribute;
      for (let k = 0; k < sw.count; k += 3) {
        const sum = sw.getX(k) + sw.getY(k) + sw.getZ(k) + sw.getW(k);
        if (Math.abs(sum - 1) > 0.01 || si.getX(k) >= rig.bones.length) {
          faults.push(`${at}: a point held by ${sum.toFixed(2)} of its bones`);
          break;
        }
      }
      g.computeBoundingBox();
      const b = g.boundingBox!;
      if (b.min.y < -0.01 || b.max.y > 1.72 || b.max.y < 1.44) faults.push(`${at}: stands from ${b.min.y.toFixed(2)} to ${b.max.y.toFixed(2)}`);
      most = Math.max(most, b.max.y);
    }
  check('the avatar is one skinned mesh with one material and one texture whatever it wears: one draw call, 25 joints, every point on its bones and in the picture',
    faults.length === 0 && rig.mesh.isSkinnedMesh && rig.bones.length === 25 && BONE_PARENT.length === 25 && Object.keys(HERO_BONE).length === 25,
    faults.slice(0, 3).join('; ') || `${wearing.length} looks; the player's own ${span.near.join(' to ')} triangles, another player's ${span.far.join(' to ')}`);
  check('another player\'s avatar is clearly lighter than the player\'s own', span.far[1] < span.near[0] * 0.7 && span.far[1] <= 4600 && span.near[1] <= 9500, `${span.far.join(' to ')} against ${span.near.join(' to ')} triangles`);

  // the painter: every look drawn with real numbers, inside the picture
  {
    let ops = 0;
    const odd: string[] = [];
    let at = '';
    const g = new Proxy({} as Record<string, unknown>, {
      get: (_t, k) => {
        if (k === 'canvas') return { width: 1024, height: 1024 };
        return (...a: unknown[]) => {
          ops++;
          const n = a.filter((x): x is number => typeof x === 'number');
          if (!n.every(Number.isFinite)) odd.push(`${at}: ${String(k)}(${a.join(', ')})`);
          if (/Gradient$/.test(String(k))) return { addColorStop: (s: number, c: string) => void ((!(s >= 0 && s <= 1) || /NaN|undefined/.test(c)) && odd.push(`${at}: stop ${s} ${c}`)) };
          if (k === 'measureText') return { width: 20 };
          return undefined;
        };
      },
      set: (_t, k, v) => {
        if (typeof v === 'string' && /NaN|undefined/.test(v)) odd.push(`${at}: ${String(k)} = ${v}`);
        return true;
      },
    }) as unknown as CanvasRenderingContext2D;
    for (const [i, d] of wearing.entries()) {
      at = `look ${i}`;
      paintAvatar(g, { look: d.look, style: d.style, shirt: d.shirt });
    }
    check('face, cloth and hair are painted for every look with real numbers and colours', odd.length === 0 && ops > wearing.length * 100, odd.slice(0, 3).join('; ') || `${Math.round(ops / wearing.length)} strokes a look`);
  }

  // ---- what is worn on the chest lies outside the cloth, and nothing is worn twice
  {
    const point = (p: ArrayLike<number>, i: number) => `${p[i * 3].toFixed(4)},${p[i * 3 + 1].toFixed(4)},${p[i * 3 + 2].toFixed(4)}`;
    const verts = (d: Parameters<HeroRig['dress']>[0]) => {
      rig.dress(d);
      return { at: rig.mesh.geometry.attributes.position.array.slice() as Float32Array, idx: (rig.mesh.geometry.index!.array as Uint16Array).slice() };
    };
    const ray = new THREE.Ray();
    const hit = V();
    const poor: string[] = [];
    let air = Infinity;
    const plain = (outfit: number, style: AvatarStyle) => ({ look: { ...defaultLook(style), outfit, bag: 0, id: 0, beard: 0, glasses: 0 }, style, shirt: '#2d6a9f' });
    for (const [outfit, style] of [[0, 'boy'], [1, 'girl'], [2, 'neutral'], [3, 'boy'], [4, 'neutral']] as const) {
      const bare = verts(plain(outfit, style));
      const has = new Set(Array.from({ length: bare.at.length / 3 }, (_, i) => point(bare.at, i)));
      const tris: THREE.Triangle[] = [];
      for (let t = 0; t < bare.idx.length; t += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromArray(bare.at, bare.idx[t + k] * 3));
        if (Math.max(a.z, b.z, c.z) > 0.02 && Math.min(a.y, b.y, c.y) > 0.7 && Math.max(a.y, b.y, c.y) < 1.24 && Math.max(Math.abs(a.x), Math.abs(b.x), Math.abs(c.x)) < 0.2) tris.push(new THREE.Triangle(a, b, c));
      }
      const extra = (d: Parameters<HeroRig['dress']>[0]) => {
        const v = verts(d).at;
        const out: THREE.Vector3[] = [];
        for (let i = 0; i < v.length / 3; i++) if (!has.has(point(v, i))) out.push(new THREE.Vector3().fromArray(v, i * 3));
        return out;
      };
      const base = plain(outfit, style);
      const id = extra({ ...base, id: true });
      const badge = extra({ ...base, wear: 8 });
      const cap = extra({ ...base, wear: 1 });
      const bag = extra({ ...base, look: { ...base.look, bag: 1 } });
      const specs = extra({ ...base, look: { ...base.look, glasses: 2 } });
      const name = OUTFITS[outfit];
      if (id.length < 40 || !id.some((p) => p.y < 0.96) || !id.some((p) => p.y > 1.18)) poor.push(`${name}: the lanyard has ${id.length} points`);
      if (badge.length < 6) poor.push(`${name}: no press badge`);
      if (cap.length < 20 || Math.max(...cap.map((p) => p.y)) < 1.4) poor.push(`${name}: no cap`);
      if (bag.length < 40 || Math.min(...bag.map((p) => p.z)) > -0.15) poor.push(`${name}: no bag on the back`);
      if (specs.length < 40 || !specs.every((p) => Math.abs(p.y - FACE.eyeY) < 0.05)) poor.push(`${name}: the glasses are not at the eyes`);
      for (const [what, list] of [['lanyard', id.filter((p) => p.z > 0.03 && p.y < 1.17)], ['badge', badge]] as const) {
        for (const p of list) {
          ray.set(new THREE.Vector3(p.x, p.y, 2), new THREE.Vector3(0, 0, -1));
          let front = -Infinity;
          for (const t of tris) if (ray.intersectTriangle(t.a, t.b, t.c, false, hit)) front = Math.max(front, hit.z);
          if (front > -Infinity) {
            air = Math.min(air, p.z - front);
            if (p.z < front - 0.002) poor.push(`${name}: the ${what} is ${((front - p.z) * 1200).toFixed(1)} mm inside the cloth at y ${p.y.toFixed(2)}`);
          }
        }
      }
    }
    check('the ID card on its lanyard, the press badge, the cap, the bag and the glasses sit where they belong on every outfit, outside the cloth, in the same mesh', poor.length === 0, poor.slice(0, 4).join('; ') || `${(air * 1200).toFixed(1)} mm of air at the closest`);
  }

  // ---- the joints: every bone keeps its length and its own way of bending, and the skin never tears, through every pose there is
  rig.dress({ look: { ...defaultLook('boy'), bag: 1 }, style: 'boy', shirt: '#2d6a9f', id: true });
  const J = heroJoints();
  const poses: Array<[string, Partial<HeroPose>]> = [];
  for (const [gait, speed] of [['walk', 3.6], ['run', 7], ['sprint', 10.2]] as const) for (let k = 0; k < 8; k++) poses.push([`${gait} ${k}`, { phase: (k / 8) * Math.PI * 2, amount: 0.85, speed }]);
  for (const kind of EMOTE_KINDS) for (const t of [0.05, 0.3, 0.8, 1.4]) if (t < EMOTE_SECONDS[kind]) poses.push([`${kind} ${t}`, { emote: emoteCode(kind), emoteW: 1, emoteT: t, wave: kind === 'wave' ? 1 : 0 }]);
  for (const arm of [1, 2, 3, 3.5, 4.5]) poses.push([`arm ${arm}`, { arm }]);
  for (const k of [0.2, 0.44, 0.56, 0.8]) poses.push([`kick ${k}`, { kick: k }]);
  poses.push(['seat', { sit: 1, seat: 1 }], ['crouch', { sit: 1, arm: 3.5, lean: 0.2 }], ['ride', { ride: 1, rideCrank: 1.1, rideSteer: 0.2 }], ['wave', { wave: 1, time: 1 }]);
  for (const selfiePose of [0, 1, 2]) poses.push([`selfie ${selfiePose}`, { selfie: 1, selfiePose, selfiePitch: 0.2 }]);
  const torn: string[] = [];
  const g = rig.mesh.geometry;
  const idx = g.index!.array;
  poseHero(rig, { ...REST });
  const still = skinned(rig);
  const len = (p: Float32Array, a: number, b: number) => Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]);
  const euler = new THREE.Euler();
  let widest = 0;
  let deepest = Infinity;
  const kind = g.attributes.partKind.array;
  for (const [name, p] of poses) {
    poseHero(rig, { ...REST, ...p });
    if (!rigFrames(rig).every(Number.isFinite)) torn.push(`${name}: not a number`);
    // elbows close forward only, knees backward only
    for (const [bone, sign, most] of [[HERO_BONE.foreN, -1, ELBOW_STRAIGHT], [HERO_BONE.foreP, -1, ELBOW_STRAIGHT], [HERO_BONE.shinN, 1, 0.06], [HERO_BONE.shinP, 1, 0.06]] as const) {
      euler.setFromQuaternion(rig.bones[bone].quaternion, 'ZYX');
      if (euler.x * sign < -most || Math.abs(euler.x) > 2.75) torn.push(`${name}: a joint bent ${euler.x.toFixed(2)}`);
    }
    // limbs stay on: a bone's joint is where its parent has it (the shoulders breathe a few millimetres)
    rig.bones.forEach((b, i) => {
      if (BONE_PARENT[i] < 0) return;
      const at = J.pos[i].clone().sub(J.pos[BONE_PARENT[i]]);
      if (b.position.distanceTo(at) > 0.004) torn.push(`${name}: ${b.name} came off by ${b.position.distanceTo(at).toFixed(3)}`);
    });
    const now = skinned(rig);
    for (let t = 0; t < idx.length; t += 3)
      for (const [a, b] of [[idx[t], idx[t + 1]], [idx[t + 1], idx[t + 2]]]) {
        if (kind[a] > 8.5) continue; // the folded phone
        const more = len(now, a, b) - len(still, a, b);
        if (more > widest) widest = more;
        if (more > 0.1) torn.push(`${name}: the skin stretched by ${(more * 1.2).toFixed(2)} m at (${still[a * 3].toFixed(2)}, ${still[a * 3 + 1].toFixed(2)})`);
      }
    if (!p.sit && !p.ride && !name.startsWith('kick')) for (let i = 1; i < now.length; i += 3) if (kind[(i - 1) / 3] < 8.5) deepest = Math.min(deepest, now[i]);
  }
  check('no limb comes off, no elbow or knee bends the wrong way and the skin never tears, in every stride, reaction, seat, ride, kick and selfie; no foot goes through the ground', torn.length === 0 && deepest > -0.035, torn.slice(0, 4).join('; ') || `${poses.length} poses, ${(widest * 1200).toFixed(0)} mm of stretch at most, the lowest point ${(deepest * 1200).toFixed(0)} mm`);

  // ---- poses that land where the campus expects them
  {
    const handAt = (p: Partial<HeroPose>) => {
      poseHero(rig, { ...REST, ...p });
      return heroHand(rig, V());
    };
    const rest = handAt({});
    const aim = handAt({ arm: 4.5 });
    const mouth = handAt({ arm: 2 });
    const f: string[] = [];
    const at = (v: THREE.Vector3) => v.toArray().map((n) => n.toFixed(2)).join(', ');
    const bone = (b: number) => {
      rig.mesh.updateMatrixWorld(true);
      return new THREE.Vector3().setFromMatrixPosition(rig.bones[b].matrixWorld);
    };
    if (!(rest.y > 0.55 && rest.y < 0.8 && Math.abs(rest.x) > 0.15)) f.push(`hanging hand at ${at(rest)}`);
    if (!(aim.z > 0.3 && Math.abs(aim.y - 1.17) < 0.15)) f.push(`aiming hand at ${at(aim)}`);
    if (!(mouth.y > 1.1 && mouth.y < 1.35 && mouth.z > 0)) f.push(`hand to the lips at ${at(mouth)}`);
    poseHero(rig, { ...REST, kick: 0.5 });
    if (!(bone(HERO_BONE.shinN).z > 0.2)) f.push(`the kicking knee only reaches z ${bone(HERO_BONE.shinN).z.toFixed(2)}`);
    // seated: thighs forward at the seat height every bench is placed for, shins down
    poseHero(rig, { ...REST, sit: 1, seat: 1 });
    const lap = bone(HERO_BONE.shinP);
    const hips = bone(HERO_BONE.hips).y;
    if (!(lap.z > 0.22 && Math.abs(lap.y - hips) < 0.12 && Math.abs(hips - 0.71) < 0.02)) f.push(`seated knee at ${at(lap)}, hips at ${hips.toFixed(2)}`);
    check('the avatar poses as before: the hand hangs at the hip, aims at shoulder height, comes to the lips; a kick swings the leg, a bench finds the hips', f.length === 0, f.join('; ') || `rest ${at(rest)}, aim ${at(aim)}, lips ${at(mouth)}`);
  }

  // ---- the point (the three Spider-Men): one straight finger at the end of a straight arm, the other three folded away
  {
    const tips: string[] = [];
    let reach = 0;
    for (const p of [PRESETS[0], PRESETS[1], PRESETS[2]]) {
      rig.dress({ look: p.look, style: p.style, shirt: '#8c2f39', id: true });
      poseHero(rig, { ...REST, emote: POINT, emoteW: 1, emoteT: 0.8 });
      const tip = heroMark(rig, 'tipN', V());
      const palm = heroGreetHand(rig, V());
      rig.mesh.updateMatrixWorld(true);
      const shoulder = new THREE.Vector3().setFromMatrixPosition(rig.bones[HERO_BONE.armN].matrixWorld);
      const elbow = new THREE.Vector3().setFromMatrixPosition(rig.bones[HERO_BONE.foreN].matrixWorld);
      const straight = elbow.clone().sub(shoulder).normalize().dot(tip.clone().sub(elbow).normalize());
      const curled = euler.setFromQuaternion(rig.bones[HERO_BONE.fingN].quaternion, 'ZYX').z;
      const open = euler.setFromQuaternion(rig.bones[HERO_BONE.indexN].quaternion, 'ZYX').z;
      reach = Math.max(reach, tip.z);
      if (!(tip.z > palm.z + 0.06 && tip.z > 0.62 && Math.abs(tip.y - shoulder.y) < 0.12 && straight > 0.9 && Math.abs(curled) > 1.2 && Math.abs(open) < 0.25)) tips.push(`${p.key}: tip ${tip.toArray().map((n) => n.toFixed(2)).join(', ')}, straight ${straight.toFixed(2)}, fingers ${curled.toFixed(2)} and ${open.toFixed(2)}`);
    }
    // three in their corners: every finger points at the next one's chest from less than a step away, and never into it
    const gap = STANDOFF.side - reach;
    check('the Spider-Man point on the new rig: the index finger straight out at shoulder height, the others folded, an arm\'s straight line, and a hand\'s breadth short of the next one\'s chest', tips.length === 0 && gap > 0.05 && gap < 0.6, tips.join('; ') || `the fingertip ${reach.toFixed(2)} ahead, ${(gap * 1.2).toFixed(2)} m short of the one accused`);
  }

  // ---- the selfie phone and the greeting hand
  {
    const pos = rig.mesh.geometry.attributes.position.array;
    const si = rig.mesh.geometry.attributes.skinIndex as THREE.BufferAttribute;
    const kinds = rig.mesh.geometry.attributes.partKind.array;
    const palm = J.pos[HERO_BONE.palmP];
    const down = heroForearm();
    const bad: string[] = [];
    const count = new Map<number, number>();
    let stickFar = 0;
    for (let i = 0; i < kinds.length; i++) {
      const k = Math.round(kinds[i]);
      if (k < PHONE_KINDS.phone) continue;
      count.set(k, (count.get(k) ?? 0) + 1);
      const v = new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
      if (si.getX(i) !== HERO_BONE.palmP) bad.push(`phone part ${k} off the palm bone`);
      if (k === PHONE_KINDS.stick) stickFar = Math.max(stickFar, v.clone().sub(palm).dot(down));
      else if (!(v.distanceTo(palm) < PHONE.hh + PHONE.along + 0.03)) bad.push(`phone part ${k} ${(v.distanceTo(palm) * 1200).toFixed(0)} mm from the palm`);
    }
    const pool = new HeroCrowd(1);
    const dress: HeroDress = { look: defaultLook('boy'), style: 'boy', shirt: '#ffffff' };
    pool.begin();
    const r1 = pool.draw('snapper', V(), 0, { ...REST }, { ...dress, phone: 1, stick: 1, shutter: 0.5 }, 3);
    const up = r1 ? [r1.uniforms.uPhone.value, r1.uniforms.uStick.value, r1.uniforms.uShutter.value].join() : '';
    pool.end();
    pool.begin();
    const r2 = pool.draw('snapper', V(), 0, { ...REST }, dress, 3);
    const folded = r2 ? r2.uniforms.uPhone.value + r2.uniforms.uStick.value + r2.uniforms.uShutter.value : -1;
    pool.end();
    pool.dispose();
    const stickOut = r1 ? r1.uniforms.uStickReach.value.length() : 0;
    check('the selfie phone is part of the avatar\'s mesh (no draw call of its own): a slim phone, its screen and flash at the left hand, a stick along the forearm, shown only while a selfie is on (and folded on the local lens)',
      bad.length === 0 && count.size === 4 && [...count.values()].every((n) => n >= 4) && Math.abs(stickFar - (PHONE.along + PHONE.stick + PHONE.deep / 2)) < 0.02 && up === '1,1,0.5' && folded === 0 && Math.abs(stickOut - PHONE.stick) < 1e-6 && PHONE_HIDE > 0.5 && PHONE_HIDE < 1 && PHONE.hh * 2 * 1.2 > 0.12 && PHONE.hh * 2 * 1.2 < 0.18,
      bad.slice(0, 3).join('; ') || `stick ${(stickFar * 1200).toFixed(0)} mm out, phone ${(PHONE.hh * 2 * 1200).toFixed(0)} mm tall`);
    const palmAt = (what: 'shake' | 'bump', t: number) => {
      const h = GREET_HAND[what];
      const m = greetHandMotion(what, true, t);
      poseHero(rig, { ...REST, greet: 1, greetHand: new THREE.Vector3(h.x, h.y + m.dy, h.z + m.dz) });
      return heroGreetHand(rig, V());
    };
    poseHero(rig, { ...REST });
    const hanging = heroGreetHand(rig, V());
    // the partner faces back from the gap: their palm (x, y, z) is (-x, y, gap - z) here
    const apart = (v: THREE.Vector3) => Math.hypot(2 * v.x, GREET.gap - 2 * v.z);
    const shake = palmAt('shake', GREET.lead + 0.6);
    const bump = palmAt('bump', GREET.lead);
    const away = palmAt('bump', 1.6);
    check('a handshake meets halfway: the right palms at the gap within 3 cm, at a handshake height; a fist bump\'s fists touch at the tap and spring back after',
      apart(shake) < 0.025 && shake.y > 0.78 && shake.y < 0.95 && Math.abs(apart(bump) - 2 * 0.045) < 0.025 && apart(away) > apart(bump) + 0.12 && hanging.distanceTo(shake) > 0.25,
      `shake ${(apart(shake) * 1200).toFixed(0)} mm apart at y ${shake.y.toFixed(2)}, bump ${(apart(bump) * 1200).toFixed(0)} mm, after ${(apart(away) * 1200).toFixed(0)} mm`);
  }

  // ---- seven other players, each in a look of their own
  {
    const pool = new HeroCrowd(HERO_REMOTES);
    const people = Array.from({ length: HERO_REMOTES + 1 }, (_, i) => {
      const r = randomLook(rand);
      return { key: `peer-${i}`, dress: { look: r.look, style: r.style, shirt: r.shirt ?? '#2d6a9f', wear: i === 1 ? 7 : 0, hat: i === 0 } as HeroDress };
    });
    const shown: number[] = [];
    let waited = 0;
    const move = (i: number) => ({ speed: i % 2 ? 7 : 3.6, yaw: i, moving: true });
    for (let frame = 0; frame < HERO_REMOTES + 2; frame++) {
      pool.begin();
      const drawn = people.map((p, i) => pool.draw(p.key, new THREE.Vector3(i, 0, 0), i, { ...REST }, p.dress, 5 + i, true, move(i)));
      pool.end();
      waited += drawn[HERO_REMOTES] === null ? 1 : 0;
      shown.push(pool.visibleCount);
    }
    const meshes: THREE.SkinnedMesh[] = [];
    pool.group.traverse((o) => void ((o as THREE.SkinnedMesh).isSkinnedMesh && o.visible && meshes.push(o as THREE.SkinnedMesh)));
    const programs = new Set(meshes.map((m) => (m.material as THREE.Material).customProgramCacheKey()));
    const calls = meshes.reduce((n, m) => n + Math.max(1, m.geometry.groups.length), 0);
    const looks = new Set(people.map((p) => packLook(p.dress.look))).size;
    const phases = new Set(meshes.map((m) => m.skeleton.bones[HERO_BONE.thighN].quaternion.x.toFixed(4))).size;
    pool.begin();
    pool.draw(people[0].key, V(), 0, { ...REST }, people[0].dress, 3);
    pool.end();
    const left = pool.visibleCount;
    pool.dispose();
    check(`${HERO_REMOTES} other players in ${HERO_REMOTES} looks of their own cost ${HERO_REMOTES} draw calls and one shader program; one is dressed a frame, the eighth waits, whoever leaves frees their place`,
      looks === HERO_REMOTES + 1 && calls === HERO_REMOTES && programs.size === 1 && shown[0] === 1 && shown[HERO_REMOTES - 1] === HERO_REMOTES && waited === HERO_REMOTES + 2 && left === 1 && phases > 4 && meshes.every((m) => !m.castShadow),
      `${calls} calls, shown ${shown.join(' ')}`);
  }
  rig.dispose();
  far.dispose();
  const code = readdirSync('src/core/avatar').reduce((n, f) => n + statSync(`src/core/avatar/${f}`).size, 0);
  const users = ['src/core/avatar', 'src/core/characters', 'src/ui/studio'].flatMap((d) => readdirSync(d).filter((f) => f !== 'heroShape.ts').map((f) => readFileSync(`${d}/${f}`, 'utf8')));
  // (the first hero's outline and picture stay in the repo, unused: nothing may import them)
  check('the avatars are drawn from code alone: no picture to download, the whole engine under 200 KB before it is packed', code < 200_000 && !users.some((t) => /TextureLoader|hero-atlas|from '.*heroShape'|fetch\(/.test(t)), `${(code / 1024).toFixed(0)} KB`);
}

// ================================================================ The locomotion: strides, momentum, a living face
export function avatarMotionChecks(check: Check): void {
  console.log('\n== Avatar locomotion ==');
  const rig = createHeroRig();
  rig.dress({ look: defaultLook('boy'), style: 'boy', shirt: '#2d6a9f' });
  const dt = 1 / 60;
  const mark = V();
  const heel = V();
  /** How two swings go together: 1 in step, -1 opposite */
  const together = (a: number[], b: number[]) => {
    const mean = (l: number[]) => l.reduce((s, v) => s + v, 0) / l.length;
    const [ma, mb] = [mean(a), mean(b)];
    const sum = (f: (i: number) => number) => a.reduce((s, _, i) => s + f(i), 0);
    return sum((i) => (a[i] - ma) * (b[i] - mb)) / (Math.sqrt(sum((i) => (a[i] - ma) ** 2) * sum((i) => (b[i] - mb) ** 2)) || 1);
  };
  const marks = ['ballN', 'ballP'] as const;
  const rows: string[] = [];
  const faults: string[] = [];
  const steps: number[] = [];
  let worst = 0;
  const swing: Array<{ knee: number; lift: number; elbow: number; bob: number }> = [];
  for (const speed of [1.2, 2.4, 3.6, 5, 7, 10.2]) {
    const walk = new Locomotion(0.3);
    let z = 0;
    const planted: Record<string, { at: number; from: number } | null> = { ballN: null, ballP: null };
    const seen = { knee: 0, lift: 0, elbow: 0, hipsLo: Infinity, hipsHi: -Infinity, both: 0, none: 0, n: 0 };
    const track = { arm: [] as number[], leg: [] as number[], hips: [] as number[], chest: [] as number[] };
    let slip = 0;
    let lands = 0;
    for (let i = 0; i < 60 * 5; i++) {
      z += speed * dt;
      const m = walk.step(dt, { speed, yaw: 0, moving: true });
      if (i < 90) continue; // up to speed
      poseHero(rig, { ...REST, motion: m, phase: m.phase, amount: 0.85 * m.amount, speed: m.speed });
      let down = 0;
      for (const k of marks) {
        heroMark(rig, k, mark);
        const world = z + mark.z;
        if (mark.y < 0.006) {
          down++;
          const p = planted[k];
          if (!p) {
            planted[k] = { at: world, from: world };
            lands++;
          } else slip = Math.max(slip, Math.abs(world - p.from));
        } else {
          planted[k] = null;
          // a walk lands on the heel and only then on the ball
          if (heroMark(rig, k === 'ballN' ? 'heelN' : 'heelP', heel).y < 0.012) down++;
        }
        seen.lift = Math.max(seen.lift, mark.y);
      }
      if (down === 2) seen.both++;
      if (down === 0) seen.none++;
      const q = (b: number) => new THREE.Euler().setFromQuaternion(rig.bones[b].quaternion, 'ZYX');
      seen.knee = Math.max(seen.knee, q(HERO_BONE.shinN).x);
      seen.elbow = Math.max(seen.elbow, -q(HERO_BONE.foreN).x);
      // where the elbow and the knee are, ahead of the body; and where the hips and the shoulders face
      rig.mesh.updateMatrixWorld(true);
      track.arm.push(heel.setFromMatrixPosition(rig.bones[HERO_BONE.foreN].matrixWorld).z);
      track.leg.push(heel.setFromMatrixPosition(rig.bones[HERO_BONE.shinN].matrixWorld).z);
      const facing = (b: number) => heel.set(0, 0, 1).transformDirection(rig.bones[b].matrixWorld).x;
      track.hips.push(facing(HERO_BONE.hips));
      track.chest.push(facing(HERO_BONE.chest));
      seen.hipsLo = Math.min(seen.hipsLo, rig.bones[0].position.y);
      seen.hipsHi = Math.max(seen.hipsHi, rig.bones[0].position.y);
      seen.n++;
    }
    const cadence = (2 * speed) / strideLength(speed);
    steps.push(cadence);
    worst = Math.max(worst, slip);
    const counted = lands / (seen.n * dt);
    const bob = seen.hipsHi - seen.hipsLo;
    const [arms, turns] = [together(track.arm, track.leg), together(track.hips, track.chest)];
    swing.push({ knee: seen.knee, lift: seen.lift, elbow: seen.elbow, bob });
    rows.push(`${speed}: ${cadence.toFixed(1)} steps/s, slip ${(slip * 1200).toFixed(0)} mm, knee ${(seen.knee * 57.3).toFixed(0)}°, foot up ${(seen.lift * 1200).toFixed(0)} mm`);
    if (Math.abs(counted - cadence) > 0.45) faults.push(`${speed}: ${counted.toFixed(1)} footfalls a second, not ${cadence.toFixed(1)}`);
    if (seen.knee < (speed < 3 ? 0.55 : 0.8)) faults.push(`${speed}: the knee only bends ${(seen.knee * 57.3).toFixed(0)}°`);
    if (seen.lift < (speed < 2 ? 0.035 : 0.07)) faults.push(`${speed}: the foot only lifts ${(seen.lift * 1200).toFixed(0)} mm`);
    if (bob < 0.008 || bob > 0.12) faults.push(`${speed}: the hips bob ${(bob * 1200).toFixed(0)} mm`);
    if (arms > -0.7) faults.push(`${speed}: the arm goes with its own leg (${arms.toFixed(2)})`);
    if (turns > -0.7) faults.push(`${speed}: hips and shoulders turn together (${turns.toFixed(2)})`);
    if (speed <= 1.2 && seen.none > 0) faults.push(`${speed}: both feet off the ground in a walk`);
    if (speed >= 7 && seen.none === 0) faults.push(`${speed}: a run without a flight`);
  }
  check('no foot skating: at every pace from a stroll to a sprint a planted foot stays within 2 cm of where it was put, on the real joints', worst < 0.0167 && faults.length === 0, faults.slice(0, 4).join('; ') || rows.join(' | '));
  const rising = steps.every((s, i) => i === 0 || s > steps[i - 1]) && steps[0] > 1.8 && steps[5] < 5.4;
  const strides = [0.5, 1, 2, 3.6, 5, 7, 10.2].every((s, i, a) => i === 0 || strideLength(s) > strideLength(a[i - 1]));
  check('the stride is locked to the ground speed: one stride\'s phase for one stride\'s distance, longer and quicker with the pace, at a person\'s cadence; the knees and elbows bend further as it rises',
    rising && strides && [1, 3.6, 7, 10.2].every((s) => Math.abs(phaseStep(s, strideLength(s) / s) - Math.PI * 2) < 1e-9) && swing[5].knee > swing[2].knee && swing[4].elbow > 1.3 && swing[0].elbow < 0.6 && dutyOf(1) > 0.5 && dutyOf(7) < 0.35 && FOOT.ankle > 0 && HERO_HIP_Y > 0.5,
    `${steps.map((s) => s.toFixed(1)).join(', ')} steps a second; elbow ${swing.map((s) => (s.elbow * 57.3).toFixed(0)).join(', ')}°`);

  // ---- momentum
  const run = (l: Locomotion, seconds: number, input: (t: number) => Parameters<Locomotion['step']>[1], look: (l: Locomotion, t: number) => void = () => {}) => {
    for (let t = 0; t < seconds; t += dt) {
      l.step(dt, input(t));
      look(l, t);
    }
  };
  {
    const l = new Locomotion(0.2);
    run(l, 1, () => ({ speed: 0, yaw: 0, moving: false }));
    let into = 0;
    run(l, 0.6, (t) => ({ speed: Math.min(7, t * 20), yaw: 0, moving: true }), () => void (into = Math.max(into, l.out.push)));
    run(l, 1, () => ({ speed: 7, yaw: 0, moving: true }));
    const even = Math.abs(l.out.push);
    let against = 0;
    let give = 0;
    run(l, 0.7, (t) => ({ speed: Math.max(0, 7 - t * 40), yaw: 0, moving: t < 0.1 }), () => {
      against = Math.min(against, l.out.push);
      give = Math.max(give, l.out.dip);
    });
    run(l, 1.5, () => ({ speed: 0, yaw: 0, moving: false }));
    const settled = Math.abs(l.out.push) < 0.01 && Math.abs(l.out.dip) < 0.02 && l.out.amount < 0.01;
    // a bend at a run, then straight on
    let bank = 0;
    run(l, 1, (t) => ({ speed: 7, yaw: t * 2.4, moving: true }), () => void (bank = Math.abs(l.out.bank) > Math.abs(bank) ? l.out.bank : bank));
    // round on the spot: the head first, chest and hips after it, the feet stepping
    const p = new Locomotion(0.2);
    run(p, 0.5, () => ({ speed: 0, yaw: 0, moving: false }));
    let lag = 0;
    let hips = 0;
    let pivot = 0;
    let jump = 0;
    let last = 0;
    run(p, 0.6, (t) => ({ speed: 0, yaw: Math.min(Math.PI, t * 14), moving: false }), () => {
      lag = Math.min(lag, p.out.lagChest);
      hips = Math.min(hips, p.out.lagHips);
      pivot = Math.max(pivot, p.out.pivot);
      const shown = Math.min(Math.PI, 0) + p.out.lagHips;
      jump = Math.max(jump, Math.abs(shown - last));
      last = shown;
    });
    run(p, 1.2, () => ({ speed: 0, yaw: Math.PI, moving: false }));
    const home = Math.abs(p.out.lagChest) < 0.02 && Math.abs(p.out.lagHips) < 0.03 && p.out.pivot < 0.05;
    // a jump: knees up in the air, given on landing, more from higher up
    const land = (air: number) => {
      const j = new Locomotion(0.2);
      run(j, air, () => ({ speed: 3, yaw: 0, moving: true, grounded: false }));
      const up = j.out.air;
      let dip = 0;
      run(j, 0.6, () => ({ speed: 3, yaw: 0, moving: true, grounded: true }), () => void (dip = Math.max(dip, j.out.dip)));
      return { up, dip };
    };
    const [low, high] = [land(0.3), land(0.9)];
    check('momentum: the body leans into a start and back against a stop, the knees give on a sudden one and on a landing; it banks into a bend; a turn on the spot goes head first, the chest and the hips after it, and settles',
      into > 0.05 && even < 0.02 && against < -0.05 && give > 0.05 && settled && Math.abs(bank) > 0.06 && Math.sign(bank) === 1 && lag < -0.25 && hips < lag && pivot > 0.6 && home && low.up > 0.6 && low.dip > 0.1 && high.dip > low.dip,
      `start ${into.toFixed(2)}, stop ${against.toFixed(2)} with a ${give.toFixed(2)} give, bend ${bank.toFixed(2)}, turn: chest ${lag.toFixed(2)}, hips ${hips.toFixed(2)}; landings ${low.dip.toFixed(2)} and ${high.dip.toFixed(2)}`);
  }
  // ---- alive: breath, blinks, a look round, the face
  {
    const l = new Locomotion(1.4);
    let shut = 0;
    let blinks = 0;
    let closed = false;
    run(l, 20, () => ({ speed: 0, yaw: 0, moving: false }), () => {
      const s = l.out.eyes === EYES.shut;
      if (s) shut += dt;
      if (s && !closed) blinks++;
      closed = s;
    });
    const seeds = new Set([0, 1, 2, 3].map((s) => {
      const a = new Locomotion(s);
      let first = 0;
      run(a, 8, () => ({ speed: 0, yaw: 0, moving: false }), (_, t) => void (!first && a.out.eyes === EYES.shut && (first = t)));
      return first.toFixed(1);
    })).size;
    const look = (yaw: number) => {
      const a = new Locomotion(0.1);
      run(a, 1.2, () => ({ speed: 0, yaw: 0, moving: false, look: { yaw, pitch: 0.1 } }));
      return a.out.headYaw;
    };
    const face = (mood: 'normal' | 'focus' | 'startled' | 'grin', speed: number, after: number) => {
      const a = new Locomotion(0.1);
      run(a, 1, () => ({ speed, yaw: 0, moving: speed > 0 }));
      run(a, after, () => ({ speed, yaw: 0, moving: speed > 0, mood }));
      return [a.out.eyes, a.out.mouth];
    };
    const startled = face('startled', 3, 0.3);
    const calmer = face('startled', 3, 2.2);
    const grin = face('grin', 0, 0.2);
    const sprint = face('normal', 10.2, 0.4);
    const u = rig.uniforms;
    heroFace(u, l.out, true);
    const laughs = u.uEyes.value === EYES.happy && u.uMouth.value === MOUTH.grin;
    const chest = (time: number) => {
      poseHero(rig, { ...REST, time });
      return rig.bones[HERO_BONE.armN].position.y;
    };
    const breath = Math.max(...[0, 0.8, 1.6, 2.4].map(chest)) - Math.min(...[0, 0.8, 1.6, 2.4].map(chest));
    check('alive: the chest breathes, the eyes blink every few seconds (nobody in step with anybody), the head turns to whoever is near but never right round; startled when PT Sir spots them, then running for it; set in a sprint; grinning through a reaction',
      blinks >= 4 && blinks <= 10 && shut < 1.5 && seeds >= 3 && look(0.8) > 0.6 && look(-0.8) < -0.6 && look(3) <= 1.2 && startled[0] === EYES.wide && startled[1] === MOUTH.startled && calmer[1] === MOUTH.effort && grin[0] === EYES.happy && grin[1] === MOUTH.grin && sprint[1] === MOUTH.effort && laughs && breath > 0.001 && breath < 0.01,
      `${blinks} blinks in 20 s, the head ${(look(0.8) * 57.3).toFixed(0)}° round to a friend at 46°, ${(breath * 1200).toFixed(1)} mm of breath`);
    // nothing a broken frame sends makes it a number no more
    const odd = new Locomotion(0.1);
    for (const v of [NaN, Infinity, -5, 1e9]) for (const d of [0, 1 / 60, 5, NaN]) odd.step(d, { speed: v, yaw: v, moving: true, grounded: v > 0 });
    run(odd, 1, () => ({ speed: 3, yaw: 0, moving: true }));
    check('the locomotion shrugs off a broken frame: every number stays a number', Object.values(odd.out).every(Number.isFinite), JSON.stringify(odd.out).slice(0, 120));
  }
  // wired up: the player and everyone else move by it
  {
    const kit = readFileSync('src/core/characters/AvatarKit.tsx', 'utf8');
    const npcs = readFileSync('src/core/npcs/CampusNPCs.tsx', 'utf8');
    const league = readFileSync('src/core/league/matchVisuals.ts', 'utf8');
    check('the player\'s stride turns by the ground really covered, PT Sir in sight startles them, and the others on campus and in Ground League move by the same engine',
      /walk\.step\(dt, \{ speed: afoot \? pace : 0/.test(kit) && /const pace = Math\.min\(16, Math\.hypot\(side, ahead\)\);/.test(kit) && /ptSight\.state === 'spotted' \? 'startled'/.test(kit) && /grounded: liveBody\.grounded/.test(kit) &&
      /_move\.speed = afoot \? p\.speed : 0;/.test(npcs) && /heroPose, dress, away, true, _move, delta\)/.test(npcs) && /botPose, botDress\[i\], away, true, botMove, dt\)/.test(league));
  }
  rig.dispose();
}

// ================================================================ The studio
export function avatarStudioChecks(check: Check): void {
  console.log('\n== Avatar studio ==');
  // the framing: the whole avatar, or the whole head, inside the stage's own part of the screen on every kind of screen
  const cam = new THREE.PerspectiveCamera();
  const out: string[] = [];
  const screens = { 'phone on its side': { W: 844, H: 390, box: { x: 48, y: 8, w: 398, h: 361 } }, 'phone upright': { W: 390, H: 844, box: { x: 0, y: 42, w: 390, h: 331 } }, laptop: { W: 1280, H: 800, box: { x: 0, y: 8, w: 760, h: 784 } }, 'small phone': { W: 640, H: 340, box: { x: 0, y: 8, w: 310, h: 324 } } };
  const fills: string[] = [];
  for (const [name, s] of Object.entries(screens))
    for (const id of ['body', 'face'] as const) {
      const f = FRAMINGS[id];
      const lens = studioLens(f, s.box, s.W, s.H);
      cam.fov = lens.fov;
      cam.aspect = s.W / s.H;
      cam.setViewOffset(s.W, s.H, lens.dx, lens.dy, s.W, s.H);
      cam.position.set(0, f.y + Math.sin(0.05) * f.d, Math.cos(0.05) * f.d);
      cam.lookAt(0, f.y, 0);
      cam.updateMatrixWorld(true);
      cam.updateProjectionMatrix();
      const px = (x: number, y: number) => {
        const v = new THREE.Vector3(x, y, 0).project(cam);
        return [((v.x + 1) / 2) * s.W, ((1 - v.y) / 2) * s.H];
      };
      const pts = id === 'body' ? [px(-0.3, 0), px(0.3, 0), px(-0.3, 1.56), px(0.3, 1.56)] : [px(-0.15, 1.17), px(0.15, 1.17), px(-0.15, 1.55), px(0.15, 1.55)];
      const inside = pts.every(([x, y]) => x > s.box.x && x < s.box.x + s.box.w && y > s.box.y - 2 && y < s.box.y + s.box.h + 2);
      const tall = Math.abs(pts[0][1] - pts[2][1]) / s.box.h;
      fills.push(`${name} ${id} ${(tall * 100).toFixed(0)}%`);
      if (!inside || tall < (id === 'body' ? 0.7 : 0.55)) out.push(`${name}, ${id}: ${pts.map((p) => p.map((n) => n.toFixed(0)).join(',')).join(' ')} (${(tall * 100).toFixed(0)}% of the stage)`);
      const mid = px(0, f.y);
      if (Math.abs(mid[0] - (s.box.x + s.box.w / 2)) > 1.5) out.push(`${name}, ${id}: not in the middle`);
    }
  const shots = (['face', 'hair', 'beard', 'glasses'] as const).every((t) => TAB_SHOT[t] === 'face') && (['base', 'outfit', 'gear', 'quick'] as const).every((t) => TAB_SHOT[t] === 'body');
  check('the studio\'s camera: a close-up for face, hair, beard and glasses, the whole body for the rest, in the free part of the screen on a phone either way up and on a laptop', out.length === 0 && shots, out.join('; ') || fills.join(', '));

  // the turntable
  {
    const t = new Turntable();
    const from = t.turn;
    for (let i = 0; i < 56; i++) t.drag(10, 0, 1 / 60);
    const turned = t.turn - from;
    t.release();
    const free = t.turn;
    for (let i = 0; i < 20; i++) t.step(1 / 60);
    const ran = t.turn - free;
    for (let i = 0; i < 400; i++) t.step(1 / 60);
    const rest = t.turn;
    t.step(1 / 60);
    const stopped = Math.abs(t.turn - rest) < 1e-3;
    t.face(0.34);
    for (let i = 0; i < 120; i++) t.step(1 / 60);
    check('drag to turn: all the way round in one long drag, running on a little when let go, then still; a tap turns them back to the lens the short way',
      turned > Math.PI * 2 && ran > 0.3 && stopped && near(t.turn, 0.34) < 0.01 && Math.abs(t.turn - rest) < Math.PI + 0.01 && POSES[0].id === 'wave' && POSES.every((p) => poseIn(p.id, -1) === 0 && poseIn(p.id, p.seconds / 2) === 1 && poseIn(p.id, p.seconds + 0.01) === 0),
      `${(turned * 57.3).toFixed(0)}° in 560 px, ${ran.toFixed(2)} rad on`);
  }
  // the draft: presets, random picks, silhouettes, undo's compare; the ID is never touched by any of them
  {
    const rand = dice(99);
    const start: StudioDraft = { style: 'boy', shirt: null, look: { ...defaultLook('boy'), id: 1 } };
    const faults: string[] = [];
    const many = new Set<number>();
    const seen = { style: new Set<string>(), hair: new Set<number>(), outfit: new Set<number>() };
    for (let i = 0; i < 300; i++) {
      const d = shuffled({ ...start, look: { ...start.look, id: i % 2 } }, rand);
      many.add(packLook(d.look));
      seen.style.add(d.style);
      seen.hair.add(d.look.hair);
      seen.outfit.add(d.look.outfit);
      if (d.look.id !== i % 2) faults.push('a random pick moved the ID');
      if (d.style === 'girl' && d.look.beard) faults.push('a beard on a girl by chance');
      if (Object.entries(LOOK_COUNTS).some(([k, n]) => !(d.look[k as keyof AvatarLookSpec] < n))) faults.push('an option that is not there');
      if (d.shirt !== null && !/^#[0-9a-f]{6}$/.test(d.shirt)) faults.push(`shirt ${d.shirt}`);
    }
    if (many.size < 295 || seen.style.size !== 3 || seen.hair.size !== HAIR_STYLES.length || seen.outfit.size !== OUTFITS.length) faults.push(`only ${many.size} looks`);
    const fresh = withStyle(start, 'girl');
    if (!sameLook(fresh.look, { ...defaultLook('girl'), id: 1 })) faults.push('a new silhouette keeps the old one\'s default');
    const made = withStyle(withField(withField(start, 'hair', 1), 'beard', 3), 'neutral');
    if (made.look.hair !== 1 || made.look.beard !== 3) faults.push('a new silhouette loses what was picked');
    for (const p of PRESETS) {
      const d = fromPreset(start, p.key);
      if (d.style !== p.style || d.look.id !== 1 || sameDraft(d, start)) faults.push(p.key);
    }
    check(`${PRESETS.length} presets, Randomize and a change of silhouette each give a whole person, never the same one twice, and leave the ID to the conduct`, faults.length === 0 && PRESETS.length >= 3 && PRESETS.length <= 4, [...new Set(faults)].join('; ') || `${many.size} of 300 picks different`);
  }
  // the parts asked for, all of them
  const counts = { hair: HAIR_STYLES.length, beards: BEARDS.length, eyewear: EYEWEAR.length, outfits: OUTFITS.length, shoes: SHOES.length, skin: SKIN_TONES.length, eyes: EYE_SHAPES.length };
  check('the studio has every part: 8 and more hairstyles in 8 colours, six beards from clean to full with the TN thick mustache, four kinds of eyewear, five MVIT outfits, three pairs of shoes, a palette of its own for the top, a bag and the ID',
    counts.hair >= 8 && ['fade', 'curls', 'sidepart', 'slick', 'ponytail', 'braid', 'wavy', 'bun'].every((h) => (HAIR_STYLES as readonly string[]).includes(h)) && HAIR_COLOURS.length === 8 && BEARDS.join() === 'clean,stubble,pencil,thick,goatee,full' && EYEWEAR.join() === 'none,round,rect,shades' &&
    OUTFITS.join() === 'formal,kurti,labcoat,hoodie,tee' && SHOES.length === 3 && SKIN_TONES.length >= 6 && SHIRT_COLOURS.length >= 10 && BOTTOM_COLOURS.length >= 6 && EYE_COLOURS.length >= 3 && BROW_SHAPES.length >= 3 && NOSE_SHAPES.length >= 3 && MOUTHS.length >= 3,
    JSON.stringify(counts));
  // the stage is a world of its own: the campus is not drawn while it is open
  {
    const stage = new StudioStage();
    studioStage.box = { x: 48, y: 8, w: 398, h: 361 };
    stage.dress({ style: 'boy', shirt: null, look: PRESETS[0].look }, '#2d6a9f', 0);
    const bad: string[] = [];
    const tip = V();
    let run = 0;
    for (const p of POSES) {
      studioTab.set('face');
      studioStage.pose = { id: p.id, at: 10 };
      for (let t = 0; t < p.seconds; t += 1 / 30) {
        stage.step(1 / 30, 10 + t, 844, 390);
        if (!rigFrames(stage.hero).every(Number.isFinite) || !Number.isFinite(stage.camera.fov)) bad.push(p.id);
        if (p.id === 'run') run = Math.max(run, heroMark(stage.hero, 'ballN', tip).y);
      }
    }
    let calls = 0;
    stage.scene.traverse((o) => void ((o as THREE.Mesh).isMesh && o.visible && calls++));
    stage.dispose();
    studioTab.set('quick');
    studioStage.pose = { id: 'wave', at: -1e9 };
    const src = readFileSync('src/core/avatar/StudioScene.tsx', 'utf8');
    check('the studio\'s stage draws 3 calls in place of the campus (the backdrop, the turntable, the avatar), and a tap plays every pose through, the run with its knees up',
      calls === 3 && bad.length === 0 && run > 0.1 && /\}, 1\);\n  return null;/.test(src.replace(/\r/g, '')) && !/RenderTarget|https?:/.test(src), `${calls} calls; ${bad.join(', ') || `the foot ${(run * 1200).toFixed(0)} mm up in the run`}`);
  }
  // both voices say everything, in words of their own
  {
    const lines = (v: unknown, at = ''): Array<[string, string]> => (typeof v === 'string' ? [[at, v]] : typeof v === 'function' ? [[at, String((v as (a: unknown, b: unknown) => unknown)('X', 2))]] : v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => lines(x, `${at}.${k}`)) : []);
    const [g, l] = [lines(COPY.general.studio), lines(COPY.local.studio)];
    const empty = [...g, ...l].filter(([, t]) => !t.trim()).length;
    const own = g.filter(([k, t]) => l.find(([m]) => m === k)?.[1] !== t).length;
    const long = [...g, ...l].filter(([k, t]) => (k.startsWith('.tabs') && t.length > 8) || (k.startsWith('.options') && t.length > 20));
    const ui = readFileSync('src/ui/studio/AvatarStudio.tsx', 'utf8');
    const typed = [...ui.matchAll(/>\s*([A-Z][a-z]+(?: [a-z]+)+)\s*</g)].map((m) => m[1]);
    check('every word of the studio is in the dictionary, in both voices, short enough for its button', g.length === l.length && g.length > 70 && empty === 0 && own > g.length * 0.55 && long.length === 0 && typed.length === 0, long.map(([k]) => k).concat(typed).join(', ') || `${g.length} lines, ${own} of them different in Local`);
  }
  // the screen: tabs, saving, the strip, no blur, nothing from outside
  {
    const ui = readFileSync('src/ui/studio/AvatarStudio.tsx', 'utf8');
    const app = readFileSync('src/App.tsx', 'utf8').replace(/\r/g, '');
    const title = readFileSync('src/ui/title/TitleScreen.tsx', 'utf8');
    const card = readFileSync('src/ui/SpawnModal.tsx', 'utf8');
    const css = readFileSync('src/index.css', 'utf8').replace(/\r/g, '');
    const own = css.slice(css.indexOf('---- The avatar studio'));
    const rule = (sel: string) => new RegExp(`\\n${sel.replace(/\./g, '\\.')} \\{([^}]*)\\}`).exec(own)?.[1] ?? '';
    check('the studio opens from the title\'s Customize and the profile card, waits for nothing on the way in (loaded on demand), pauses the campus, and keeps the look, the profile and the ID on the way out, by Done, back or Escape',
      STUDIO_TABS.length === 8 && /item === 'customize'\) \{\s*setPanel\(null\);\s*onStudio\(\);/.test(title) && /onStudio\(filled\(\)\)/.test(card) && /const AvatarStudio = lazy\(/.test(app) && /const StudioScene = lazy\(/.test(app) && /const busy = spawnModalOpen \|\| studioOn \|\|/.test(app) && /thumbStick\.release\(\);\n    studioOpen\.set\(true\)/.test(app) &&
      /setMyLook\(draft\.look\);/.test(ui) && /saveProfile\(p\);\s*onProfile\(p\);/.test(ui) && /e\.key !== 'Escape'/.test(ui) && /aria-checked=\{idWorn\} onClick=\{onToggleId\}/.test(ui) && (ui.match(/onClick=\{close\}/g) ?? []).length === 2);
    check('its layout is safe on a phone on its side: the title line in the strip (--strip-clear), the notch and the home bar padded for, the panel\'s middle scrolls between its tabs and Done; no blur, nothing sticky, the campus\'s name tags hidden',
      /height: var\(--strip-clear\)/.test(rule('.studio-head')) && /safe-area-inset-right/.test(rule('.studio-panel')) && /safe-area-inset-bottom/.test(rule('.studio-foot')) && /safe-area-inset-left/.test(rule('.studio-tools')) && /overflow-y: auto/.test(rule('.studio-body')) && /min-height: 0/.test(rule('.studio-body')) && /flex: none/.test(rule('.studio-foot')) &&
      /touch-action: none/.test(rule('.studio-view')) && !/backdrop-filter|position: sticky/.test(own) && /\.on-studio \.campus-canvas > :not\(:first-child\)/.test(own) && /@media \(orientation: portrait\)/.test(own) && !/https?:\/\//.test(ui));
  }
}

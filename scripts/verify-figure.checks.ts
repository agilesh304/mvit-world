/**
 * The girl and the neutral character (src/core/avatar, core/data/figure.ts, ui/FigureSheet.tsx), played by `npm run verify`
 * (scripts/verify-world.checks.tsx calls all of these; the draw calls of a whole frame are counted in its sweep of the map): what they may look
 * like and how that travels, the body, how it moves, and that the OG beside them is drawn exactly as before.
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { FACE, KIND, PHONE, forearm } from '../src/core/avatar/body';
import { FigureCrowd, type FigureDress } from '../src/core/avatar/crowd';
import { crowdLook, instancedLook } from '../src/core/avatar/crowdLook';
import { FOOT, Locomotion, dutyOf, phaseStep, strideLength } from '../src/core/avatar/gait';
import { EYES as FACES, MOUTH, paintAvatar } from '../src/core/avatar/paint';
import { createFigureRig, figureArmLength, figureFace, figureGreetHand, figureHand, figureMark, figureShoulderP, figureTriangles, poseFigure, rideFoot, rideLeg, type FigurePose, type FigureRig } from '../src/core/avatar/rig';
import { BONE, BONE_PARENT, ELBOW_STRAIGHT, HIP_Y, joints } from '../src/core/avatar/skeleton';
import { BEARDS, BOTTOM_COLOURS, BROW_SHAPES, EYEWEAR, EYE_COLOURS, EYE_SHAPES, HAIR_COLOURS, HAIR_STYLES, MOUTHS, NOSE_SHAPES, OUTFITS, SHOES, SKIN_TONES, baseSpec, type AvatarLookSpec } from '../src/core/avatar/spec';
import { PHONE_HIDE, PLAYER_REST_HEIGHT, figureLook } from '../src/core/characters/AvatarKit';
import { AVATAR_STYLES, type AvatarStyle } from '../src/core/characters/avatarMesh';
import { HERO_REMOTES } from '../src/core/characters/heroCrowd';
import { createHeroMaterial, createHeroRig, heroHand, poseHero, rideGrip, type HeroPose } from '../src/core/characters/heroRig';
import { COPY } from '../src/core/copy/dictionary';
import { EYES, FIGURE_LOOKS, FIGURE_STYLES, FRAMES, SETS, baseFigure, cleanFigure, figureOf, fromCard, isFigure, kitOf, partCount, sameFigure, setOf, setsOf, specOf, surpriseFigure, toCard, topOf, type FigureLook, type FigurePart } from '../src/core/data/figure';
import { SHIRTS, packLook, readLook } from '../src/core/data/look';
import { EMOTE_KINDS, EMOTE_SECONDS, POINT, STANDOFF, emoteCode } from '../src/core/presence/emotes';
import { readCard, sameCard } from '../src/core/presence/crowd';
import { GREET, GREET_HAND, greetHandMotion } from '../src/core/presence/greet';
import { BODY_AIM, CLOSE_UP, studioFrame } from '../src/core/scenic/lookStage';
import { SEATS } from '../src/core/world/bicycle';

type Check = (name: string, ok: boolean, detail?: string) => void;
const voices = Object.entries(COPY);
const PARTS = ['top', 'skin', 'eyes', 'mouth', 'beard', 'hair', 'hairColour', 'outfit', 'bottom', 'shoes', 'frames'] as const satisfies readonly FigurePart[];
/** The picture's own list, by field: the last number of each is really there */
const COUNTS: Record<keyof AvatarLookSpec, number> = {
  skin: SKIN_TONES.length, eyes: EYE_SHAPES.length, eyeColour: EYE_COLOURS.length, brows: BROW_SHAPES.length, nose: NOSE_SHAPES.length, mouth: MOUTHS.length, hair: HAIR_STYLES.length, hairColour: HAIR_COLOURS.length,
  beard: BEARDS.length, glasses: EYEWEAR.length, outfit: OUTFITS.length, bottom: BOTTOM_COLOURS.length, shoes: SHOES.length, bag: 2, id: 2,
};
const REST: FigurePose = { phase: 0, amount: 0, speed: 0, sit: 0, seat: 0, arm: 0, wave: 0, lean: 0, hip: 0, kick: 0, time: 0, idle: 0, steady: false };
const V = () => new THREE.Vector3();
/** The same numbers on every run */
const dice = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const anySpec = (rand: () => number): AvatarLookSpec => Object.fromEntries(Object.entries(COUNTS).map(([k, n]) => [k, Math.floor(rand() * n)])) as unknown as AvatarLookSpec;
const wholeSpec = (l: AvatarLookSpec) => Object.entries(COUNTS).every(([k, n]) => Number.isInteger(l[k as keyof AvatarLookSpec]) && l[k as keyof AvatarLookSpec] >= 0 && l[k as keyof AvatarLookSpec] < n);

/** The ready-made sets of both, as the body and the painter get them */
const PRESETS = FIGURE_STYLES.flatMap((style) => setsOf(style).map((id) => ({ key: `${style} ${id}`, style: style as AvatarStyle, look: specOf(style, SETS[style][id], true), shirt: topOf(SETS[style][id], '#2d6a9f') })));

// ================================================================ The look: chosen, kept, sent and read back
export function figureLookChecks(check: Check): void {
  console.log('\n== Girl and neutral: the look ==');
  const rand = dice(7);
  const whole = (l: FigureLook) => PARTS.every((p) => Number.isInteger(l[p]) && l[p] >= 0 && l[p] < partCount(p));
  {
    // every option of every part, and 3,000 mixed looks, through the number on the campus card as the deployed room rewrites it
    const wrong = new Set<string>();
    let n = 0;
    let most = 0;
    for (const style of FIGURE_STYLES) {
      const looks: FigureLook[] = [baseFigure(style), ...setsOf(style).map((id) => SETS[style][id]), ...Array.from({ length: 1500 }, () => surpriseFigure(style, rand))];
      for (const part of PARTS) for (let i = 0; i < partCount(part); i++) looks.push(cleanFigure(style, { ...baseFigure(style), [part]: i }));
      for (let i = 0; i < 1500; i++) looks.push(cleanFigure(style, Object.fromEntries(PARTS.map((p) => [p, Math.floor(rand() * partCount(p))]))));
      for (const look of looks) {
        n++;
        if (!whole(look)) wrong.add(`${style}: not a look`);
        const sent = toCard(style, look);
        most = Math.max(most, sent);
        const card = readCard(JSON.parse(JSON.stringify({ name: 'Divya', dept: 'CSE', colour: topOf(look, '#2d6a9f'), style, skin: 0, wear: 0, ...(sent ? { look: sent } : {}) })));
        const back = fromCard(style, card.look);
        // (the top's colour goes as the card's own, which every page since the first has shown)
        if (!sameFigure({ ...back, top: look.top }, look) || card.colour !== (look.top ? SHIRTS[look.top] : '#2d6a9f') || card.style !== style) wrong.add(`${style}: ${PARTS.filter((p) => p !== 'top' && back[p] !== look[p]).join(', ')} lost`);
        if (sent && (!Number.isInteger(sent) || packLook(readLook(sent)) !== sent)) wrong.add('a number the room would change');
        if (figureOf(style, card.look) !== figureOf(style, card.look) || !wholeSpec(specOf(style, look, true, 31)) || !wholeSpec(kitOf(specOf(style, look, true)))) wrong.add('no body for it');
      }
      if (toCard(style, baseFigure(style)) !== 0) wrong.add(`${style}: the everyday look is no 0`);
    }
    check('girl and neutral: whatever is chosen reaches the others exactly, as one small number the deployed campus room already lets through; the everyday look is left out', wrong.size === 0 && FIGURE_LOOKS < 2 ** 25, [...wrong].slice(0, 4).join('; ') || `${n} looks, ${FIGURE_LOOKS.toLocaleString('en-US')} possible, the largest number ${most}`);
  }
  {
    // junk from the storage or a stranger's card: a whole look comes out, and nothing throws
    const bad: string[] = [];
    for (const style of FIGURE_STYLES) {
      for (const j of [null, undefined, '', 7, NaN, [], {}, 'x', { skin: 99 }, { hair: 2.5, beard: -1 }, { outfit: '1' }, { skin: 3, extra: 1 }, () => 1]) if (!whole(cleanFigure(style, j))) bad.push(`kept ${String(j)}`);
      for (const j of [undefined, 0, -1, 1.5, NaN, Infinity, 2 ** 25, 1e12]) if (!sameFigure(fromCard(style, j as number), baseFigure(style))) bad.push(`sent ${j}`);
      for (let i = 0; i < 3000; i++) if (!whole(fromCard(style, Math.floor(rand() * 2 ** 26)))) bad.push('a made-up number');
      if (cleanFigure(style, { skin: 3, hair: 2.5 }).skin !== 3 || cleanFigure(style, { skin: 3, hair: 2.5 }).hair !== baseFigure(style).hair) bad.push('a good part lost with a bad one');
    }
    // a card with the OG's look is the OG's, one with a figure's stays with the figure
    const [og, girl] = [readCard({ name: 'A', dept: 'CSE', colour: '#2d6a9f', style: 'boy', skin: 0, wear: 0, look: 77 }), readCard({ name: 'A', dept: 'CSE', colour: '#2d6a9f', style: 'girl', skin: 0, wear: 0, look: 77 })];
    if (isFigure('boy') || !isFigure('girl') || !isFigure('neutral') || sameCard(og, girl) || og.look !== 77) bad.push('the OG and a figure mixed up');
    check('girl and neutral: a broken, foreign or made-up look never breaks anything, and the good parts of a half-broken one stay', bad.length === 0, bad.slice(0, 4).join('; '));
  }
  {
    // the sheet: every option has its name in both voices, the ready-made sets are whole and differ, the first is the everyday look
    const missing: string[] = [];
    for (const [voice, t] of voices) {
      const f = t.figure;
      const names: Array<[string, readonly string[], Record<string, string>]> = [['eyes', EYES, f.eyes], ['mouth', MOUTHS, f.mouth], ['beard', BEARDS, f.beard], ['hair', HAIR_STYLES, f.hair], ['outfit', OUTFITS, f.outfit], ['shoes', SHOES, f.shoes], ['frames', FRAMES, f.frames]];
      for (const [what, list, words] of names) {
        if (list.some((k) => !words[k]?.trim()) || Object.keys(words).length !== list.length) missing.push(`${voice}: ${what}`);
        if (new Set(Object.values(words)).size !== list.length) missing.push(`${voice}: two ${what} of one name`);
      }
      if (f.colours.hairs.length !== HAIR_COLOURS.length || f.colours.bottoms.length !== BOTTOM_COLOURS.length || t.look.colours.shirts.length !== SHIRTS.length) missing.push(`${voice}: a colour without a name`);
      for (const style of FIGURE_STYLES) for (const id of setsOf(style)) if (!f.sets[id]) missing.push(`${voice}: ${id}`);
      if (!f.note || !f.reset || !f.tone(1).includes('1')) missing.push(`${voice}: the note, the reset or the tones`);
    }
    for (const style of FIGURE_STYLES) {
      const sets = setsOf(style);
      if (sets[0] !== 'own' || !sameFigure(SETS[style].own, baseFigure(style)) || sets.length !== 6) missing.push(`${style}: the sets`);
      for (const id of sets) if (setOf(style, SETS[style][id]) !== id || !whole(SETS[style][id]) || (style === 'girl' && SETS[style][id].beard)) missing.push(`${style}: the set ${id}`);
      // a surprise: never a beard on the girl, hair that suits, and hardly two alike
      const many = Array.from({ length: 300 }, () => surpriseFigure(style, rand));
      if (many.some((l) => !whole(l) || (style === 'girl' && (l.beard > 0 || l.hair < 6))) || new Set(many.map((l) => JSON.stringify(l))).size < 295) missing.push(`${style}: the surprises`);
    }
    const sheet = readFileSync('src/ui/FigureSheet.tsx', 'utf8');
    if (!/isFigure\(profile\.style\) && <FigureSheet style=\{profile\.style\}/.test(readFileSync('src/App.tsx', 'utf8')) || !/style !== 'girl' && <Chips label=\{text\.groups\.beard\}/.test(sheet)) missing.push('the sheet is not theirs');
    check('Your Look for the girl and the neutral character: every face, hairstyle, outfit and colour has its name in both voices; six ready-made sets each, the first the everyday look', missing.length === 0, missing.slice(0, 5).join('; '));
  }
  {
    // the close-up of the face: the whole head with its hair clear of the sheet, on a laptop and a phone either way up
    const off: string[] = [];
    for (const aspect of [16 / 9, 844 / 390, 390 / 844]) {
      const f = studioFrame(aspect);
      const half = Math.tan((f.fov * Math.PI) / 360) * f.distance * CLOSE_UP.zoom;
      // the head from the chin (1.26) to the top of the hair (1.53) and as wide as it with its ears, about CLOSE_UP.aim, on a body 1.2 times these measures no more
      const [top, chin] = [(1.55 - CLOSE_UP.aim) / half + f.up, (1.24 - CLOSE_UP.aim) / half + f.up];
      if (top > 1.03) off.push(`${aspect.toFixed(2)}: the hair cut off (${top.toFixed(2)})`);
      if (aspect < 1 ? chin < -0.06 : f.right + 0.14 / (half * aspect) > 0.05) off.push(`${aspect.toFixed(2)}: under the sheet`);
      if ((top - chin) / 2 < 0.2) off.push(`${aspect.toFixed(2)}: too small to see a face by`);
    }
    if (!(CLOSE_UP.aim > BODY_AIM + 0.4)) off.push('not at the face');
    check('Your Look: for the face and the hair the lens comes in on the head, whole and clear of the sheet, on a laptop and a phone either way up', off.length === 0, off.join('; '));
  }
  {
    // strangers of a match, and the instanced body of a figure too far off or not loaded yet
    const crowd = Array.from({ length: 60 }, (_, i) => crowdLook(`peer-${i * 7}`, AVATAR_STYLES[i % 3]));
    const kinds = new Set(crowd.map((l) => JSON.stringify(l))).size;
    const plain = crowd.every((l, i) => {
      const o = instancedLook(l, '#123456', false, true);
      return wholeSpec(l) && /^#[0-9a-f]{6}$/.test(`${o.hair}`) && /^#[0-9a-f]{6}$/.test(`${o.skin}`) && o.kurta === (l.outfit === 1) && (AVATAR_STYLES[i % 3] === 'boy' || l.beard === 0);
    });
    const same = JSON.stringify(crowdLook('peer-7', 'girl')) === JSON.stringify(crowdLook('peer-7', 'girl'));
    const own = FIGURE_STYLES.every((style) => {
      const o = figureLook(style, { ...baseFigure(style), skin: 6, bottom: 3, hairColour: 4 }, '#2d6a9f', true, false, 2);
      return o.skin === SKIN_TONES[6][0] && o.trouser === BOTTOM_COLOURS[3] && o.hair === HAIR_COLOURS[4][0] && o.backpack && o.shirt === '#2d6a9f' && o.kurta === (style === 'girl');
    });
    check('far off, past the seven near ones or while the figures load, the shared body wears their colours; an athlete looks the same on every screen and hardly two are alike', kinds > 54 && same && plain && own, `${kinds} different of 60`);
  }
}

// ================================================================ The body and the joints
const rigFrames = (rig: FigureRig) => rig.bones.flatMap((b) => [...b.quaternion.toArray(), ...b.position.toArray()]);
/** The mesh's points as the shader places them now */
function skinned(rig: FigureRig): Float32Array {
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

export function figureRigChecks(check: Check): void {
  console.log('\n== Girl and neutral: the body ==');
  const rand = dice(21);
  const rig = createFigureRig();
  const far = createFigureRig(true);
  const faults: string[] = [];
  const span = { near: [Infinity, 0], far: [Infinity, 0] };
  const wearing: Array<Parameters<FigureRig['dress']>[0]> = [
    ...PRESETS.map((p) => ({ look: p.look, style: p.style, shirt: p.shirt })),
    ...HAIR_STYLES.map((_, hair) => ({ look: { ...baseSpec(hair < 6 ? 'boy' : 'girl'), hair, beard: hair % 6, glasses: hair % 4, outfit: hair % 5, shoes: hair % 3, bag: hair % 2 }, style: AVATAR_STYLES[hair % 3], shirt: SHIRTS[hair + 1] })),
    { look: baseSpec('boy'), style: 'boy', shirt: '#2d6a9f', wear: 31 },
    { look: { ...baseSpec('girl'), hair: 7 }, style: 'girl', shirt: '#2d6a9f', wear: 26, hat: true },
    ...Array.from({ length: 6 }, () => ({ look: anySpec(rand), style: AVATAR_STYLES[Math.floor(rand() * 3)], shirt: '#888888' })),
  ];
  let most = 0;
  for (const [i, d] of wearing.entries())
    for (const r of [rig, far]) {
      r.dress(d);
      const g = r.mesh.geometry;
      const at = `look ${i}${r === far ? ' (far)' : ''}`;
      const tris = figureTriangles(r);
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
  check('girl and neutral: one skinned mesh with one material and one texture whatever it wears: one draw call, 25 joints, every point on its bones and in the picture',
    faults.length === 0 && rig.mesh.isSkinnedMesh && rig.bones.length === 25 && BONE_PARENT.length === 25 && Object.keys(BONE).length === 25,
    faults.slice(0, 3).join('; ') || `${wearing.length} looks; the player's own ${span.near.join(' to ')} triangles, another player's ${span.far.join(' to ')}`);
  // a match colours the shirt: every point of the arm below the kit's sleeve stays skin, and the sleeve and the chest take the colour
  {
    const bare: string[] = [];
    const J = joints().pos;
    for (const style of FIGURE_STYLES)
      for (const r of [rig, far]) {
        r.dress({ look: kitOf(baseSpec(style)), style, shirt: SHIRTS[1] });
        const g = r.mesh.geometry;
        const at = g.attributes.position as THREE.BufferAttribute;
        const kinds = g.attributes.partKind.array;
        const p = V();
        let skin = 0;
        let cloth = 0;
        for (let i = 0; i < at.count; i++) {
          p.fromBufferAttribute(at, i);
          const coloured = Math.round(kinds[i]) === KIND.shirt;
          if (coloured) cloth++;
          for (const [e, w] of [[BONE.foreN, BONE.handN], [BONE.foreP, BONE.handP]]) {
            const down = J[w].clone().sub(J[e]);
            const t = p.clone().sub(J[e]).dot(down) / down.lengthSq();
            // from a little below the elbow to the wrist, within the arm's own width
            if (t < 0.1 || t > 1 || p.distanceTo(J[e].clone().addScaledVector(down, t)) > 0.055) continue;
            skin++;
            if (coloured) bare.push(`${style}${r === far ? ' (far)' : ''}: a coloured point ${(t * 100).toFixed(0)}% down the forearm`);
          }
        }
        if (skin < 40 || cloth < 200) bare.push(`${style}${r === far ? ' (far)' : ''}: ${skin} points of forearm and ${cloth} of shirt looked at`);
      }
    check('girl and neutral: a match\'s team colour goes on the shirt and its sleeves, never on the bare arm below them', bare.length === 0, bare.slice(0, 3).join('; '));
  }
  check('girl and neutral: another player\'s is clearly lighter than the player\'s own', span.far[1] < span.near[0] * 0.7 && span.far[1] <= 4600 && span.near[1] <= 9500, `${span.far.join(' to ')} against ${span.near.join(' to ')} triangles`);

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
    const verts = (d: Parameters<FigureRig['dress']>[0]) => {
      rig.dress(d);
      return { at: rig.mesh.geometry.attributes.position.array.slice() as Float32Array, idx: (rig.mesh.geometry.index!.array as Uint16Array).slice() };
    };
    const ray = new THREE.Ray();
    const hit = V();
    const poor: string[] = [];
    let air = Infinity;
    const plain = (outfit: number, style: AvatarStyle) => ({ look: { ...baseSpec(style), outfit, bag: 0, id: 0, beard: 0, glasses: 0 }, style, shirt: '#2d6a9f' });
    for (const [outfit, style] of [[0, 'boy'], [1, 'girl'], [2, 'neutral'], [3, 'boy'], [4, 'neutral']] as const) {
      const bare = verts(plain(outfit, style));
      const has = new Set(Array.from({ length: bare.at.length / 3 }, (_, i) => point(bare.at, i)));
      const tris: THREE.Triangle[] = [];
      for (let t = 0; t < bare.idx.length; t += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromArray(bare.at, bare.idx[t + k] * 3));
        if (Math.max(a.z, b.z, c.z) > 0.02 && Math.min(a.y, b.y, c.y) > 0.7 && Math.max(a.y, b.y, c.y) < 1.24 && Math.max(Math.abs(a.x), Math.abs(b.x), Math.abs(c.x)) < 0.2) tris.push(new THREE.Triangle(a, b, c));
      }
      const extra = (d: Parameters<FigureRig['dress']>[0]) => {
        const v = verts(d).at;
        const out: THREE.Vector3[] = [];
        for (let i = 0; i < v.length / 3; i++) if (!has.has(point(v, i))) out.push(new THREE.Vector3().fromArray(v, i * 3));
        return out;
      };
      const base = plain(outfit, style);
      const id = extra({ ...base, look: { ...base.look, id: 1 } });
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
  rig.dress({ look: { ...baseSpec('boy'), bag: 1 }, style: 'boy', shirt: '#2d6a9f' });
  const J = joints();
  const poses: Array<[string, Partial<FigurePose>]> = [];
  for (const [gait, speed] of [['walk', 3.6], ['run', 7], ['sprint', 10.2]] as const) for (let k = 0; k < 8; k++) poses.push([`${gait} ${k}`, { phase: (k / 8) * Math.PI * 2, amount: 0.85, speed }]);
  for (const kind of EMOTE_KINDS) for (const t of [0.05, 0.3, 0.8, 1.4]) if (t < EMOTE_SECONDS[kind]) poses.push([`${kind} ${t}`, { emote: emoteCode(kind), emoteW: 1, emoteT: t, wave: kind === 'wave' ? 1 : 0 }]);
  for (const arm of [1, 2, 3, 3.5, 4.5]) poses.push([`arm ${arm}`, { arm }]);
  for (const k of [0.2, 0.44, 0.56, 0.8]) poses.push([`kick ${k}`, { kick: k }]);
  poses.push(['seat', { sit: 1, seat: 1 }], ['crouch', { sit: 1, arm: 3.5, lean: 0.2 }], ['ride', { ride: 1, rideCrank: 1.1, rideSteer: 0.2 }], ['wave', { wave: 1, time: 1 }]);
  for (const selfiePose of [0, 1, 2]) poses.push([`selfie ${selfiePose}`, { selfie: 1, selfiePose, selfiePitch: 0.2 }]);
  const torn: string[] = [];
  const g = rig.mesh.geometry;
  const idx = g.index!.array;
  poseFigure(rig, { ...REST });
  const still = skinned(rig);
  const len = (p: Float32Array, a: number, b: number) => Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]);
  const euler = new THREE.Euler();
  let widest = 0;
  let deepest = Infinity;
  const kind = g.attributes.partKind.array;
  for (const [name, p] of poses) {
    poseFigure(rig, { ...REST, ...p });
    if (!rigFrames(rig).every(Number.isFinite)) torn.push(`${name}: not a number`);
    // elbows close forward only, knees backward only
    for (const [bone, sign, most] of [[BONE.foreN, -1, ELBOW_STRAIGHT], [BONE.foreP, -1, ELBOW_STRAIGHT], [BONE.shinN, 1, 0.06], [BONE.shinP, 1, 0.06]] as const) {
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
    const handAt = (p: Partial<FigurePose>) => {
      poseFigure(rig, { ...REST, ...p });
      return figureHand(rig, V());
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
    poseFigure(rig, { ...REST, kick: 0.5 });
    if (!(bone(BONE.shinN).z > 0.2)) f.push(`the kicking knee only reaches z ${bone(BONE.shinN).z.toFixed(2)}`);
    // seated: thighs forward at the seat height every bench is placed for, shins down
    poseFigure(rig, { ...REST, sit: 1, seat: 1 });
    const lap = bone(BONE.shinP);
    const hips = bone(BONE.hips).y;
    if (!(lap.z > 0.22 && Math.abs(lap.y - hips) < 0.12 && Math.abs(hips - 0.71) < 0.02)) f.push(`seated knee at ${at(lap)}, hips at ${hips.toFixed(2)}`);
    check('girl and neutral pose as the OG does: the hand hangs at the hip, aims at shoulder height, comes to the lips; a kick swings the leg, a bench finds the hips', f.length === 0, f.join('; ') || `rest ${at(rest)}, aim ${at(aim)}, lips ${at(mouth)}`);
  }

  // ---- the point (the three Spider-Men): one straight finger at the end of a straight arm, the other three folded away
  {
    const tips: string[] = [];
    let reach = 0;
    for (const p of [PRESETS[0], PRESETS[1], PRESETS[2]]) {
      rig.dress({ look: p.look, style: p.style, shirt: '#8c2f39' });
      poseFigure(rig, { ...REST, emote: POINT, emoteW: 1, emoteT: 0.8 });
      const tip = figureMark(rig, 'tipN', V());
      const palm = figureGreetHand(rig, V());
      rig.mesh.updateMatrixWorld(true);
      const shoulder = new THREE.Vector3().setFromMatrixPosition(rig.bones[BONE.armN].matrixWorld);
      const elbow = new THREE.Vector3().setFromMatrixPosition(rig.bones[BONE.foreN].matrixWorld);
      const straight = elbow.clone().sub(shoulder).normalize().dot(tip.clone().sub(elbow).normalize());
      const curled = euler.setFromQuaternion(rig.bones[BONE.fingN].quaternion, 'ZYX').z;
      const open = euler.setFromQuaternion(rig.bones[BONE.indexN].quaternion, 'ZYX').z;
      reach = Math.max(reach, tip.z);
      if (!(tip.z > palm.z + 0.06 && tip.z > 0.62 && Math.abs(tip.y - shoulder.y) < 0.12 && straight > 0.9 && Math.abs(curled) > 1.2 && Math.abs(open) < 0.25)) tips.push(`${p.key}: tip ${tip.toArray().map((n) => n.toFixed(2)).join(', ')}, straight ${straight.toFixed(2)}, fingers ${curled.toFixed(2)} and ${open.toFixed(2)}`);
    }
    // three in their corners: every finger points at the next one's chest from less than a step away, and never into it
    const gap = STANDOFF.side - reach;
    check('girl and neutral: the Spider-Man point: the index finger straight out at shoulder height, the others folded, an arm\'s straight line, and a hand\'s breadth short of the next one\'s chest', tips.length === 0 && gap > 0.05 && gap < 0.6, tips.join('; ') || `the fingertip ${reach.toFixed(2)} ahead, ${(gap * 1.2).toFixed(2)} m short of the one accused`);
  }

  // ---- the selfie phone and the greeting hand
  {
    const pos = rig.mesh.geometry.attributes.position.array;
    const si = rig.mesh.geometry.attributes.skinIndex as THREE.BufferAttribute;
    const kinds = rig.mesh.geometry.attributes.partKind.array;
    const palm = J.pos[BONE.palmP];
    const down = forearm();
    const bad: string[] = [];
    const count = new Map<number, number>();
    let stickFar = 0;
    for (let i = 0; i < kinds.length; i++) {
      const k = Math.round(kinds[i]);
      if (k < KIND.phone) continue;
      count.set(k, (count.get(k) ?? 0) + 1);
      const v = new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
      if (si.getX(i) !== BONE.palmP) bad.push(`phone part ${k} off the palm bone`);
      if (k === KIND.stick) stickFar = Math.max(stickFar, v.clone().sub(palm).dot(down));
      else if (!(v.distanceTo(palm) < PHONE.hh + PHONE.along + 0.03)) bad.push(`phone part ${k} ${(v.distanceTo(palm) * 1200).toFixed(0)} mm from the palm`);
    }
    const pool = new FigureCrowd(1);
    const dress: FigureDress = { look: baseSpec('boy'), style: 'boy', shirt: '#ffffff' };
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
    check('the selfie phone is part of the figure\'s mesh (no draw call of its own): a slim phone, its screen and flash at the left hand, a stick along the forearm, shown only while a selfie is on (and folded on the local lens)',
      bad.length === 0 && count.size === 4 && [...count.values()].every((n) => n >= 4) && Math.abs(stickFar - (PHONE.along + PHONE.stick + PHONE.deep / 2)) < 0.02 && up === '1,1,0.5' && folded === 0 && Math.abs(stickOut - PHONE.stick) < 1e-6 && PHONE_HIDE > 0.5 && PHONE_HIDE < 1 && PHONE.hh * 2 * 1.2 > 0.12 && PHONE.hh * 2 * 1.2 < 0.18,
      bad.slice(0, 3).join('; ') || `stick ${(stickFar * 1200).toFixed(0)} mm out, phone ${(PHONE.hh * 2 * 1200).toFixed(0)} mm tall`);
    const palmAt = (what: 'shake' | 'bump', t: number) => {
      const h = GREET_HAND[what];
      const m = greetHandMotion(what, true, t);
      poseFigure(rig, { ...REST, greet: 1, greetHand: new THREE.Vector3(h.x, h.y + m.dy, h.z + m.dz) });
      return figureGreetHand(rig, V());
    };
    poseFigure(rig, { ...REST });
    const hanging = figureGreetHand(rig, V());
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
    const pool = new FigureCrowd(HERO_REMOTES);
    const people = Array.from({ length: HERO_REMOTES + 1 }, (_, i) => {
      const style = FIGURE_STYLES[i % 2];
      const look = surpriseFigure(style, rand);
      return { key: `peer-${i}`, dress: { look: specOf(style, look, true), style, shirt: topOf(look, '#2d6a9f'), wear: i === 1 ? 7 : 0, hat: i === 0 } as FigureDress };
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
    const looks = new Set(people.map((p) => JSON.stringify(p.dress.look))).size;
    const phases = new Set(meshes.map((m) => m.skeleton.bones[BONE.thighN].quaternion.x.toFixed(4))).size;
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
  const files = readdirSync('src/core/avatar').map((f) => readFileSync(`src/core/avatar/${f}`, 'utf8'));
  // the OG's picture and outline are a real person's: nothing here may use them
  check('the girl and the neutral character are drawn from code alone: no picture to download, nobody\'s photo, the whole engine under 200 KB before it is packed', code < 200_000 && !files.some((t) => /TextureLoader|hero-atlas|heroShape|heroTexture|fetch\(/.test(t)), `${(code / 1024).toFixed(0)} KB`);
}

// ================================================================ The locomotion: strides, momentum, a living face
export function figureMotionChecks(check: Check): void {
  console.log('\n== Girl and neutral: in motion ==');
  const rig = createFigureRig();
  rig.dress({ look: baseSpec('boy'), style: 'boy', shirt: '#2d6a9f' });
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
      poseFigure(rig, { ...REST, motion: m, phase: m.phase, amount: 0.85 * m.amount, speed: m.speed });
      let down = 0;
      for (const k of marks) {
        figureMark(rig, k, mark);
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
          if (figureMark(rig, k === 'ballN' ? 'heelN' : 'heelP', heel).y < 0.012) down++;
        }
        seen.lift = Math.max(seen.lift, mark.y);
      }
      if (down === 2) seen.both++;
      if (down === 0) seen.none++;
      const q = (b: number) => new THREE.Euler().setFromQuaternion(rig.bones[b].quaternion, 'ZYX');
      seen.knee = Math.max(seen.knee, q(BONE.shinN).x);
      seen.elbow = Math.max(seen.elbow, -q(BONE.foreN).x);
      // where the elbow and the knee are, ahead of the body; and where the hips and the shoulders face
      rig.mesh.updateMatrixWorld(true);
      track.arm.push(heel.setFromMatrixPosition(rig.bones[BONE.foreN].matrixWorld).z);
      track.leg.push(heel.setFromMatrixPosition(rig.bones[BONE.shinN].matrixWorld).z);
      const facing = (b: number) => heel.set(0, 0, 1).transformDirection(rig.bones[b].matrixWorld).x;
      track.hips.push(facing(BONE.hips));
      track.chest.push(facing(BONE.chest));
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
    rising && strides && [1, 3.6, 7, 10.2].every((s) => Math.abs(phaseStep(s, strideLength(s) / s) - Math.PI * 2) < 1e-9) && swing[5].knee > swing[2].knee && swing[4].elbow > 1.3 && swing[0].elbow < 0.6 && dutyOf(1) > 0.5 && dutyOf(7) < 0.35 && FOOT.ankle > 0 && HIP_Y > 0.5,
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
      const s = l.out.eyes === FACES.shut;
      if (s) shut += dt;
      if (s && !closed) blinks++;
      closed = s;
    });
    const seeds = new Set([0, 1, 2, 3].map((s) => {
      const a = new Locomotion(s);
      let first = 0;
      run(a, 8, () => ({ speed: 0, yaw: 0, moving: false }), (_, t) => void (!first && a.out.eyes === FACES.shut && (first = t)));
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
    figureFace(u, l.out, true);
    const laughs = u.uEyes.value === FACES.happy && u.uMouth.value === MOUTH.grin;
    const chest = (time: number) => {
      poseFigure(rig, { ...REST, time });
      return rig.bones[BONE.armN].position.y;
    };
    const breath = Math.max(...[0, 0.8, 1.6, 2.4].map(chest)) - Math.min(...[0, 0.8, 1.6, 2.4].map(chest));
    check('alive: the chest breathes, the eyes blink every few seconds (nobody in step with anybody), the head turns to whoever is near but never right round; startled when PT Sir spots them, then running for it; set in a sprint; grinning through a reaction',
      blinks >= 4 && blinks <= 10 && shut < 1.5 && seeds >= 3 && look(0.8) > 0.6 && look(-0.8) < -0.6 && look(3) <= 1.2 && startled[0] === FACES.wide && startled[1] === MOUTH.startled && calmer[1] === MOUTH.effort && grin[0] === FACES.happy && grin[1] === MOUTH.grin && sprint[1] === MOUTH.effort && laughs && breath > 0.001 && breath < 0.01,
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
    check('the stride turns by the ground really covered, PT Sir in sight startles them, and the others on campus and in Ground League move by the same engine',
      /walk\.step\(dt, \{ speed: afoot \? pace : 0/.test(kit) && /ptSight\.state === 'spotted' \? 'startled'/.test(kit) && /grounded: liveBody\.grounded/.test(kit) &&
      /_move\.speed = afoot \? p\.speed : 0;/.test(npcs) && /heroPose, dress, away, true, _move, delta\)/.test(npcs) && /away, true, girlMove, dt\)/.test(league));
  }
  rig.dispose();
}

/** Whatever the game does with a body: on every machine, in a selfie, beside the OG */
export function figureCampusChecks(check: Check): void {
  console.log('\n== Girl and neutral: on campus ==');
  const rig = createFigureRig();
  const [palm, grip] = [V(), V()];
  const J = joints();
  {
    // on the cycle, the scooter and the auto: both palms on the grips as the bars turn, the feet on their pedals or boards, the hips on the seat
    const faults: string[] = [];
    const said: string[] = [];
    for (const style of FIGURE_STYLES) {
      rig.dress({ look: baseSpec(style), style, shirt: '#2d6a9f' });
      for (const kind of ['cycle', 'scooter', 'auto', 'moto'] as const) {
        const seat = SEATS[kind];
        let miss = 0;
        let slip = 0;
        for (const steer of [-0.4, 0, 0.4])
          for (const crank of kind === 'cycle' ? [0, 0.8, 1.6, 2.4, 3.2, 4, 4.8, 5.6] : [0]) {
            poseFigure(rig, { ...REST, ride: 1, rideCrank: crank, rideSteer: steer, rideKind: kind });
            rig.mesh.updateMatrixWorld(true);
            rig.bones[BONE.palmP].getWorldPosition(palm);
            miss = Math.max(miss, palm.distanceTo(rideGrip(1, steer, grip, kind)), figureGreetHand(rig, palm).distanceTo(rideGrip(-1, steer, grip, kind)));
            const hips = J.pos[BONE.hips].y + seat.lift;
            if (seat.feet) {
              const [ty, tz] = [seat.feet.y + 0.012, seat.feet.z + seat.back];
              const foot = rideFoot(hips, ...rideLeg(hips, ty, tz));
              slip = Math.max(slip, Math.hypot(foot.y - ty, foot.z - tz));
            }
            if (Math.abs(rig.bones[0].position.y - hips) > 0.002) faults.push(`${kind}: off the saddle by ${(rig.bones[0].position.y - hips).toFixed(3)}`);
            // (the ankles really go where the solver says: the knee under the hip and over the foot)
            if (![BONE.shinN, BONE.shinP, BONE.footN, BONE.footP].every((b) => rig.bones[b].quaternion.toArray().every(Number.isFinite))) faults.push(`${kind}: a leg that is not a number`);
          }
        if (miss > 0.05) faults.push(`${style}, ${kind}: the hands ${(miss * 100).toFixed(0)} cm off the grips`);
        if (slip > 0.02) faults.push(`${style}, ${kind}: the feet ${(slip * 100).toFixed(0)} cm off the floor`);
        said.push(`${kind} ${(miss * 1000).toFixed(0)} mm`);
      }
    }
    check('girl and neutral ride the cycle, the scooter and the auto: both hands on the grips as the bars turn, the feet on their boards, the hips on the saddle', faults.length === 0, [...new Set(faults)].slice(0, 4).join('; ') || said.slice(0, 3).join(', '));
  }
  {
    // a selfie aims the phone arm with the figure's own shoulder and reach
    const s = figureShoulderP(V());
    const reach = figureArmLength();
    rig.dress({ look: baseSpec('girl'), style: 'girl', shirt: '#2d6a9f' });
    let miss = 0;
    for (const [x, y, z] of [[0.35, 0.25, 0.9], [0.1, 0.4, 0.9], [0.5, 0.05, 0.85]]) {
      const at = V().set(x, y, z).normalize().multiplyScalar(reach).add(s);
      poseFigure(rig, { ...REST, selfie: 1, selfiePose: 0, selfieHand: at });
      miss = Math.max(miss, figureHand(rig, palm).distanceTo(at));
    }
    const kit = readFileSync('src/core/characters/AvatarKit.tsx', 'utf8');
    check('girl and neutral take a selfie with an arm of their own: the phone\'s hand ends up where the lens needs it', miss < 0.04 && /rigs\.figureShoulderP\(_shoulder\), rigs\.figureArmLength\(\)/.test(kit) && PHONE_HIDE > 0.5 && PHONE_HIDE < 1, `${(miss * 1200).toFixed(0)} mm off at most`);
  }
  rig.dispose();
  {
    // together with the OG's rigs never more than the seven the frame's budget has room for: on campus one count over both, in a match one body each
    const npcs = readFileSync('src/core/npcs/CampusNPCs.tsx', 'utf8');
    const league = readFileSync('src/core/league/matchVisuals.ts', 'utf8');
    const kit = readFileSync('src/core/characters/AvatarKit.tsx', 'utf8');
    check(`girls, neutrals and OGs share one limit of ${HERO_REMOTES} near bodies, so a mixed crowd costs what a crowd of OGs did; the player's own body is one draw call whoever they are`,
      /rigged < HERO_REMOTES && \(!figure \|\| figures\)/.test(npcs) && npcs.match(/rigged\+\+/g)?.length === 1 && /let rigged = 0;/.test(npcs) &&
        /if \(heroOk\[i\]\) \{/.test(league) && /\} else if \(figures && kit\) \{/.test(league) && /<primitive object=\{drawn \? drawn\.mesh : body\} \/>/.test(kit) && PLAYER_REST_HEIGHT === 0.825);
  }
  {
    // a download of its own: nothing outside the engine imports its drawn side but as a type, or through kit.ts
    const engine = /avatar\/(rig|crowd|body|paint|skin|sculpt|skeleton|gait|figures)'/;
    const eager: string[] = [];
    const visit = (dir: string): void => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const file = path.posix.join(dir, e.name);
        if (e.isDirectory()) {
          if (file !== 'src/core/avatar') visit(file);
        } else if (/\.tsx?$/.test(e.name))
          for (const m of readFileSync(file, 'utf8').matchAll(/^import (type )?([\s\S]*?) from '([^']+)';/gm))
            if (!m[1] && engine.test(`${m[3]}'`) && !/^\{\s*(type [^,}]+,?\s*)+\}$/.test(m[2])) eager.push(`${file}: ${m[3]}`);
      }
    };
    visit('src');
    const inside = ['kit', 'myFigure', 'spec', 'crowdLook'].flatMap((f) => [...readFileSync(`src/core/avatar/${f}.ts`, 'utf8').matchAll(/^import (type )?([\s\S]*?) from '(\.\/[^']+)';/gm)].filter((m) => !m[1] && !['./spec'].includes(m[3])).map((m) => `${f}: ${m[3]}`));
    const kit = readFileSync('src/core/avatar/kit.ts', 'utf8');
    check('whoever plays the OG among OGs never downloads the girl and the neutral character: their engine is a file of its own, fetched when the first of them is on the screen', eager.length === 0 && inside.length === 0 && /import\('\.\/figures'\)/.test(kit), [...eager, ...inside].slice(0, 4).join('; '));
  }
}

// ================================================================ The OG, as he was
const sha = (data: string | Uint8Array): string => createHash('sha1').update(data).digest('hex').slice(0, 16);
/** The OG's body, his shader and how he stands, runs, sits, rides, waves and reacts, each as one short print */
export function ogPrints(): { body: string; shader: string; poses: string } {
  const rig = createHeroRig();
  const g = rig.mesh.geometry;
  const h = createHash('sha1');
  for (const name of Object.keys(g.attributes).sort()) h.update(name).update(new Uint8Array(new Float32Array(g.attributes[name].array).buffer));
  if (g.index) h.update(new Uint8Array(new Uint32Array(g.index.array).buffer));
  const m = createHeroMaterial();
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader };
  m.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, undefined as unknown as THREE.WebGLRenderer);
  const rest: HeroPose = { phase: 0, amount: 0, speed: 0, sit: 0, seat: 0, arm: 0, wave: 0, lean: 0, hip: 0, kick: 0, time: 0, idle: 0, steady: false };
  const poses: Array<Partial<HeroPose>> = [{}, { time: 1.3, idle: 2 }];
  for (const speed of [3.6, 7, 10.2]) for (let k = 0; k < 6; k++) poses.push({ phase: (k / 6) * Math.PI * 2, amount: 0.85, speed });
  for (const kind of EMOTE_KINDS) for (const t of [0.3, 0.9]) poses.push({ emote: emoteCode(kind), emoteW: 1, emoteT: t });
  for (const kind of ['cycle', 'scooter', 'auto'] as const) for (const steer of [-0.3, 0.3]) poses.push({ ride: 1, rideCrank: 1.1, rideSteer: steer, rideKind: kind });
  for (const selfiePose of [0, 1, 2]) poses.push({ selfie: 1, selfiePose, selfiePitch: 0.2 }, { selfie: 1, selfiePose, selfieFree: true });
  poses.push({ sit: 1, seat: 1 }, { sit: 1, arm: 3.5, lean: 0.2, hip: 0.3 }, { wave: 1, time: 1 }, { arm: 2 }, { arm: 4.5 }, { kick: 0.44 }, { kick: 0.7 }, { greet: 1, greetHand: new THREE.Vector3(-0.1, 0.86, 0.5) });
  const numbers: string[] = [];
  const hand = V();
  for (const p of poses) {
    poseHero(rig, { ...rest, ...p });
    for (const b of rig.bones) numbers.push([...b.quaternion.toArray(), ...b.position.toArray()].map((n) => (Math.round(n * 1e5) / 1e5 || 0).toFixed(5)).join());
    numbers.push(heroHand(rig, hand).toArray().map((n) => (Math.round(n * 1e4) / 1e4 || 0).toFixed(4)).join());
  }
  rig.dispose();
  return { body: h.digest('hex').slice(0, 16), shader: sha(`${shader.vertexShader}\n${shader.fragmentShader}\n${m.customProgramCacheKey()}`), poses: sha(numbers.join('\n')) };
}
/** Body and shader taken on `feat/hero-from-turnaround`, when the owner asked for the OG to be modelled again from the turnaround; the poses are still those of `feat/ride-alive` (d190956). Change them only with the OG himself, on the owner's word */
const OG_PRINTS = { body: 'fd145ae6e816d566', shader: 'ef775ce723589316', poses: '2f16a0895f16cf2d' } as const;
export function ogChecks(check: Check): void {
  const now = ogPrints();
  const moved = (Object.keys(OG_PRINTS) as Array<keyof typeof OG_PRINTS>).filter((k) => now[k] !== OG_PRINTS[k]);
  const kit = readFileSync('src/core/characters/AvatarKit.tsx', 'utf8');
  const title = readFileSync('src/ui/SpawnModal.tsx', 'utf8');
  check('the OG is untouched by the girl and the neutral character beside him: the same body, the same shader and the same poses, number for number, and still who everyone starts as',
    moved.length === 0 && /poseHero\(hero, heroPose\);/.test(kit) && (title.match(/style: '(\w+)'/g) ?? []).every((s) => s === "style: 'boy'") && /style: 'boy'/.test(title), moved.map((k) => `${k} ${now[k]}`).join(', ') || Object.values(now).join(', '));
}

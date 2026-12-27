/**
 * Pongal 2027 (seasons/pongal) and the quick reactions with the three Spider-Men (presence/emotes.ts), played by `npm run verify`
 * (scripts/verify-world.checks.tsx calls both; the Pongal campus's draw calls are counted in its own sweep of the map).
 */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { COPY } from '../src/core/copy/dictionary';
import { oldEmote, newOldEmote } from '../src/core/characters/emotePose';
import { HERO_BONE, createHeroRig, heroGreetHand, poseHero, type HeroPose } from '../src/core/characters/heroRig';
import { livePlayer } from '../src/core/controller/livePlayer';
import { buildWorldPalette } from '../src/core/world/palette';
import { GeoBuilder } from '../src/core/world/geo';
import { crowd } from '../src/core/presence/campusNet';
import { BITS, EMOTE, LiveCrowd, RIDE, packPose, readCard, readEmote, readPose, readSeat, readSnap, type PoseRow } from '../src/core/presence/crowd';
import { cornerOf, inStandoff, steerEmote, standoffsHere } from '../src/core/presence/emoteHere';
import { BAR_EMOTES, EMOTE_GUARD, EMOTE_KINDS, EMOTE_SECONDS, EMOTE_SEEN_GAP, EmoteGuard, POINT, STANDOFF, emoteCode, standoffBearings, standoffPlan, standoffs, type Pointer } from '../src/core/presence/emotes';
import { emoteState, endEmote, greetMove, playerEmote, startEmote } from '../src/core/presence/flair';
import { CARD_FORMATS, CARD_GROUP, CARD_SIZE, cardAspect, cardRig, cardView, standLens, standView, STAND_VIEW } from '../src/core/selfie/postcard';
import { SELFIE, cardLens, outOfPicture, selfieLens } from '../src/core/selfie/selfie';
import { requestedSeason, seasonOn } from '../src/seasons/calendar';
import { AUTO_MODES, readSeasonModes } from '../src/seasons/modes';
import { seasonPlugin } from '../src/seasons/registry';
import { FESTIVE_PAY } from '../src/seasons/festive';
import { PALAN_COUNT, palanAt, pongalDayAt, pongalGold } from '../src/seasons/pongal/days';
import { PONGAL_PARTS, createPongalGeometry } from '../src/seasons/pongal/decor';
import { PONGAL_ZONE, createPongalMeshes } from '../src/seasons/pongal';
import { GROUND, HANGS_TO, KOLAM, POT } from '../src/seasons/pongal/site';
import { CARD_LAYOUT, SHOUT_BOX } from '../src/ui/selfie/postcardCard';

type Check = (name: string, ok: boolean, detail?: string) => void;
const ist = (iso: string): Date => new Date(`${iso}+05:30`);
const FEET = 0.825;

export function pongalChecks(check: Check): void {
  // ---- the four days, by India's clock
  {
    const at: Array<[string, string]> = [
      ['2027-01-13T12:00:00', 'default'], ['2027-01-13T23:59:59', 'default'], ['2027-01-14T00:00:00', 'pongal'], ['2027-01-15T09:00:00', 'pongal'], ['2027-01-16T12:00:00', 'pongal'],
      ['2027-01-17T23:59:59', 'pongal'], ['2027-01-18T00:00:00', 'default'], ['2027-01-18T12:00:00', 'default'],
    ];
    const wrong = at.filter(([t, want]) => seasonOn(ist(t)) !== want).map(([t, want]) => `${t}: ${seasonOn(ist(t))}, not ${want}`);
    check('Pongal comes on by itself in India\'s time: off on Jan 13 to its last second, on from Jan 14 00:00:00 to Jan 17 23:59:59, off again at Jan 18 00:00:00', wrong.length === 0, wrong.join('; '));

    // every half hour from Christmas to the end of January, the campus as it is that moment
    const run: string[] = [];
    for (let t = ist('2026-12-20T00:00:00').getTime(); t < ist('2027-01-31T00:00:00').getTime(); t += 1800e3) {
      const s = seasonOn(new Date(t));
      if (run[run.length - 1] !== s) run.push(s);
    }
    check('the campus runs Christmas, New Year, Pongal by itself, with ordinary days between', run.join(' > ') === 'christmas > newyear > default > pongal > default', run.join(' > '));

    const days = ['14', '15', '16', '17', '20'].map((d) => pongalDayAt(ist(`2027-01-${d}T10:00:00`)));
    check('its four days greet by name in 2027: Bhogi, Thai Pongal, Mattu Pongal, Kaanum Pongal; any other moment has the general greeting', days.join() === 'bhogi,thai,mattu,kaanum,pongal', days.join());

    const plain = ist('2026-12-22T10:00:00');
    const asked = (q: string, preview: boolean, when = plain) => requestedSeason(q, when, AUTO_MODES, preview);
    check('?pongal=1 (and ?season=pongal) show it early on Preview and local pages only; on the live site they change nothing',
      asked('?pongal=1', true) === 'pongal' && asked('?season=pongal', true) === 'pongal' && asked('?pongal=1', false) === 'christmas' && asked('?season=pongal', false) === 'christmas' && asked('?pongal=1', false, ist('2027-01-15T10:00:00')) === 'pongal');

    const on = readSeasonModes({ pongal: 'on' });
    const off = readSeasonModes({ pongal: 'off' });
    const junk = readSeasonModes({ pongal: 'maybe' });
    check('Supabase\'s switch holds Pongal on or off any day, and anything else it may say leaves it to the calendar',
      seasonOn(ist('2027-03-01T10:00:00'), on) === 'pongal' && seasonOn(ist('2027-01-15T10:00:00'), off) === 'default' && seasonOn(ist('2027-01-15T10:00:00'), junk) === 'pongal' && seasonOn(ist('2027-03-01T10:00:00'), junk) === 'default');
  }

  // ---- what is built
  {
    const plugin = seasonPlugin('pongal');
    check('the Pongal season is its own plugin, with its props and its light', plugin.id === 'pongal' && !!plugin.PropsLayer && !!plugin.palettePatch);

    const size = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;
    const [full, fast] = [createPongalGeometry(true), createPongalGeometry(false)];
    const finite = [full, fast].every((g) => (g.attributes.position.array as Float32Array).every(Number.isFinite) && (g.attributes.normal.array as Float32Array).every(Number.isFinite));
    check('Fast draws half of Full\'s Pongal or less, and every corner of it is a number', finite && size(fast) <= size(full) * 0.52, `${size(fast)} of ${size(full)} triangles`);

    const box = (part: string) => {
      const b = new GeoBuilder();
      PONGAL_PARTS[part](b, true);
      const g = b.build();
      g.computeBoundingBox();
      return g.boundingBox!;
    };
    const kolam = box('kolam');
    const hang = box('thoranam');
    const wide = Math.max(kolam.max.x - KOLAM.x, KOLAM.x - kolam.min.x, kolam.max.z - KOLAM.z, KOLAM.z - kolam.min.z);
    check('the kolam lies flat on the bricks for everyone to walk over, the thoranam hangs over every head, and the kolam ends short of the pot',
      kolam.min.y >= GROUND - 0.002 && kolam.max.y < GROUND + 0.02 && wide <= KOLAM.r + 0.12 && hang.min.y >= HANGS_TO && KOLAM.z - KOLAM.r > POT.z - POT.collider.r - 0.4,
      `kolam ${kolam.min.y.toFixed(3)} to ${kolam.max.y.toFixed(3)} high, ${wide.toFixed(2)} out; thoranam from ${hang.min.y.toFixed(2)}`);

    full.computeBoundingSphere();
    const reach = [full, fast].every((g) => {
      const p = g.attributes.position;
      const c = new THREE.Vector3(PONGAL_ZONE.x, PONGAL_ZONE.y, PONGAL_ZONE.z);
      const v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) if (v.fromBufferAttribute(p, i).distanceTo(c) > PONGAL_ZONE.radius) return false;
      return true;
    });
    const meshes = createPongalMeshes(true);
    check('Pongal is two meshes in all (the decor, and one for the steam, flames, foam and petals), inside the zone they are counted by',
      reach && Object.keys(meshes).length === 2 && meshes.decor.name === 'pongal-decor' && meshes.steam.name === 'pongal-steam' && !meshes.steam.castShadow);

    // the gold: the hours of the campus with and without it
    const colour = (hour: number, on: boolean) => {
      const p = buildWorldPalette(`${String(Math.floor(hour)).padStart(2, '0')}:${hour % 1 ? '30' : '00'}`, on ? plugin.palettePatch : undefined);
      return new THREE.Color(p.sunColor);
    };
    const warmth = (c: THREE.Color) => c.r - c.b;
    const mornings = [6.5, 7.5, 8.5, 9.5].every((h) => warmth(colour(h, true)) > warmth(colour(h, false)) + 0.02);
    const noon = colour(13, true).equals(colour(13, false)) && colour(22, true).equals(colour(22, false));
    check('the light turns golden on Pongal mornings (6 to 10) and is the campus\'s own at noon and at night', mornings && noon && pongalGold(8) === 1 && pongalGold(13) === 0 && pongalGold(23) === 0);
  }

  // ---- what it says
  {
    const texts = (['general', 'local'] as const).map((v) => COPY[v].pongal);
    const whole = texts.every((t) => t.palan.length === PALAN_COUNT && new Set(t.palan).size === PALAN_COUNT && t.palan.every((p) => p.length > 8 && p.length <= 110) && (['bhogi', 'thai', 'mattu', 'kaanum', 'pongal'] as const).every((d) => t.greet[d].title && t.greet[d].body.length <= 120));
    const apart = texts[0].palan.every((p, i) => p !== texts[1].palan[i]) && texts[0].greet.thai.body !== texts[1].greet.thai.body;
    const seen = new Set(Array.from({ length: PALAN_COUNT }, (_, n) => palanAt(ist('2027-01-15T09:00:00'), n)));
    check('"Pongalo Pongal!" in both voices: a greeting for each of the four days and ten fortunes, all ten told once before any comes back', whole && apart && seen.size === PALAN_COUNT && texts.every((t) => /Pongalo Pongal/i.test(t.cheer + t.pot)), `${seen.size} fortunes in turn`);
    check('the pot pays its coins once a day, not at every boil', FESTIVE_PAY.pot.paidPerDay === 1 && FESTIVE_PAY.pot.coins > 0 && FESTIVE_PAY.pot.coins <= 20);
  }
}

export function emoteChecks(check: Check): void {
  // ---- the limits: this player's own, and everybody else's
  {
    const mash = new EmoteGuard();
    const went: number[] = [];
    for (let t = 0; t < 60; t += 0.02) if (mash.take(t)) went.push(t);
    const gaps = went.slice(1).map((t, i) => t - went[i]);
    // no window of `per` seconds ever holds more than one burst and the start of the next
    const most = Math.max(...went.map((t) => went.filter((u) => u >= t && u < t + EMOTE_GUARD.per).length));
    const rests = gaps.filter((g) => g >= EMOTE_GUARD.rest - 0.03).length;
    const calm = new EmoteGuard();
    const calmly = Array.from({ length: 12 }, (_, i) => calm.take(i * 3.1)).every(Boolean);
    const early = new EmoteGuard();
    const kept = early.take(0) && !early.take(0.5) && !early.take(1.1) && early.take(EMOTE_GUARD.gap + 0.01) && !early.take(NaN) && early.left(EMOTE_GUARD.gap + 0.01) > 1;
    check(`a reaction may go every ${EMOTE_GUARD.gap} s, five in a row and the bar rests ${EMOTE_GUARD.rest} s: mashing it for a minute gets few through, a calm player never waits`,
      Math.min(...gaps) >= EMOTE_GUARD.gap - 0.03 && rests >= 5 && went.length <= 32 && most <= EMOTE_GUARD.burst + 2 && calmly && kept, `${went.length} of ${60 / 0.02} presses in a minute, ${rests} rests`);

    // a tampered client: another reaction in every message
    const c = new LiveCrowd();
    c.roster([{ id: 'x', card: readCard({ name: 'X' }) }]);
    const p = c.people.get('x')!;
    let starts = 0;
    let last = `${p.emote}:${p.emoteTurn}`;
    for (let f = 0; f < 600; f++) {
      if (f % 6 === 0) c.place('x', packPose(1, 0, 1, 0, false, false, null, null, false, false, -1, false, { code: 1 + ((f / 6) % 6), turn: (f / 6) % 4 }));
      c.step(1 / 60);
      const now = `${p.emote}:${p.emoteTurn}`;
      if (now !== last && p.emote) starts++;
      last = now;
    }
    check(`a client that sends another reaction with every message is still seen to change at most every ${EMOTE_SEEN_GAP} s, and one that never lets go is let go of`,
      starts > 5 && starts <= Math.ceil(10 / EMOTE_SEEN_GAP) + 1 && (() => {
        for (let f = 0; f < 60 * 30; f++) c.step(1 / 60);
        return p.emote === 0 && p.emoteShow.w === 0;
      })(), `${starts} in 10 s of 100 different ones`);
  }

  // ---- the wire: bits an older room and an older client already know how to leave alone
  {
    const row = (code: number, turn: number, o: { hat?: boolean; sit?: boolean; ride?: boolean; sparkler?: boolean; bench?: boolean } = {}): PoseRow =>
      packPose(1, 0, 2, 0.5, o.hat ?? false, o.sit ?? false, null, o.bench ? { bench: 3, slot: 1 } : null, o.ride ?? false, false, -1, o.sparkler ?? false, { code, turn });
    let trips = true;
    for (let code = 1; code <= EMOTE_KINDS.length; code++)
      for (let turn = 0; turn < 4; turn++) {
        const got = readPose(JSON.parse(JSON.stringify(row(code, turn, { hat: true, sparkler: true }))))!;
        const e = readEmote(got[4]);
        // an older client reads a bench only on a sitter, and no selfie: somebody standing
        trips &&= e?.code === code && e.turn === turn && (got[4] & 1) === 1 && (got[4] & BITS) === got[4] && readSeat(got[4]) === null && readSnap(got[4]) === null && (got[4] & 2) === 0;
      }
    const seated = readEmote(row(3, 1, { sit: true, bench: true })[4]) === null && readSeat(row(3, 1, { sit: true, bench: true })[4])?.bench === 3;
    const riding = readEmote(row(3, 1, { ride: true })[4]) === null && (row(3, 1, { ride: true })[4] & RIDE) !== 0;
    const junk = [0, 8, -1, 1.5, NaN].every((code) => readEmote(row(code, 0)[4]) === null) && readEmote(7 * EMOTE + 2) === null;
    check('a reaction travels in the standing player\'s place (no new kind of message, so no room has to change): all seven and their counts come back, a sitter\'s bench and a rider keep theirs, and a client from before sees somebody standing', trips && seated && riding && junk);
  }

  // ---- the standoff: who is in it
  {
    const P = (id: string, x: number, z: number, ago: number): Pointer => ({ id, x, z, ago });
    const ids = (list: Pointer[]) => standoffs(list).map((g) => g.map((p) => p.id).sort().join('')).sort().join(' ');
    const m = (metres: number) => metres / 1.2;
    const pair = ids([P('a', 0, 0, 2), P('b', m(4.9), 0, 0.5)]) === 'ab' && ids([P('a', 0, 0, 2), P('b', m(5.1), 0, 0.5)]) === '' && ids([P('a', 0, 0, 2)]) === '';
    const three = ids([P('a', 0, 0, 2), P('b', 2, 0, 1), P('c', 1, 2, 0)]) === 'abc';
    const chain = ids([P('a', 0, 0, 2), P('b', 3, 0, 1), P('c', 6, 0, 0)]); // the two ends are too far apart: a pair, and one alone
    const late = ids([P('a', 0, 0, STANDOFF.together + 0.5), P('b', 2, 0, 0)]) === '' && ids([P('a', 0, 0, STANDOFF.together + 2), P('b', 2, 0, STANDOFF.together), P('c', 1, 1, 0)]) === 'abc';
    const four = standoffs([P('a', 0, 0, 3), P('b', 1.5, 0, 2), P('c', 0, 1.5, 1), P('d', 1.5, 1.5, 0)]).map((g) => g.length).join() === '3';
    const five = standoffs([P('a', 0, 0, 3), P('b', 1.5, 0, 2), P('c', 0, 1.5, 1), P('d', 2.6, 2.6, 0.5), P('e', 3.4, 3.2, 0)]).map((g) => g.length).join() === '3,2';
    const bad = standoffs([P('a', NaN, 0, 3), P('b', 1, 0, 2)]).length === 0;
    check('two or three who point within 5 m of each other at about the same time are a standoff: 4.9 m is, 5.1 m is not, somebody who starts long after is not, a third may walk in on two, a fourth is left out',
      pair && three && (chain === 'ab' || chain === 'bc') && late && four && five && bad, `pair ${pair}, three ${three}, in a line "${chain}", late ${late}, four ${four}, five ${five}`);

    // the same on every screen: another order in the list, other names (the player's own is `#me` on theirs)
    let same = true;
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 300; k++) {
      const n = 2 + Math.floor(rnd() * 5);
      const list = Array.from({ length: n }, (_, i) => P(String(i), rnd() * 9, rnd() * 9, rnd() * 6));
      const shuffled = [...list].map((p) => ({ ...p, id: `~${p.id}` })).sort(() => rnd() - 0.5);
      same &&= ids(list) === ids(shuffled).replace(/~/g, '');
    }
    check('every screen works out the same groups from the same places, whatever order and names it knows them by', same);

    let worst = 0;
    let shape = true;
    for (let k = 0; k < 400; k++) {
      const n = rnd() < 0.5 ? 2 : 3;
      const from = Array.from({ length: n }, () => ({ x: rnd() * 2.9, z: rnd() * 2.9 }));
      const plan = standoffPlan(from);
      const aimed = new Set<number>();
      plan.spots.forEach((s, i) => {
        worst = Math.max(worst, Math.hypot(s.x - from[i].x, s.z - from[i].z));
        // whoever they are turned to stands exactly ahead of them, one side of the triangle away
        const at = plan.spots.findIndex((o, j) => j !== i && Math.hypot(s.x + Math.sin(s.yaw) * STANDOFF.side - o.x, s.z + Math.cos(s.yaw) * STANDOFF.side - o.z) < 1e-6);
        if (at >= 0) aimed.add(at);
      });
      shape &&= aimed.size === n;
    }
    const heap = standoffPlan([{ x: 1, z: 1 }, { x: 1, z: 1 }, { x: 1, z: 1 }]);
    const heapOk = heap.spots.every((s) => Number.isFinite(s.x + s.z + s.yaw)) && Math.hypot(heap.spots[0].x - heap.spots[1].x, heap.spots[0].z - heap.spots[1].z) > 1;
    check('it is the meme\'s own shape: two face to face, three on an even triangle where each points at the next and everyone is pointed at, a short walk from where they stood', shape && heapOk && worst < STANDOFF.reach, `${worst.toFixed(2)} units at most to a corner`);
  }

  // ---- all of it together on one screen: two friends point, the player points, and it forms
  {
    const was = livePlayer.clone();
    livePlayer.set(40, FEET, 40);
    const place = (id: string, x: number, z: number, on: boolean, turn = 1) => crowd.place(id, packPose(x, 0, z, 0, false, false, null, null, false, false, -1, false, on ? { code: POINT, turn } : null));
    crowd.roster([...[...crowd.people.values()].map(({ id, card }) => ({ id, card })), { id: 'v1', card: readCard({ name: 'One' }) }, { id: 'v2', card: readCard({ name: 'Two' }) }]);
    const lens = { x: 40, z: 47 };
    place('v1', 38.4, 38.6, false);
    place('v2', 41.7, 38.4, false);
    const began = startEmote('point');
    const spam = !startEmote('point') && !startEmote('laugh');
    steerEmote([], lens);
    const alone = standoffsHere.get().length === 0 && greetMove.on && !greetMove.walk;
    const travels = readEmote(packPose(0, 0, 0, 0, false, false, null, null, false, false, -1, false, emoteState())[4])?.code === POINT;
    place('v1', 38.4, 38.6, true);
    place('v2', 41.7, 38.4, true);
    greetMove.on = false;
    steerEmote([], lens);
    const here = standoffsHere.get();
    const formed = here.length === 1 && here[0].mine && here[0].ids.length === 3 && inStandoff('v1') && inStandoff('v2') && greetMove.on && greetMove.walk;
    const mine = here[0]?.plan.spots[here[0].ids.indexOf('#me')];
    const steered = !!mine && Math.hypot(greetMove.x - mine.x, greetMove.z - mine.z) < 1e-9 && greetMove.yaw === mine.yaw;
    // the corners do not move while they walk to them
    const c1 = cornerOf('v1')!;
    place('v1', c1.x, c1.z, true);
    livePlayer.set(greetMove.x, FEET, greetMove.z);
    greetMove.on = false;
    steerEmote([], lens);
    const steady = standoffsHere.get()[0] === here[0] && greetMove.x === mine?.x;
    const held = playerEmote.until - playerEmote.at > EMOTE_SECONDS.point + 3;
    // nobody of the campus in the middle of it, or between it and the lens
    standView.k = 1;
    standView.lens = { x: here[0]?.plan.x ?? 0, z: (here[0]?.plan.z ?? 0) + STAND_VIEW.reach };
    const clear = outOfPicture(standView.x + 0.4, standView.z) && outOfPicture(standView.x, standView.z + 2.6) && !outOfPicture(standView.x - 3, standView.z);
    standView.k = 0;
    // both walk off: it is over, on this screen too
    place('v1', 30, 30, false);
    place('v2', 50, 30, false);
    greetMove.on = false;
    steerEmote([], lens);
    const over = standoffsHere.get().length === 0 && !standView.on && playerEmote.until - performance.now() / 1000 < 1.5;
    endEmote();
    greetMove.on = false;
    steerEmote([], lens);
    const rested = !greetMove.on && emoteState() === null;
    crowd.people.delete('v1');
    crowd.people.delete('v2');
    livePlayer.copy(was);
    check('on one screen: a second press right after the first goes nowhere; two friends who point back make it three, the player is walked to a corner that stays put, turned to the next, and held there; the campus\'s students step out of the way; it is over when they walk off',
      began && spam && alone && travels && formed && steered && steady && held && clear && over && rested,
      `alone ${alone}, travels ${travels}, formed ${formed}, steered ${steered}, steady ${steady}, held ${held}, clear ${clear}, over ${over}, rested ${rested}`);
  }

  // ---- the poses
  {
    const rig = createHeroRig();
    const base: HeroPose = { phase: 0.7, amount: 0, speed: 0, sit: 0, seat: 0, arm: 0, wave: 0, lean: 0, hip: 0, kick: 0, time: 1.3, idle: 2, steady: false };
    const hand = new THREE.Vector3();
    const shoulder = new THREE.Vector3();
    poseHero(rig, { ...base, emote: POINT, emoteW: 1, emoteT: 0.8 });
    heroGreetHand(rig, hand);
    rig.mesh.updateMatrixWorld(true);
    rig.bones[HERO_BONE.armN].getWorldPosition(shoulder);
    const lean = new THREE.Vector3(0, 1, 0).applyQuaternion(rig.bones[HERO_BONE.spine].quaternion).z;
    const level = Math.abs(hand.y - shoulder.y) < 0.08 && hand.z > 0.55 && Math.abs(hand.x) < 0.2;
    // before the arm goes out it goes back: the punch
    poseHero(rig, { ...base, emote: POINT, emoteW: 1, emoteT: 0.1 });
    const cocked = heroGreetHand(rig, new THREE.Vector3()).z < 0.1;
    check('the point is the meme\'s: leaning in, the right arm shot out level and straight ahead after a wind-up, the fingers over half way to the one accused', level && cocked && lean > 0.18 && hand.z > STANDOFF.side * 0.4, `the hand ${hand.z.toFixed(2)} ahead at ${hand.y.toFixed(2)}, the back ${lean.toFixed(2)} forward`);

    const angles = () => rig.bones.flatMap((b) => [...b.quaternion.toArray(), ...b.position.toArray()]);
    let sound = true;
    let low = Infinity;
    const foot = new THREE.Vector3();
    for (const kind of EMOTE_KINDS)
      for (let t = 0; t < EMOTE_SECONDS[kind]; t += 0.07) {
        poseHero(rig, { ...base, emote: emoteCode(kind), emoteW: 1, emoteT: t, wave: kind === 'wave' ? 1 : 0 });
        sound &&= angles().every(Number.isFinite);
        rig.mesh.updateMatrixWorld(true);
        // no foot goes under the ground (the ball of it, in the shin's frame, as the pedals have it)
        for (const bone of [HERO_BONE.shinN, HERO_BONE.shinP]) low = Math.min(low, foot.set(0, 0, 0.06).sub(new THREE.Vector3(0, rig.mesh.skeleton.boneInverses[bone].clone().invert().elements[13], rig.mesh.skeleton.boneInverses[bone].clone().invert().elements[14])).applyMatrix4(rig.bones[bone].matrixWorld).y);
      }
    poseHero(rig, { ...base });
    const plain = angles();
    poseHero(rig, { ...base, emote: POINT, emoteW: 0, emoteT: 1 });
    const untouched = angles().every((v, i) => Math.abs(v - plain[i]) < 1e-9);
    const old = newOldEmote();
    const oldOk = EMOTE_KINDS.every((k) => {
      const o = oldEmote(emoteCode(k), 1, 1, old);
      return !!o && (o.carry > 0 || o.wave > 0 || o.stride !== null) && Math.abs(o.lean) < 0.8;
    }) && oldEmote(0, 1, 1, old) === null;
    check('all seven reactions play through without a bad number or a foot under the bricks, leave the body exactly as it was when they are over, and the old body has its own version of each', sound && low > -0.05 && untouched && oldOk, `lowest foot ${low.toFixed(3)}`);
    rig.dispose();
  }

  // ---- the picture: everybody in it, head to foot, clear of the shout and of the type
  {
    const out: string[] = [];
    const [pos, look, head] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const quat = new THREE.Quaternion();
    const v = new THREE.Vector3();
    for (const n of [2, 3]) {
      const plan = standoffPlan(n === 2 ? [{ x: 0, z: 0 }, { x: 2, z: 0.3 }] : [{ x: 0, z: 0 }, { x: 2, z: 0 }, { x: 1, z: 1.8 }]);
      cardRig.group = { x: plan.x, z: plan.z, bearings: standoffBearings(plan), shout: '' };
      head.set(plan.x, FEET + SELFIE.head, plan.z);
      for (const format of CARD_FORMATS)
        for (const bearing of cardRig.group.bearings)
          for (const step of [0, 0.22, -0.22]) {
            cardLens(pos, look, head, bearing + step, CARD_GROUP.climb[0], CARD_GROUP.reach, format, quat);
            const cam = new THREE.PerspectiveCamera(cardView(format).fov, cardAspect(format), 0.06, 500);
            cam.position.copy(pos);
            cam.quaternion.copy(quat);
            cam.updateMatrixWorld(true);
            const { width, height } = CARD_SIZE[format];
            const px = (x: number, y: number, z: number): [number, number] => {
              v.set(x, y, z).project(cam);
              return [((v.x + 1) / 2) * width, ((1 - v.y) / 2) * height];
            };
            const shout = SHOUT_BOX[format];
            plan.spots.forEach((s, i) => {
              const [tx, ty] = px(s.x, 1.33, s.z);
              const [fx, fy] = px(s.x, 0, s.z);
              if (Math.min(tx, fx) < width * 0.06 || Math.max(tx, fx) > width * 0.94) out.push(`${n} ${format}: ${i} at the side (${tx.toFixed(0)}, ${fx.toFixed(0)})`);
              if (ty < shout.y + shout.h * 0.38 && Math.abs(tx - shout.x) < shout.w * 0.4) out.push(`${n} ${format}: ${i} under the shout (${ty.toFixed(0)})`);
              if (fy > (format === 'story' ? CARD_LAYOUT.story.bottom - 130 : height * 0.99)) out.push(`${n} ${format}: ${i}'s feet at ${fy.toFixed(0)}`);
            });
          }
    }
    cardRig.group = null;
    const boxes = CARD_FORMATS.every((f) => {
      const [l, t, r, b] = CARD_LAYOUT[f].safe;
      const s = SHOUT_BOX[f];
      return s.x - s.w / 2 >= l && s.x + s.w / 2 <= r && s.y - s.h / 2 >= t && s.y + s.h / 2 <= b;
    });
    check('a standoff\'s postcard has everybody in it head to foot, in both shapes and from every side it is taken from, with the shout over their heads and inside a Story\'s safe box', out.length === 0 && boxes, [...new Set(out)].slice(0, 4).join('; ') || (boxes ? '' : 'the shout leaves the safe box'));

    // and live on the screen: a phone on its side, an upright one, a desktop
    const seen: string[] = [];
    for (const [w, h] of [[844, 390], [640, 360], [390, 844], [360, 640], [1440, 900]]) {
      const plan = standoffPlan([{ x: 0, z: 0 }, { x: 2, z: 0 }, { x: 1, z: 1.8 }]);
      const view = standLens(w / h);
      head.set(plan.x, FEET + SELFIE.head, plan.z);
      for (const bearing of standoffBearings(plan)) {
        selfieLens(pos, look, head, bearing, STAND_VIEW.pitch, STAND_VIEW.reach, w / h, quat, view);
        const cam = new THREE.PerspectiveCamera(view.fov, w / h, 0.06, 500);
        cam.position.copy(pos);
        cam.quaternion.copy(quat);
        cam.updateMatrixWorld(true);
        for (const s of plan.spots) {
          const top = v.set(s.x, 1.33, s.z).project(cam).clone();
          const sole = v.set(s.x, 0, s.z).project(cam).clone();
          if (Math.abs(top.x) > 0.95 || top.y > 0.62 || sole.y < -0.97) seen.push(`${w}x${h}: ${top.x.toFixed(2)}, ${top.y.toFixed(2)}, ${sole.y.toFixed(2)}`);
        }
      }
    }
    check('and on the screen the lens comes in on all three, head to foot, with room over them, on a phone held either way and on a desktop', seen.length === 0, seen.slice(0, 3).join('; '));
  }

  // ---- the words, and the places it is wired in
  {
    const said = (['general', 'local'] as const).map((v) => COPY[v].person);
    const labels = said.every((t) => BAR_EMOTES.map((k) => `${t.emotes[k].icon} ${t.emotes[k].label}`).join('|') === '👉 Point|👋 Wave|😂 Laugh|🔥 Hype|🏃 PT Sir!|⚔️ 1v1?');
    const lines = said.every((t) => EMOTE_KINDS.every((k) => t.emotes[k].say.length <= 26) && t.pointed.students.length >= 4 && t.pointed.students.every((s) => s.length <= 30) && t.pointed.sir.length <= 34 && t.standoff.snap.length <= 18);
    const apart = BAR_EMOTES.every((k) => said[0].emotes[k].say !== said[1].emotes[k].say) && said[0].pointed.sir !== said[1].pointed.sir;
    check('the bar\'s six and their words are in the dictionary, short, in both voices; the shout is "IT WAS HIM!" and "NEE DHAAN DA!"', labels && lines && apart && said[0].standoff.shout === 'IT WAS HIM!' && said[1].standoff.shout === 'NEE DHAAN DA!');

    const read = (f: string) => readFileSync(f, 'utf8');
    const app = read('src/App.tsx');
    const layer = read('src/core/presence/LiveLayer.tsx');
    check('?emote=spiderman (the two made-up friends) answers on Preview and local pages only, and such a page never joins the campus channel',
      /isPreviewHost\(\) \? searchParams\.get\('emote'\) : null/.test(app) && /const onCampus = hasArrived && !searchParams\.has\('solo'\) && !emoteDemo;/.test(app) && (app.match(/standInFriends\(/g) ?? []).length === 2 && app.split('if (!hasArrived || !emoteDemo) return;')[1].split('}, [hasArrived, emoteDemo, react, searchParams]);')[0].split('standInFriends(').length === 3);
    check('reactions and a standoff add no draw call: they are poses of bodies already drawn, and the shout, the bubbles and the buttons are HTML',
      [layer, read('src/core/presence/emoteHere.ts'), read('src/core/presence/emoteMates.ts'), read('src/ui/StandoffCallout.tsx'), read('src/ui/SayBar.tsx')].every((s) => !/new THREE\.(Mesh|InstancedMesh|Points|Sprite|Line)|<(mesh|instancedMesh|points|sprite|primitive)\b/.test(s)));
    check('the bubbles over heads are handed their words (drei\'s Html does not know the voice that was chosen)', !/const (Say|Emote)?Bubble[^;]*useCopy/s.test(layer.slice(layer.indexOf('const Bubble'), layer.indexOf('const Bubble') + 200)) && /<Bubble text=\{actLine\(t, mine\.act, ownKind\(\)\)\} \/>/.test(layer) && /<Bubble text=\{actLine\(t, p\.said, p\.mount\)\} \/>/.test(layer));

    // the pad on a phone held sideways: under the chips' column, over Jump, and as wide as Jump's own column
    const css = read('src/index.css');
    const part = css.slice(css.indexOf('/* ---- The quick reactions (ui/SayBar.tsx)'), css.indexOf('/* it is what the moment is for'));
    const pad = /height: clamp\((\d+)px, ([\d.]+)vh, (\d+)px\);/.exec(part);
    const cols = Number(/grid-template-columns: repeat\(2, (\d+)px\)/.exec(part)?.[1]);
    const tall = (h: number) => (pad ? 3 * Math.min(Number(pad[3]), Math.max(Number(pad[1]), (h * Number(pad[2])) / 100)) + 2 * 3 + 2 * 4 + 2 : NaN);
    const fits = [390, 412, 360].every((h) => h - 96 - tall(h) >= 129 && 96 >= 28 + 66);
    check('on a phone held sideways the six are one small pad under the right thumb: over Jump, under the minimap and the top strip, thumb-sized, with nothing blurred behind it',
      fits && cols >= 44 && cols * 2 + 3 + 10 <= 106 && Number(pad?.[1]) >= 36 && !/backdrop-filter/.test(part), `${tall(390).toFixed(0)} px tall at 844x390, ${tall(360).toFixed(0)} at 640x360`);
  }
}

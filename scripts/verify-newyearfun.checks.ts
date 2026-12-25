import { readFileSync } from 'node:fs';
import { COPY } from '../src/core/copy/dictionary';
import { ARREARS, ARREARS_ID, SHREDDER, SLIP_IDS, SLIP_PLACES, SLIP_SETS, advanceArrears, arrearsCaught, arrearsTarget, newArrears, type ArrearsRun } from '../src/core/activities/arrears';
import { arrearRun } from '../src/core/activities/arrearRun';
import { boardActivities, listActivities } from '../src/core/activities/registry';
import { devFlagsOf } from '../src/core/devFlags';
import { PLAYER_MOTION } from '../src/core/controller/motion';
import { isPreviewHost } from '../src/core/net/host';
import { ProxyBlend, mixPalettes } from '../src/core/scene/proxySky';
import { LAST_ACT, NY_CHEERS, NY_CHEER_ACT } from '../src/core/presence/crowd';
import { inLobby } from '../src/core/world/build/mainBlock/lobbyPlan';
import { sharedUniforms } from '../src/core/world/materials';
import { buildWorldPalette } from '../src/core/world/palette';
import { AUTO_MODES } from '../src/seasons/modes';
import { requestedSeason } from '../src/seasons/calendar';
import { xmasFunOn } from '../src/seasons/christmas/fun';
import { CHAI, CHAI_ME, ChaiCheers, cheersShot } from '../src/seasons/newYear/cheers';
import { RESOLUTION_ICON, RESOLUTION_IDS, paperDate, receptionOf } from '../src/seasons/newYear/reception';
import { NY, NyClock, REHEARSAL, nyPhaseAt, nyTarget, readNyFlags } from '../src/seasons/newYear/schedule';
import { WORLD, WORLD_PLACES, nextWorldMark, proxyDim, worldMarkAt, worldMarks, type WorldPlaceId } from '../src/seasons/newYear/world';
import { chipFor, hoursText, lobbyNudge } from '../src/ui/festive/NewYearCountdown';
import { stampBox } from '../src/ui/selfie/xmasStamp';
import type { FunBudget } from './verify-xmasfun.checks';

type Check = (name: string, ok: boolean, detail?: string) => void;
const ist = (iso: string): number => new Date(`${iso}+05:30`).getTime();
const read = (f: string): string => readFileSync(f, 'utf8');
const VOICES = ['general', 'local'] as const;
/** The user's ceilings, tighter than AGENTS.md's 60 */
const CEILING = { Fast: 50, Full: 55 } as const;

export function newYearFunChecks(check: Check, budget: FunBudget, blocked: (x: number, z: number, feet: number) => string | null, walkable: ReadonlyArray<readonly number[]>): void {
  const app = read('src/App.tsx');
  const live = (iso: string) => new NyClock(readNyFlags('', false), ist(iso)).at(ist(iso));

  // ---- the reception: Secret Santa to Dec 29 23:59:59, Tomorrow's Daily from Dec 30 00:00:00
  {
    const at = (ms: number) => receptionOf(xmasFunOn(requestedSeason('', new Date(ms), AUTO_MODES, false), new Date(ms)), nyPhaseAt(ms));
    const turn = ist('2026-12-30T00:00:00');
    const faults: string[] = [];
    for (let s = -900; s < 900; s++) if (at(turn + s * 1000) !== (s < 0 ? 'parcel' : 'daily')) faults.push(`${s} s`);
    const rest = at(ist('2026-12-23T12:00:00')) === null && at(ist('2026-12-24T00:00:00')) === 'parcel' && at(ist('2026-12-31T23:59:59')) === 'daily' && at(ist('2027-01-02T23:59:59')) === 'daily' && at(ist('2027-01-03T00:00:00')) === null;
    check('the reception changes hands at Dec 30 00:00:00 IST to the second: Secret Santa off, Tomorrow\'s Daily on, never both and never neither, and it closes with Jan 2', faults.length === 0 && rest, faults.slice(0, 4).join(', '));
    // whatever is held on, one of them has it
    const both = receptionOf(true, 'eve') === 'daily' && receptionOf(true, 'midnight') === 'daily' && receptionOf(true, 'off') === 'parcel' && receptionOf(false, 'off') === null;
    const wired = app.includes("const desk = receptionOf(funOn, nyOn ? nyPh : 'off');") && app.includes("desk && atDesk && indoors && !seat ? (desk === 'daily' ? 'tomorrow' : 'parcel')") && app.includes("open: desk === 'daily' ? openPress : openDesk") && app.includes('xmasFunOn(activeSeason.id, new Date(serverNow())') && /look\(\);\n    const id = window\.setInterval\(look, 1000\);/.test(app.replace(/\r/g, ''));
    check('one answer decides the desk\'s tag, its button and its tap, by the server\'s clock, even with both seasons switched on: New Year\'s', both && wired);
    const dates = [[ist('2026-12-30T01:00:00'), '2027-01-01'], [ist('2026-12-31T09:00:00'), '2027-01-01'], [ist('2027-01-01T09:00:00'), '2027-01-02'], [ist('2027-01-02T23:00:00'), '2027-01-03'], [ist('2026-07-01T09:00:00'), '2027-01-01']] as const;
    const wrong = dates.filter(([ms, want]) => paperDate(ms, 2027).toISOString().slice(0, 10) !== want).map(([, w]) => w);
    const long: string[] = [];
    for (const v of VOICES) {
      const t = COPY[v].tomorrow;
      for (const id of RESOLUTION_IDS) {
        const p = t.picks[id];
        if (p.pick.length > 34 || p.head('Karthikeyan').length > 72 || !p.head('Karthikeyan').includes('Karthikeyan') || p.body.length > 200 || p.body.length < 60 || p.caption.length > 64) long.push(`${v} ${id}`);
      }
      if (t.page.briefs.length !== 3 || t.desk.length > 34) long.push(`${v} page`);
    }
    const own = RESOLUTION_IDS.filter((id) => COPY.general.tomorrow.picks[id].pick === COPY.local.tomorrow.picks[id].pick);
    check('twelve resolutions, each a headline with the player\'s own name, a story and a caption in both voices, short enough for the page; the paper is dated tomorrow, never before Jan 1', wrong.length === 0 && long.length === 0 && own.length <= 1 && RESOLUTION_IDS.length === 12 && Object.keys(RESOLUTION_ICON).length === 12, [...wrong, ...long, ...own].join(', '));
  }

  // ---- the World Countdown: the marks against the time zone data itself
  {
    const target = nyTarget(ist('2026-12-31T12:00:00'));
    const marks = worldMarks(target);
    const midnightThere = (tz: string, ms: number) => {
      const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(ms).map((x) => [x.type, x.value]));
      return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}` === '2027-01-01 00:00';
    };
    const wrong = marks.filter((m) => m.kind === 'turn' && !midnightThere(WORLD_PLACES.find((p) => p.id === m.place)!.tz, m.zero)).map((m) => m.place);
    const zones = (Intl as unknown as { supportedValuesOf(k: string): string[] }).supportedValuesOf('timeZone');
    const missed = marks.filter((m) => m.kind === 'echo').flatMap((m) => zones.filter((z) => midnightThere(z, m.zero)));
    const spaced = marks.every((m, i) => i === 0 || m.zero - marks[i - 1].zero === (marks[i - 1].zero < target && m.zero > target ? 60 : 30) * 60e3);
    const used = new Set(marks.filter((m) => m.kind === 'turn').map((m) => m.place));
    check('every half hour from Dec 31 15:30 to Jan 1 17:30 IST a clock is counted down, India\'s own midnight left to the real one: each city\'s own time zone reads 00:00 on Jan 1 2027 at its mark, and at an encore no zone on Earth does',
      marks.length === 52 && marks[0].zero === ist('2026-12-31T15:30:00') && marks[51].zero === ist('2027-01-01T17:30:00') && !marks.some((m) => m.zero === target) && wrong.length === 0 && missed.length === 0 && spaced && used.size === WORLD_PLACES.length && zones.length > 300,
      [...wrong, ...missed].join(', ') || `${used.size} places, ${marks.length - used.size} encores, ${zones.length} zones asked`);
    const named: Array<[WorldPlaceId, string]> = [['tokyo', '2026-12-31T20:30:00'], ['singapore', '2026-12-31T21:30:00'], ['dubai', '2027-01-01T01:30:00'], ['london', '2027-01-01T05:30:00'], ['newyork', '2027-01-01T10:30:00'], ['losangeles', '2027-01-01T13:30:00']];
    const off = named.filter(([id, t]) => marks.find((m) => m.place === id && m.kind === 'turn')?.zero !== ist(t)).map(([id]) => id);
    const next = nextWorldMark(ist('2027-01-01T10:15:00'), target)?.place === 'newyork' && nextWorldMark(ist('2026-12-31T10:00:00'), target)?.place === 'kiritimati' && nextWorldMark(ist('2026-12-31T23:45:00'), target)?.place === 'male' && nextWorldMark(ist('2027-01-01T17:30:00'), target) === null;
    check('Tokyo at 8:30 PM, Singapore 9:30 PM, Dubai 1:30 AM, London 5:30 AM, New York 10:30 AM and Los Angeles 1:30 PM, India\'s time', off.length === 0 && next, off.join(', '));

    // one day mark from end to end: dim, ten, show, and the day again
    const faults: string[] = [];
    const zero = ist('2027-01-01T10:30:00');
    let was = 0;
    for (let s = -30; s <= 60; s += 0.25) {
      const now = zero + s * 1000;
      const m = new NyClock(readNyFlags('', false), now).at(now);
      const dim = m.world ? proxyDim(m.world.t) : 0;
      if (s >= -WORLD.ten && s <= WORLD.show && dim !== 1) faults.push(`not dark at ${s}`);
      if ((s <= -WORLD.dim || s >= WORLD.show + WORLD.back) && dim !== 0) faults.push(`not day at ${s}`);
      if (Math.abs(dim - was) > 0.075) faults.push(`a jump at ${s}`);
      if ((m.show !== null) !== (s >= 0 && s < WORLD.show)) faults.push(`show at ${s}`);
      if (m.phase !== 'day1') faults.push(`phase at ${s}`);
      was = dim;
    }
    const night = live('2026-12-31T23:59:50').world === null && live('2027-01-01T00:00:10').world === null && worldMarkAt(ist('2026-12-31T15:00:00'), target) === null && live('2027-01-02T10:30:10').world === null && live('2026-12-30T21:30:05').world === null;
    check('by day the sky dims in 7 seconds before the ten, stays night through the ten and the 40 seconds of fireworks, and is day again 8 seconds later, without a jump; India\'s midnight and the other days are left alone', faults.length === 0 && night, faults.slice(0, 4).join('; '));

    // the light itself: every hour's palette comes back exactly
    const wake = sharedUniforms.uWindowWake.value;
    const bad: string[] = [];
    for (const hour of ['06:00', '10:30', '12:30', '15:30', '17:30']) {
      const base = buildWorldPalette(hour);
      sharedUniforms.uWindowWake.value = base.windowWake;
      const b = new ProxyBlend(base);
      let last = base;
      let steps = 0;
      const run = (from: number, to: number) => {
        for (let k = 0; k <= 200; k++) {
          const p = b.step(from + ((to - from) * k) / 200);
          if (!p) continue;
          steps++;
          if (Math.abs(p.nightFactor - last.nightFactor) > 0.03 || Math.abs(p.sunIntensity - last.sunIntensity) > 0.12 || p.sunPosition !== base.sunPosition) bad.push(`${hour}: a jump`);
          last = p;
        }
      };
      run(0, 1);
      const dark = last.nightFactor > 0.95 && last.sunIntensity < 0.8 && last.lampBulbIntensity > 2 && b.step(1) === null;
      run(1, 0);
      if (!dark || JSON.stringify(last) !== JSON.stringify(base) || b.on || steps < 300) bad.push(`${hour}: dark ${dark}, back ${JSON.stringify(last) === JSON.stringify(base)}`);
    }
    sharedUniforms.uWindowWake.value = wake;
    const evening = new ProxyBlend(buildWorldPalette('21:00'));
    const same = mixPalettes(buildWorldPalette('12:00'), buildWorldPalette('21:00'), 0);
    const world = read('src/core/world/CampusWorld.tsx');
    const look = read('src/core/scene/Lookdev.tsx');
    check('the daytime sky goes through a quick sunset to night and the hour\'s own light comes back exactly, the sun and its shadows where they were; a night sky is left as it is, and no shadow map is redrawn for it',
      bad.length === 0 && evening.step(1) === null && same.skyTop === buildWorldPalette('12:00').skyTop && world.includes('proxy.step(hibernate === null ? proxySky.want : 0)') && !/needsUpdate|shadow/.test(look.slice(look.indexOf('dimmed.current !== proxySky.version'), look.indexOf('const { x, z } = pin'))) && app.includes('!proxySky.live && setWindowWake('), bad.slice(0, 3).join('; '));
  }

  // ---- the rehearsal, the stamp, the chip, the nudge
  {
    const quiet = ist('2027-01-01T10:05:00');
    const clock = new NyClock(readNyFlags('', false), quiet);
    const free = clock.canRehearse(clock.at(quiet));
    const near = ['2027-01-01T10:29:00', '2027-01-01T10:30:20', '2026-12-31T23:58:40', '2026-12-31T23:59:30', '2027-01-01T00:01:00', '2026-12-30T20:14:00', '2026-12-29T12:00:00'].filter((t) => clock.canRehearse(new NyClock(readNyFlags('', false), ist(t)).at(ist(t))));
    clock.rehearsal = quiet + REHEARSAL.lead * 1000;
    const [ten, show, gone] = [15, 25, 80].map((s) => clock.at(quiet + s * 1000));
    const run = ten.world?.kind === 'rehearsal' && Math.round(ten.world.t) === -5 && ten.show === null && show.show?.seconds === NY.show && show.world?.kind === 'rehearsal' && gone.world === null && gone.show === null;
    const wide = new NyClock(readNyFlags('', false), ist('2026-12-30T14:00:00'));
    check('PT Sir\'s rehearsal: any quiet moment of the four days, never within 80 seconds of a real show or countdown, 20 seconds from the asking to the fireworks, and then the day goes on', free && near.length === 0 && run && wide.canRehearse(wide.at(ist('2026-12-30T14:00:00'))), near.join(', '));

    const stamp = (t: string, q = '', preview = false) => new NyClock(readNyFlags(q, preview), ist(t)).at(ist(t)).stamp > 0;
    const given = !stamp('2026-12-31T23:59:59') && stamp('2027-01-01T00:00:00') && stamp('2027-01-01T00:09:59') && !stamp('2027-01-01T00:10:00') && !stamp('2027-01-02T00:05:00') && !stamp('2026-12-31T00:05:00');
    const flag = stamp('2026-07-01T12:00:00', '?midnight=1', true) && !stamp('2026-12-31T12:00:00', '?midnight=1', false);
    const box = [stampBox('story', false), stampBox('wide', false)].every((b) => b.w > 200);
    const words = VOICES.every((v) => { const s = COPY[v].world.stamp; return s.top.length <= 12 && s.mid.length <= 12 && s.bottom(2027).includes('2027'); });
    check('"I was here at midnight" is given on postcards from 00:00:00 to 00:09:59 on Jan 1 and at no other minute of the year; ?midnight=1 shows it on Preview only', given && flag && box && words && app.includes('nyOn && nyMoment().stamp > 0 ? { stamp:'));

    const chips = chipFor(live('2027-01-01T00:05:00'))?.kind === 'stamp' && chipFor(live('2027-01-01T10:20:00'))?.kind === 'world' && chipFor(live('2027-01-01T10:10:00')) === null && chipFor(live('2026-12-31T23:10:00'))?.kind === 'count' && chipFor(live('2026-12-31T21:20:00'))?.kind === 'world' && chipFor(live('2026-12-31T21:05:00'))?.kind === 'show' && chipFor(live('2026-12-30T21:20:00'))?.kind === 'show' && chipFor(live('2027-01-01T10:30:10')) === null;
    const nudge = !lobbyNudge(live('2026-12-31T23:54:59')) && lobbyNudge(live('2026-12-31T23:55:00')) && lobbyNudge(live('2026-12-31T23:59:59')) && lobbyNudge(live('2027-01-01T00:01:00')) && !lobbyNudge(live('2027-01-01T00:03:00')) && !lobbyNudge(live('2026-12-30T23:56:00'));
    const css = read('src/index.css');
    const mini = /\.ny-mini \{[^}]*top: calc\(var\(--strip-clear\)[^}]*pointer-events: none;/.test(css.replace(/\r/g, ''));
    const src = read('src/ui/festive/NewYearCountdown.tsx');
    check('from 23:55 to the end of the grand show whoever is in the lobby is offered the way out to the courtyard, and may stay; the chip tells the countdown, the stamp, the next city or the next show, one at a time', chips && nudge && src.includes('const nudge = indoors && onOutside && !staying') && app.includes('onOutside={goOutside}') && hoursText(8.5 * 3600) === '8 h 30 min' && hoursText(7200) === '2 h');
    check('midnight is counted down everywhere: in the classroom, Bench Dodge, a match or a window too, small, under the status strip, and a tap goes through it', mini && app.includes('{nyOn && !titleOn && <NewYearCountdown hidden={hudHidden || selfieMode} full={roaming && !asleep}') && src.includes('if (!full)') && src.slice(src.indexOf('if (!full)'), src.indexOf('const nudge =')).split('<button').length === 1);
    const lost: string[] = [];
    for (const v of VOICES) {
      const t = COPY[v].world;
      for (const { id } of WORLD_PLACES) {
        if (!t.places[id] || t.places[id].length > 16) lost.push(`${v} ${id}`);
        if (t.chip(t.places[id], 15, 2027, false).length > 40 || (t.lines[id] ?? '').length > 76) lost.push(`${v} ${id} long`);
      }
      for (const id of ['tokyo', 'singapore', 'dubai', 'london', 'newyork', 'losangeles'] as const) if (!t.lines[id]) lost.push(`${v} ${id} line`);
    }
    check('every place has its name and the famous ones a line, in both voices, short enough for the chip', lost.length === 0, lost.slice(0, 5).join(', '));
  }

  // ---- Chai Cheers
  {
    const c = new ChaiCheers();
    const one = c.raise('a', 0, 7, 10);
    const two = c.raise('b', 1.5, 7, 12);
    const again = c.raise('b', 1.5, 7, 13);
    const three = c.raise(CHAI_ME, 0.6, 8, 15);
    const met = one === null && two === null && again === null && three?.glasses.length === 3 && three.empty === 0 && Math.abs(three.x - 0.7) < 0.01 && Math.abs(three.z - 22 / 3) < 0.01;
    const early = c.raise('a', 0, 7, 16) === null && c.raise('b', 1, 7, 17) === null && c.raise(CHAI_ME, 1, 7, 18) === null;
    const apart = new ChaiCheers();
    const far = apart.raise('a', 0, 0, 1) === null && apart.raise('b', 9, 0, 2) === null && apart.raise(CHAI_ME, 4.4, 0, 3)?.glasses.length === undefined;
    const slow = new ChaiCheers();
    const late = slow.raise('a', 0, 0, 1) === null && slow.raise('b', 1, 0, 5) === null && slow.raise(CHAI_ME, 1, 1, 9.5) === null;
    const solo = new ChaiCheers();
    solo.raise(CHAI_ME, 2, 3, 100);
    const waits = solo.fill(100 + CHAI.join - 0.1) === null;
    const alone = solo.fill(100 + CHAI.join);
    solo.raise(CHAI_ME, 2, 3, 104);
    const rests = solo.fill(108) === null;
    const others = new ChaiCheers();
    others.raise('a', 0, 0, 1);
    const theirs = others.fill(20) === null;
    // the same cheers heard on another screen, in another order of arrival, clink over the same place
    const [s1, s2] = [new ChaiCheers(), new ChaiCheers()];
    const seen = [['p', 0, 0], ['q', 2, 1], ['r', 1, 2]] as const;
    const a = seen.map(([id, x, z], i) => s1.raise(id, x, z, i)).at(-1)!;
    const b = [seen[2], seen[0], seen[1]].map(([id, x, z], i) => s2.raise(id, x, z, i)).at(-1)!;
    check('three different players who cheer near each other within 8 seconds clink once, over their middle, the same on every screen; two, too far, too slow or one tapping twice do not', met && early && !!far && late && Math.hypot(a.x - b.x, a.z - b.z) < 1e-9);
    check('alone, a student and Biscuit fill the glasses after 3 seconds, no oftener than every 12, and never for somebody else', waits && alone?.empty === 2 && alone.glasses.length === 1 && rests && theirs);
    // the postcard: whoever was in it is inside a Story's frame, wherever they stood, and the player's back is never its middle
    const shots: string[] = [];
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 300; k++) {
      const yaw = rnd() * 6.28;
      const spots = [{ x: 0, z: 0 }];
      for (let i = 0; i < k % 3; i++) {
        const [a, d] = [rnd() * 6.28, 0.8 + rnd() * 1.6];
        spots.push({ x: Math.sin(a) * d, z: Math.cos(a) * d });
      }
      const g = cheersShot(spots, yaw);
      const [s, c] = [Math.sin(g.bearings[0]), Math.cos(g.bearings[0])];
      const out = spots.some((p) => Math.abs((p.x - g.x) * c - (p.z - g.z) * s) / Math.max(0.1, g.reach - ((p.x - g.x) * s + (p.z - g.z) * c)) > Math.tan(Math.PI / 6) * (9 / 16));
      if (out || g.reach > 6.6 || g.bearings.length !== 3) shots.push(`${k}: reach ${g.reach.toFixed(1)}`);
      if (k % 3 === 0 && Math.cos(g.bearings[0] - yaw) < 0.99) shots.push(`${k}: from behind`);
    }
    check('the clink\'s group postcard has everybody inside a Story\'s frame wherever they stood, and a lone player from the front', shots.length === 0, shots.slice(0, 4).join('; '));
    const layer = read('src/seasons/newYear/NewYearLayer.tsx');
    check('the cheers are the acts the live channel already carries, and the great rocket flies in the rockets\' own slots: no new message, mesh or uniform', NY_CHEER_ACT + NY_CHEERS - 1 === LAST_ACT && layer.includes("kind === 'mega'") && layer.includes('NY_POOLS.shell.full + pools.rocket.claim(') && layer.includes('newYear.cheered(p.id, p.x, p.z)'));
  }

  // ---- Arrear Clearance
  {
    const faults: string[] = [];
    for (const [id, [x, z]] of Object.entries(SLIP_PLACES)) {
      const near = walkable.reduce((d, w) => Math.min(d, Math.hypot(w[0] - x, w[1] - z)), Infinity);
      const floor = walkable.find((w) => Math.hypot(w[0] - x, w[1] - z) < 0.7)?.[2] ?? 0;
      if (near > 0.7) faults.push(`${id} ${near.toFixed(1)} from open ground`);
      const hit = blocked(x, z, floor);
      if (hit) faults.push(`${id} in ${hit}`);
    }
    const sets = SLIP_SETS.every((s) => new Set(s).size === ARREARS.slips) && new Set(SLIP_SETS.map((s) => [...s].sort().join())).size === SLIP_SETS.length && SLIP_SETS.length >= 3;
    // the shortest way round each set and back to the desk, a third longer than the crow flies
    const perms = (l: readonly string[]): string[][] => (l.length < 2 ? [[...l]] : l.flatMap((x, i) => perms([...l.slice(0, i), ...l.slice(i + 1)]).map((r) => [x, ...r])));
    const times = SLIP_SETS.map((s) => Math.min(...perms(s).map((o) => {
      let [x, z, d] = [SHREDDER.x, SHREDDER.z, 0];
      for (const id of o) {
        const [nx, nz] = SLIP_PLACES[id as keyof typeof SLIP_PLACES];
        d += Math.hypot(nx - x, nz - z);
        [x, z] = [nx, nz];
      }
      return (d + Math.hypot(SHREDDER.x - x, SHREDDER.z - z)) * 1.35;
    })) / PLAYER_MOTION.run);
    check('the ten places a slip can lie are open ground people can walk to, the shredder is inside the lobby, and every set can be run in well under the five minutes', faults.length === 0 && sets && inLobby(SHREDDER.x, SHREDDER.y + 0.9, SHREDDER.z) && times.every((t) => t > 12 && t < ARREARS.seconds * 0.4), faults.join('; ') || times.map((t) => `${t.toFixed(0)} s`).join(', '));

    const FAR = { x: 400, z: 400 };
    const pick = (r: ArrearsRun, i: number) => advanceArrears(r, 0.02, r.slips[i]);
    const r = newArrears(0, () => 0.4);
    const kinds = new Set(r.slips.map((s) => s.id)).size === 5 && r.slips.every((s) => SLIP_IDS.includes(s.id));
    const soon = advanceArrears(r, 0.02, SHREDDER) === null && r.phase === 'hunt';
    const order = [3, 0, 4, 1].every((i) => { const n = pick(r, i); return n?.type === 'slip' && n.i === i; }) && r.phase === 'hunt' && pick(r, 3) === null;
    const nearest = arrearsTarget(r, FAR) === r.slips[2];
    const last = pick(r, 2)?.type === 'slip' && r.phase === ('shred' as ArrearsRun['phase']) && arrearsTarget(r, FAR) === SHREDDER;
    const back = arrearsCaught(r);
    const lostOne = back === 2 && r.phase === ('hunt' as ArrearsRun['phase']) && r.held.length === 4 && r.caught === 1 && advanceArrears(r, 0.02, SHREDDER) === null;
    pick(r, 2);
    const won = advanceArrears(r, 0.02, SHREDDER)?.type === 'won' && r.phase === ('won' as ArrearsRun['phase']) && advanceArrears(r, 1, SHREDDER) === null && arrearsCaught(r) === null && r.caught === 1;
    const empty = newArrears(1);
    const advice = arrearsCaught(empty) === null && empty.elapsed === ARREARS.advice;
    const slow = newArrears(2);
    let end = null as ReturnType<typeof advanceArrears>;
    for (let i = 0; i < ARREARS.seconds + 2 && !end; i++) end = advanceArrears(slow, 1, FAR);
    check('five different slips in any order, the shredder only answers with all five, PT Sir puts the last one back (or takes ten seconds), shredding them in the lobby wins, and five minutes end it',
      kinds && soon && order && nearest && last && lostOne && won && advice && end?.type === 'lost' && slow.reason === 'time', `${[kinds, soon, order, nearest, last, lostOne, won, advice].map(Number).join('')}`);
    const board = !boardActivities(undefined, false).some((a) => a.id === ARREARS_ID) && boardActivities(undefined, true).some((a) => a.id === ARREARS_ID) && listActivities().includes(arrearRun);
    const sir = app.includes("cutOn || (session && !arrearsOn) || seat || onSleigh ? 'busy'") && app.includes('eligible = arrearsOn || ptEligible(') && app.includes("if (sessionRef.current?.plugin.id !== ARREARS_ID) ptCooldown('escape');");
    check('it is on the Campus Board and at the reception only while New Year is on, pays once a day, and PT Sir is on his rounds through it without his lap, his cooldown or a mark on the conduct', board && sir && arrearRun.reward?.paidPerDay === 1 && app.includes("open('nodues')") && app.includes("arrearsOn ? 'rounds' :") && app.includes('{roaming && !arrearsOn && (indoors ? wingHere : atMainBlock)'));
    const words = VOICES.flatMap((v) => SLIP_IDS.filter((id) => COPY[v].arrears.slips[id].name.length > 30 || COPY[v].arrears.slips[id].line.length > 76).map((id) => `${v} ${id}`));
    check('the certificate says it is a game\'s, in both voices, and every slip has its joke', words.length === 0 && /game/.test(COPY.general.arrears.certificate.small) && /game/i.test(COPY.local.arrears.certificate.small) && COPY.general.arrears.certificate.title(2026) === 'No Dues 2026', words.join(', '));
  }

  // ---- the live site: no test link stages anything
  {
    const site = isPreviewHost('mvit-world.pages.dev');
    const hosts = ['feat-newyear.mvit-world.pages.dev', 'preview.mvit-world.pages.dev', 'localhost'].every((h) => isPreviewHost(h));
    const count = (re: RegExp) => (app.match(re) ?? []).length;
    const gates: string[] = [];
    if (count(/searchParams\.(get|has)\('autospawn'\)/g) !== 1 || !app.includes("useMemo(() => isPreviewHost() && searchParams.has('autospawn'), [searchParams])")) gates.push('autospawn');
    if (count(/searchParams\.(get|has)\('seat'\)/g) !== 1 || !app.includes("isPreviewHost() ? SEATS.find((b) => b.id === searchParams.get('seat')) : undefined")) gates.push('seat');
    if (count(/searchParams\.(get|has)\('play'\)/g) !== 1 || !app.includes("const play = isPreviewHost() ? searchParams.get('play') : null;") || !app.includes("if (play === 'arrears')") || devFlagsOf('?play=hall', site).hall) gates.push('play');
    if (count(/searchParams\.(get|has)\('time'\)/g) !== 1 || !app.includes("cineTime ?? (isPreviewHost() ? searchParams.get('time') : null)")) gates.push('time');
    if (!readFileSync('src/seasons/christmas/SleighLayer.tsx', 'utf8').includes("const search = typeof window !== 'undefined' && isPreviewHost() ? window.location.search : '';")) gates.push('sleigh');
    if (!/start=\{isPreviewHost\(\) \? \(RESOLUTION_IDS/.test(app)) gates.push('the new ones');
    const days: Array<[string, string]> = [['2026-07-01T10:00:00', 'default'], ['2026-12-25T10:00:00', 'christmas'], ['2026-12-30T00:00:00', 'newyear'], ['2026-12-31T23:59:59', 'newyear'], ['2027-01-15T10:00:00', 'pongal']];
    const links = ['default', 'christmas', 'newyear', 'pongal'].map((s) => `?season=${s}`).concat(['?sleigh=1', '?sleigh=soon', '?pongal=1', '?world=tokyo', '?midnight=1', '?nycountdown=300', '?season=christmas&newyear=0']);
    const moved = days.flatMap(([t, own]) => links.filter((q) => requestedSeason(q, new Date(ist(t)), AUTO_MODES, site) !== own).map((q) => `${q} on ${t}`));
    const works = requestedSeason('?season=christmas', new Date(ist('2026-07-01T10:00:00')), AUTO_MODES, true) === 'christmas' && requestedSeason('?season=default', new Date(ist('2026-12-31T10:00:00')), AUTO_MODES, true) === 'default' && requestedSeason('?world=tokyo', new Date(ist('2026-07-01T10:00:00')), AUTO_MODES, true) === 'newyear';
    const quiet = JSON.stringify(readNyFlags('?newyear=1&world=tokyo&worldat=5&midnight=1&nycountdown=300', site)) === JSON.stringify(readNyFlags('', site));
    check('on the live site ?autospawn, ?seat=, ?play=, ?time=, ?sleigh= and every ?season= (Christmas and default too) do nothing on any day, nor do the new test links; on Preview and local hosts they work', !site && hosts && gates.length === 0 && moved.length === 0 && works && quiet, [...gates, ...moved.slice(0, 4)].join(', '));
    const staged = readNyFlags('?world=TOKYO&worldat=-5', true);
    const held = new NyClock(staged, 1e12).at(1e12 + 50_000);
    const loop = new NyClock(readNyFlags('?world=rehearsal', true), 1e12);
    const later = new NyClock(readNyFlags('?nycountdown=300', true), 1e12).at(1e12);
    check('?world=<city> plays that countdown 30 seconds after arrival and every 90, &worldat=S holds it there, ?nycountdown=300 starts at 23:55', held.world?.place === 'tokyo' && held.world.t === -5 && held.preview && loop.at(1e12 + 35_000).world?.kind === 'rehearsal' && loop.at(1e12 + 5000).world === null && Math.round(later.secondsLeft) === 300 && lobbyNudge(later));
  }

  // ---- what it costs
  {
    const over: string[] = [];
    for (const tier of ['Fast', 'Full'] as const) {
      const [out, inside] = [budget.outdoors[tier].newYear, budget.lobby[tier]];
      if (!(out > 0 && out <= CEILING[tier])) over.push(`${tier} outside ${out}`);
      if (!(inside > 0 && inside <= CEILING[tier])) over.push(`${tier} lobby ${inside}`);
    }
    check('New Year keeps the ceilings of 50 draw calls on Fast and 55 on Full, outside and inside the lobby, at worst: a shadow redraw, PT Sir, Biscuit, the rings and the other players all counted', over.length === 0,
      over.join('; ') || `outside ${budget.outdoors.Fast.newYear}/${budget.outdoors.Full.newYear}, lobby ${budget.lobby.Fast}/${budget.lobby.Full} (Fast/Full)`);
    const files = ['src/seasons/newYear/world.ts', 'src/seasons/newYear/cheers.ts', 'src/seasons/newYear/reception.ts', 'src/core/activities/arrears.ts', 'src/ui/festive/TomorrowWindow.tsx', 'src/ui/festive/NoDuesWindow.tsx', 'src/ui/festive/CheersMoment.tsx', 'src/ui/festive/CardPreview.tsx', 'src/ui/festive/nyCards.ts', 'src/ui/festive/NewYearCountdown.tsx'];
    const drawn = files.filter((f) => /from 'three'|@react-three|<mesh|new THREE/.test(read(f)));
    const net = [...files, 'src/core/activities/arrearRun.tsx', 'src/core/scene/proxySky.ts'].filter((f) => /fetch\(|WebSocket|sendBeacon|XMLHttpRequest|https?:\/\//.test(read(f)));
    const run = read('src/core/activities/arrearRun.tsx');
    // its rings stand in for the campus's own, which step aside while an activity runs
    const swap = (run.match(/createPlayableMesh\(/g) ?? []).length === 1 && (run.match(/<primitive/g) ?? []).length === 1 && !/new THREE\.(Mesh|InstancedMesh|Points)/.test(run) && /<PlayableLayer list=\{rings\} hidden=\{[^}]*session !== null/.test(app);
    const css = read('src/index.css');
    const mine = css.slice(css.indexOf('/* the World Countdown (seasons'), css.indexOf('/* The live count in the top status strip'));
    check('the four activities add no draw call and no request: HTML, canvas and the light\'s own uniforms; the slips\' rings take the place of the campus\'s; no backdrop-filter', drawn.length === 0 && net.length === 0 && swap && mine.length > 3000 && !/backdrop-filter/.test(mine), [...drawn, ...net, swap ? '' : 'rings'].filter(Boolean).join(', '));
  }
}

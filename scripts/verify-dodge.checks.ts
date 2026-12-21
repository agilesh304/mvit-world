/**
 * Last Bench Dodge 1v1 (Throw vs Dodge) and its global scorecard: played by `npm run verify` (scripts/verify-world.checks.tsx calls this).
 * Pure rules, the link between two screens (a fake one with latency), the invites through the campus room and PeerJS, the leave with no
 * bot, the windows' layout, and the board's endpoints with a fake Supabase.
 */
import { readFileSync } from 'node:fs';
import { createStore } from '../src/core/activities/store';
import { DODGE, MOVE, hitPoses, newDodge, perfectWant, safePoses, stepDodge } from '../src/core/classroom/rules';
import {
  DUEL_DODGE,
  DUEL_KINDS,
  DUEL_LANES,
  dodgerOf,
  duelPose,
  duelResult,
  duelThrow,
  duelTotal,
  flightOf,
  newDuelDodge,
  stepDuel,
  throwBlock,
  throwerOf,
  type DuelSide,
} from '../src/core/classroom/duelDodge';
import { DUEL_LEFT_MS, RESULT_BACK_MS, createDodgeDuel, packSnap, readDodgeMsg } from '../src/core/classroom/dodgeDuelNet';
import type { DuelLink, LinkStatus } from '../src/core/duel/duelLink';
import { DUEL_GAMES, readDuel } from '../src/core/duel/wire';
import { createDuels, type DuelIO } from '../src/core/duel/duel';
import { readCard, type LiveCard, type LivePerson } from '../src/core/presence/crowd';
import { RoomCore, ROOM_LIMITS, type RoomPort } from '../src/core/room/roomCore';
import { BOARD, MIN_GAP, boardName, checkRun, maxScoreFor } from '../src/server/boardRules';
import { boardTopReply } from '../functions/api/board/top';
import { boardSubmitReply } from '../functions/api/board/submit';
import { boardRowsOf } from '../src/core/data/board';
import { COPY } from '../src/core/copy/dictionary';
import type { Pose } from '../src/core/classroom/classroomLayout';

type Check = (name: string, ok: boolean, detail?: string) => void;

/** Two ends of a duel link, `ms` apart each way, on a clock the test moves */
function linkPair(ms: number) {
  let t = 0;
  const queue: Array<{ at: number; to: 0 | 1; msg: unknown }> = [];
  const make = (me: 0 | 1): DuelLink => {
    const status = createStore<LinkStatus>('connecting');
    const link: DuelLink = {
      status,
      send: (msg) => {
        if (status.get() === 'open') queue.push({ at: t + ms, to: me === 0 ? 1 : 0, msg: JSON.parse(JSON.stringify(msg)) });
      },
      onMessage: () => {},
      close: () => {
        if (status.get() === 'closed') return;
        if (status.get() === 'open') queue.push({ at: t + ms, to: me === 0 ? 1 : 0, msg: { t: 'bye' } });
        status.set('closed');
      },
    };
    return link;
  };
  const ends = [make(0), make(1)] as const;
  return {
    ends,
    open: () => ends.forEach((e) => e.status.set('open')),
    /** moves the clock on, delivering what has arrived (a bye closes the other end, as duelLink.ts does) */
    run(dtMs: number) {
      t += dtMs;
      for (let i = 0; i < queue.length; ) {
        const q = queue[i];
        if (q.at > t) {
          i++;
          continue;
        }
        queue.splice(i, 1);
        const end = ends[q.to];
        if (end.status.get() !== 'open') continue;
        if ((q.msg as { t?: string }).t === 'bye') end.close();
        else end.onMessage(q.msg);
      }
    },
    now: () => t,
  };
}

const side = (o: Partial<DuelSide>): DuelSide => ({ dodges: 0, hits: 0, close: 0, lost: 0, survived: false, ...o });

export async function dodgeDuelChecks(check: Check): Promise<void> {
  // ---- 1. The two halves: side 0 throws, then the roles swap by themselves; the clock, the intro and the swap
  {
    const faults: string[] = [];
    const s = newDuelDodge(42);
    const seen: string[] = [];
    let t = 0;
    while (s.phase !== 'over' && t < 120) {
      // the dodger moves to a safe pose as each wind-up shows, so both halves run their whole clock
      const next = s.throws.filter((x) => x.state === 'coming').sort((x, y) => x.impact - y.impact)[0];
      const cur = s.poses[s.poses.length - 1].pose;
      if (next && !safePoses([next]).includes(cur)) duelPose(s, dodgerOf(s.half), safePoses([next]).includes('up') ? 'up' : safePoses([next])[0]);
      for (const e of stepDuel(s, 1 / 30)) if (e.type === 'phase') seen.push(`${e.phase}${e.half}`);
      t += 1 / 30;
      if (s.phase === 'play' && throwerOf(s.half) !== s.half) faults.push('thrower');
    }
    if (seen.join() !== 'play0,swap0,play1,over1') faults.push(`phases ${seen.join()}`);
    if (throwerOf(0) !== 0 || dodgerOf(0) !== 1 || throwerOf(1) !== 1 || dodgerOf(1) !== 0) faults.push('roles');
    const total = DUEL_DODGE.intro + 2 * DUEL_DODGE.half + DUEL_DODGE.swap;
    if (t < total || t > total + 1) faults.push(`length ${t.toFixed(1)} s`);
    // an idle thrower: the lecturer throws by himself, which scores the thrower nothing
    if (s.sides[0].hits !== 0 || s.sides[1].hits !== 0) faults.push(`auto throws scored ${s.sides[0].hits}/${s.sides[1].hits}`);
    if (s.sides[0].dodges === 0 || s.sides[1].dodges === 0) faults.push('no automatic throws');
    if (!s.sides[0].survived || !s.sides[1].survived) faults.push('a perfect dodger did not survive');
    check('Bench Dodge duel: intro, Half 1 (the one who invited throws, the other dodges), the swap, Half 2 with the roles reversed, the end; an idle thrower gets automatic throws that score nothing for them',
      faults.length === 0, faults.join('; ') || `${seen.join(' → ')} in ${t.toFixed(1)} s`);
  }

  // ---- 2. Throws within the room's rules: the thrower only, one at a time, landings apart, inside the clock, every one fair to see
  {
    const faults: string[] = [];
    const s = newDuelDodge(7);
    while (s.phase !== 'play') stepDuel(s, 0.05);
    if (throwBlock(s, 1, 'lob', 0) !== 'side') faults.push('the dodger threw');
    const a = duelThrow(s, 0, 'straight', 'left', 1);
    if (!a) faults.push('first throw refused');
    if (throwBlock(s, 0, 'lob', 0) !== 'busy') faults.push('two throws in one wind-up');
    s.time = s.busyUntil;
    // a duster flies slower than the straight's quickest: it would land too soon after only if the gap rule failed
    const tooSoon = DUEL_KINDS.find((k) => throwBlock(s, 0, k, 1) === 'desk');
    s.time = s.halfAt + DUEL_DODGE.half - 0.3;
    s.busyUntil = 0;
    if (throwBlock(s, 0, 'lob', 0) !== 'late') faults.push('a throw past the bell');
    // fairness: wind-up plus flight is never shorter than a reaction and the longest move (rules.ts' own promise)
    const need = DODGE.react + MOVE.across + DODGE.margin;
    for (const k of DUEL_KINDS) for (const w of [0, 0.5, 1]) if (DUEL_DODGE.windup + flightOf(k, w) < need) faults.push(`${k}@${w} shows ${(DUEL_DODGE.windup + flightOf(k, w)).toFixed(2)} s`);
    // every single throw leaves a safe pose
    for (const k of DUEL_KINDS) for (const l of DUEL_LANES) if (safePoses([{ kind: k, lane: l }]).length === 0) faults.push(`${k}/${l} has no way out`);
    check('Bench Dodge duel throws keep the room\'s rules: only the thrower, one wind-up at a time, landings at least 0.55 s apart, none after the bell, wind-up + flight at least a reaction and a move, always a safe pose',
      faults.length === 0, faults.join('; ') || `fastest show ${(DUEL_DODGE.windup + flightOf('straight', 1)).toFixed(2)} s ≥ ${need.toFixed(2)} s${tooSoon ? `, desk rule on ${tooSoon}` : ''}`);
  }

  // ---- 3. Scoring and the tiebreak: dodges 1, hits 2, survival 5; a tie to hits, then close dodges, else a draw; three hits end a half
  {
    const faults: string[] = [];
    if (duelTotal(side({ dodges: 7, hits: 2, survived: true })) !== 7 + 4 + 5) faults.push('total');
    const r1 = duelResult([side({ dodges: 10 }), side({ dodges: 8 })]);
    const r2 = duelResult([side({ dodges: 4, hits: 3 }), side({ dodges: 6, hits: 2 })]);
    const r3 = duelResult([side({ dodges: 4, hits: 2, close: 1 }), side({ dodges: 4, hits: 2, close: 3 })]);
    const r4 = duelResult([side({ dodges: 4, hits: 2, close: 1 }), side({ dodges: 4, hits: 2, close: 1 })]);
    if (r1.winner !== 0 || r1.by !== 'score') faults.push('points');
    if (r2.winner !== 0 || r2.by !== 'hits') faults.push(`hits ${JSON.stringify(r2)}`);
    if (r3.winner !== 1 || r3.by !== 'close') faults.push('close');
    if (r4.winner !== null || r4.by !== 'draw') faults.push('draw');
    // a dodger who never moves: straight throws at the middle hit; three of them end the half early, no survival bonus
    const s = newDuelDodge(3);
    while (s.phase !== 'play') stepDuel(s, 0.05);
    let hits = 0;
    for (let i = 0; i < 200 && s.phase === 'play'; i++) {
      if (!throwBlock(s, 0, 'straight', 0)) duelThrow(s, 0, 'straight', 'centre', 0);
      for (const e of stepDuel(s, 0.05)) if (e.type === 'hit') hits++;
    }
    if (hits !== DUEL_DODGE.lives || s.phase !== 'swap' || s.endedBy !== 'out' || s.sides[1].survived || s.sides[0].hits !== 3) faults.push(`still dodger: ${hits} hits, ${s.phase}, ${s.endedBy}`);
    // a perfect dodger (moves to a safe pose as each wind-up shows): never hit, survives, scores every dodge
    const p = newDuelDodge(11);
    while (p.phase !== 'play') stepDuel(p, 0.05);
    let n = 0;
    while (p.phase === 'play') {
      const coming = p.throws.filter((x) => x.state === 'coming');
      if (!throwBlock(p, 0, DUEL_KINDS[n % 3], 0.8)) duelThrow(p, 0, DUEL_KINDS[n % 3], DUEL_LANES[n++ % 3], 0.8);
      const next = coming.sort((x, y) => x.impact - y.impact)[0];
      if (next) {
        const safe = safePoses([next]);
        const cur = p.poses[p.poses.length - 1].pose;
        if (!safe.includes(cur)) duelPose(p, 1, safe.includes('up') ? 'up' : safe[0]);
      }
      stepDuel(p, 1 / 60);
    }
    if (p.sides[1].lost !== 0 || !p.sides[1].survived || p.sides[1].dodges < 10 || p.sides[0].hits !== 0) faults.push(`perfect dodger lost ${p.sides[1].lost}, dodged ${p.sides[1].dodges}`);
    if (DUEL_DODGE.coins !== 0) faults.push('coins');
    check('Bench Dodge duel scoring: dodge 1, hit landed 2, survived the half 5; ties go to hits landed, then close dodges, else a clean draw; three hits end a half early; a perfect dodger is never hit; private duels pay 0 coins',
      faults.length === 0, faults.join('; ') || `perfect dodger ${p.sides[1].dodges} dodges, still dodger out after 3`);
  }

  // ---- 4. Two screens over the direct link (90 ms each way): the host runs it, the guest mirrors it, numbers only; bad messages dropped
  {
    const faults: string[] = [];
    const pair = linkPair(90);
    const host = createDodgeDuel({ room: 'abcde12345', role: 'host', names: ['Agi', 'Divya'], colours: ['#123456', '#654321'] }, pair.ends[0], pair.now);
    const guest = createDodgeDuel({ room: 'abcde12345', role: 'guest', names: ['Agi', 'Divya'], colours: ['#123456', '#654321'] }, pair.ends[1], pair.now);
    pair.open();
    let guestWant: Pose = 'up';
    let n = 0;
    const sizes: number[] = [];
    const sent = pair.ends[0].send;
    pair.ends[0].send = (m) => {
      sizes.push(JSON.stringify(m).length);
      sent(m);
    };
    for (let f = 0; f < 60 * 75 && host.state.phase !== 'over'; f++) {
      // Half 1: the host throws; the guest dodges, seeing only its mirror
      if (host.state.phase === 'play' && host.state.half === 0 && f % 20 === 0) host.throwNow(DUEL_KINDS[n % 3], DUEL_LANES[n++ % 3], 0.5);
      // Half 2: the guest throws through the link
      if (guest.state.phase === 'play' && guest.state.half === 1 && guest.hud.get().ready && f % 10 === 0 && !guest.throwNow('straight', DUEL_LANES[n % 3], 0.2)) n++;
      const next = guest.state.throws.filter((x) => x.state === 'coming' && x.warn <= guest.state.time).sort((x, y) => x.impact - y.impact)[0];
      if (dodgerOf(guest.state.half) === 1 && next) {
        const safe = safePoses([next]);
        if (!safe.includes(guestWant)) guestWant = safe.includes('up') ? 'up' : safe[0];
      }
      host.frame(1 / 60, 'up');
      guest.frame(1 / 60, guestWant);
      pair.run(1000 / 60);
    }
    for (let f = 0; f < 30; f++) {
      host.frame(1 / 60, 'up');
      guest.frame(1 / 60, 'up');
      pair.run(1000 / 60);
    }
    const hh = host.hud.get();
    const gh = guest.hud.get();
    if (hh.phase !== 'over' || gh.phase !== 'over') faults.push(`ended ${hh.phase}/${gh.phase}`);
    if (!hh.result || !gh.result || hh.result.winner !== gh.result.winner || hh.result.totals.join() !== gh.result.totals.join()) faults.push(`results differ ${JSON.stringify(hh.result)} vs ${JSON.stringify(gh.result)}`);
    if (host.state.sides[1].hits === 0) faults.push('no throws from the guest counted');
    if (host.state.sides[1].dodges < 5) faults.push(`the guest dodged ${host.state.sides[1].dodges} (lag judging)`);
    // only numbers: a snapshot read back is the same; text, unknown kinds and out-of-range values are dropped
    const snap = readDodgeMsg(packSnap(host.state));
    const bad = [
      { t: 'P', p: 9, a: 1 },
      { t: 'P', p: 'duck', a: 1 },
      { t: 'T', k: 0, l: 1, w: 2 },
      { t: 'T', k: 'lob', l: 1, w: 0.5 },
      { t: 'S', v: [1, 0, 0, 3, 0, 0, -1, 0, 0, 0], d: Array(10).fill(0), th: [[1, 0, 0, 0, 1, 0.5, 2, 0, 0, 0]], p: [] },
      { t: 'chat', text: 'hello' },
      { t: 'S', v: ['x'], d: [], th: [], p: [] },
    ].filter((m) => readDodgeMsg(m) !== null);
    const strings = sizes.length ? JSON.stringify(packSnap(host.state)).replace(/"(t|v|d|th|p|S)"/g, '').match(/"[^"]*"/g) : null;
    if (!snap || snap.t !== 'S' || snap.snap.sides[0].hits !== host.state.sides[0].hits) faults.push('snapshot round trip');
    if (bad.length) faults.push(`accepted ${JSON.stringify(bad[0])}`);
    if (strings) faults.push(`text in a snapshot: ${strings.join()}`);
    const avg = sizes.reduce((a, b) => a + b, 0) / Math.max(1, sizes.length);
    check('Bench Dodge duel over the direct link (90 ms each way): the inviter runs the clock, landings and the swap; the guest mirrors it, its dodges judged with lag and its throws sent as numbers; both screens end on the same result; text or out-of-range messages are dropped',
      faults.length === 0, faults.join('; ') || `result ${hh.result?.totals.join('-')} (${hh.result?.by}), host snapshot ~${Math.round(avg)} B at 10/s`);
  }

  // ---- 5. Leaving: either side's bye (or a dropped link, or pagehide) ends it on the other screen, "<Name> left the duel", back after 6 s,
  // never a bot; a link that never opens is a no-show
  {
    const faults: string[] = [];
    for (const leaver of [1, 0] as const) {
      const pair = linkPair(60);
      const ends = [0, 1].map((i) => createDodgeDuel({ room: 'abcde12345', role: i === 0 ? 'host' : 'guest', names: ['Agi', 'Divya'], colours: ['#111111', '#222222'] }, pair.ends[i], pair.now));
      pair.open();
      for (let f = 0; f < 60 * 8; f++) {
        ends.forEach((e) => e.frame(1 / 60, 'up'));
        pair.run(1000 / 60);
      }
      ends[leaver].close();
      pair.run(200);
      const stay = ends[leaver === 0 ? 1 : 0];
      const before = stay.state.time;
      for (let f = 0; f < 60; f++) stay.frame(1 / 60, 'up');
      const h = stay.hud.get();
      const name = leaver === 0 ? 'Agi' : 'Divya';
      if (!h.left || h.left.name !== name) faults.push(`${name} left: ${JSON.stringify(h.left)}`);
      if (stay.state.time !== before) faults.push(`${leaver === 0 ? 'guest' : 'host'} played on alone`);
    }
    const lonely = linkPair(60);
    const solo = createDodgeDuel({ room: 'abcde12345', role: 'host', names: ['Agi', 'Divya'], colours: ['#111111', '#222222'] }, lonely.ends[0], lonely.now);
    lonely.ends[0].status.set('closed');
    if (!solo.hud.get().noShow || solo.hud.get().left) faults.push('no-show');
    const net = readFileSync('src/core/classroom/dodgeDuelNet.ts', 'utf8');
    const hudSrc = readFileSync('src/ui/classroom/DuelDodgeHud.tsx', 'utf8');
    const state = readFileSync('src/core/classroom/classroomState.ts', 'utf8');
    if (!net.includes("window.addEventListener?.('pagehide', pagehide)") || !state.includes('memory.game = createDodgeDuel')) faults.push('no bye on pagehide / at the session end');
    if (DUEL_LEFT_MS !== 6000 || RESULT_BACK_MS !== 12000 || !hudSrc.includes('all.duel.left(hud.left.name)') || !hudSrc.includes('classActs.leave()')) faults.push('the way back');
    if (/\bbot\b/i.test(net.replace(/never a bot|Never a bot/gi, ''))) faults.push('a bot in the duel');
    for (const c of [COPY.general, COPY.local]) if (!c.duel.left('Divya').includes('Divya') || !c.classroom.duel.result.coins) faults.push('copy');
    check('Bench Dodge duel: the host or the guest leaving (a bye, a dropped link, pagehide) stops the duel on the other screen with "<Name> left the duel" and goes back to campus after 6 s, never a bot; the result card goes back after 12 s; a link that never opens is a no-show',
      faults.length === 0, faults.join('; ') || 'both ways');
  }

  // ---- 6. Invites: 🎯 through the campus room and PeerJS, five fields, only to a card that says `dodge: 1`; old clients untouched
  {
    const faults: string[] = [];
    const inv = { k: 'invite', id: 'abcdefghij', g: 'dodge', room: 'room123456' };
    if (!readDuel(inv) || readDuel({ ...inv, g: 'chess' }) || readDuel({ ...inv, text: 'hi' })?.hasOwnProperty('text')) faults.push('readDuel');
    if (DUEL_GAMES.join() !== 'pen,league,dodge') faults.push(`games ${DUEL_GAMES.join()}`);
    const card = (extra: Partial<LiveCard>) => readCard({ name: 'Divya', dept: 'CSE', colour: '#123456', style: 'girl', duel: 1, ...extra });
    if (card({ dodge: 1 }).dodge !== 1 || card({}).dodge !== undefined || card({ dodge: 'yes' as unknown as 1 }).dodge !== undefined) faults.push('card flag');
    // the duel machine: a card without `dodge` (today's Production app) gets ✏️ and ⚡ but 🎯 is off as "old"; an older app all three
    const people: LivePerson[] = [];
    const sent: Array<{ to: string; k: string; g: string }> = [];
    const io: DuelIO = { now: () => 0, send: (to, d) => void sent.push({ to, k: d.k, g: d.g }), people: () => people, busy: () => false, muted: () => false, pen: () => 'ballpoint', token: () => 'abcdefghij' };
    const d = createDuels(io);
    const person = (id: string, c: LiveCard) => ({ id, card: c, away: false, inMatch: false }) as unknown as LivePerson;
    people.push(person('new', card({ dodge: 1 })), person('prod', card({})), person('old', readCard({ name: 'Old', dept: 'ECE', colour: '#333333', style: 'boy' })));
    const blocks = ['new', 'prod', 'old'].map((id) => `${d.block(people.find((p) => p.id === id)!, false, 'pen') ?? 'ok'}/${d.block(people.find((p) => p.id === id)!, false, 'dodge') ?? 'ok'}`).join(' ');
    if (blocks !== 'ok/ok ok/old old/old') faults.push(`blocks ${blocks}`);
    if (d.invite('prod', 'dodge') !== 'old' || sent.length) faults.push('an invite went to an app without dodge');
    if (d.invite('new', 'dodge') !== null || sent[0]?.g !== 'dodge') faults.push('no invite to the new app');
    // the campus room relays it to the addressee alone (roomCore: readDuel), as Pen Fight's
    let t = 1000;
    const heard = new Map<string, string[]>();
    const port: RoomPort = { send: (id, text) => void (heard.get(id) ?? heard.set(id, []).get(id)!).push(text), close: () => {}, keep: () => {}, lastPing: () => t, later: () => {}, save: () => {} };
    const room = new RoomCore(port, () => t, [], null, ROOM_LIMITS.pv);
    for (const id of ['a', 'b', 'c']) {
      room.open(id);
      room.message(id, JSON.stringify({ t: 'hi', card: { name: id.toUpperCase(), dept: 'CSE', colour: '#123456', style: 'boy', duel: 1, dodge: 1 } }));
    }
    t += 1000;
    room.message('a', JSON.stringify({ t: 'duel', to: 'b', d: inv }));
    const toB = (heard.get('b') ?? []).filter((m) => m.includes('"t":"duel"'));
    const toC = (heard.get('c') ?? []).filter((m) => m.includes('"t":"duel"'));
    const roster = (heard.get('c') ?? []).some((m) => m.includes('"dodge":1'));
    if (toB.length !== 1 || !toB[0].includes('"g":"dodge"') || toC.length) faults.push(`room relay b ${toB.length} c ${toC.length}`);
    if (!roster) faults.push("the room's roster drops dodge: 1");
    const peer = readFileSync('src/core/presence/campusNet.ts', 'utf8');
    if ((peer.match(/const d = readDuel\(msg\.d\);/g) ?? []).length < 2) faults.push('PeerJS relay');
    const app = readFileSync('src/App.tsx', 'utf8');
    if (!app.includes('chat: 1, duel: 1, dodge: 1 })') || !app.includes("classroomRef.current.enter('bench', { room, role,")) faults.push('App: card flag or the way in');
    // the match itself is phone to phone (duelLink), never the room
    const state = readFileSync('src/core/classroom/classroomState.ts', 'utf8');
    if (!state.includes('openDuelLink(o.duel.room, o.duel.role)')) faults.push('not the direct link');
    check('🎯 Bench Dodge invites: one more game in the five-field duel message (no text), relayed by the campus room and the PeerJS hub to the addressee alone; offered only to cards with dodge: 1 (today\'s Production app sees ✏️ ⚡ on, 🎯 "Needs updated app"; older apps all off); the match itself goes phone to phone',
      faults.length === 0, faults.join('; ') || `blocks new/prod/old: ${blocks}`);
  }

  // ---- 7. Layout: the Duel row's three buttons fit a 340 px card on its side; the classroom's challenge window has a head row, a body that
  // scrolls on its own (two columns on a phone on its side) and a slim foot; the duel bar starts under the strip
  {
    const faults: string[] = [];
    const css = readFileSync('src/index.css', 'utf8');
    const rule = (sel: string) => {
      const i = css.indexOf(`${sel} {`);
      return i < 0 ? '' : css.slice(i, css.indexOf('}', i));
    };
    if (!/repeat\(3, minmax\(0, 1fr\)\)/.test(rule('.live-duels')) || !/white-space: nowrap/.test(rule('.live-duels .live-line'))) faults.push('duel row');
    const pick = rule('.dodge-pick');
    if (!/flex-direction: column/.test(pick) || !/top: var\(--strip-clear\)/.test(pick)) faults.push('pick window');
    if (!/flex: 0 0 auto/.test(rule('.dodge-pick-head')) || !/flex: 0 0 auto/.test(rule('.dodge-pick-foot'))) faults.push('head or foot not fixed');
    const body = rule('.dodge-pick-body');
    if (!/flex: 1 1 auto/.test(body) || !/min-height: 0/.test(body) || !/overflow-y: auto/.test(body)) faults.push('body does not scroll on its own');
    const land = css.slice(css.indexOf('/* a phone on its side (360 to 430 px tall): two columns, slimmer rows and kit'));
    if (!/\.dodge-pick-list \{\s*grid-template-columns: 1fr 1fr;/.test(land)) faults.push('no two columns on its side');
    const block = css.slice(css.indexOf('/* ---- Last Bench Dodge 1v1, Throw vs Dodge'));
    if (/position: sticky|backdrop-filter/.test(block)) faults.push('sticky or backdrop-filter');
    if (!/top: var\(--strip-clear\)/.test(rule('.dduel-bar'))) faults.push('the duel bar is not under the strip');
    const overlay = readFileSync('src/ui/classroom/ClassroomOverlay.tsx', 'utf8');
    if (!overlay.includes('{copy.door.challenge}') || !overlay.includes('{!picking && (')) faults.push('no Challenge choice, or the choices stay under the window');
    check('Compact layout: the live card\'s Duel row holds ✏️ ⚡ 🎯 in one row (no wrap, no clip); "Challenge a live player" is a head row, a body that scrolls on its own (two columns on a phone on its side) and a slim flex: 0 0 auto foot, under the strip; no sticky, no backdrop-filter',
      faults.length === 0, faults.join('; ') || 'ok');
  }

  // ---- 8. The global board: anti-cheat, names, Preview read-only, the missing SQL
  {
    const faults: string[] = [];
    // every perfect run the real rules can make is accepted; a score its seconds cannot hold is refused
    let worst = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const s = newDodge(seed * 7919);
      for (let i = 0; i < 60 * 120; i++) stepDodge(s, { want: perfectWant(s), cover: false }, 1 / 60);
      const ok = checkRun({ score: s.score, secs: s.time, close: s.close, blocks: 0 });
      worst = Math.max(worst, s.score / maxScoreFor(s.time));
      if (!ok.ok) faults.push(`perfect run ${s.score} in ${s.time.toFixed(0)} s refused`);
    }
    const cheats = [
      { score: 500, secs: 30, close: 0, blocks: 0 },
      { score: 5, secs: 1, close: 0, blocks: 0 },
      { score: 20, secs: 60, close: 25, blocks: 0 },
      { score: 10, secs: 60, close: 0, blocks: 2 },
      { score: 1e7, secs: 3000, close: 0, blocks: 0 },
      { score: 3.5, secs: 30, close: 0, blocks: 0 },
      { score: 10, secs: Infinity, close: 0, blocks: 0 },
    ].filter((r) => checkRun(r).ok);
    if (cheats.length) faults.push(`accepted ${JSON.stringify(cheats[0])}`);
    if (MIN_GAP < 0.5 || maxScoreFor(DODGE.opening - 0.1) !== 0) faults.push('bounds');
    // names: filtered by the chat's word list, missing ones read "Explorer"
    const names = [boardName(''), boardName('   '), boardName('fuck you'), boardName('Agi<script>'), boardName('Divya K')];
    if (names.join('|') !== 'Explorer|Explorer|Explorer|Agiscript|Divya K') faults.push(`names ${names.join('|')}`);
    // the endpoints with a fake Supabase: Production writes, Preview only checks, other sites 403, no SQL yet -> rows null, 200
    const calls: string[] = [];
    let sqlThere = true;
    const sb = (async (url: string, init?: RequestInit) => {
      calls.push(`${String(url).split('/rpc/')[1]} ${init?.body ?? ''}`);
      if (!sqlThere) return new Response('{"code":"PGRST202"}', { status: 404 });
      if (String(url).endsWith('board_top')) return new Response(JSON.stringify([{ name: 'Agi', dept: 'CSE', score: 41 }, { name: 'fuck', dept: 'ECE<', score: 30 }]), { status: 200 });
      return new Response(JSON.stringify({ ok: true, best: 33, top: false }), { status: 200 });
    }) as typeof fetch;
    const env = { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_test' };
    const key = 'abcdefghijklmnopqrstuvwxyz012345';
    const post = (host: string, body: object, headers: Record<string, string> = { origin: `https://${host}` }) =>
      new Request(`https://${host}/api/board/submit`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
    const run = { game: 'dodge', key, name: 'fuck', dept: 'CSE', score: 33, secs: 40, close: 2, blocks: 1 };
    const j = async (r: Promise<Response>) => {
      const res = await r;
      return { status: res.status, body: (await res.json()) as Record<string, unknown>, cache: res.headers.get('x-board-cache') };
    };
    const prod = await j(boardSubmitReply(post('mvit-world.pages.dev', run), env, sb, () => Date.UTC(2026, 11, 22), null));
    const wrote = calls.find((c) => c.startsWith('board_submit'));
    if (prod.status !== 200 || prod.body.saved !== true || !wrote || !wrote.includes('"p_name":"Explorer"') || wrote.includes(key) || !wrote.includes('"p_game":"bench-dodge"')) faults.push(`production ${JSON.stringify(prod.body)} ${wrote}`);
    calls.length = 0;
    const pv = await j(boardSubmitReply(post('feat-dodge.mvit-world.pages.dev', run), env, sb, () => 0, null));
    if (pv.body.saved !== false || pv.body.preview !== true || calls.length) faults.push(`preview wrote: ${JSON.stringify(pv.body)} ${calls.join()}`);
    const cheat = await j(boardSubmitReply(post('mvit-world.pages.dev', { ...run, score: 900, secs: 20 }), env, sb, () => 0, null));
    if (cheat.status !== 200 || cheat.body.ok !== false || cheat.body.why !== 'implausible') faults.push(`cheat ${JSON.stringify(cheat.body)}`);
    const other = await j(boardSubmitReply(post('mvit-world.pages.dev', run, { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' }), env, sb, () => 0, null));
    const bare = await j(boardSubmitReply(post('mvit-world.pages.dev', run, {}), env, sb, () => 0, null));
    if (other.status !== 403 || bare.status !== 403) faults.push(`origin ${other.status}/${bare.status}`);
    // the top list: checked again (names filtered), ranked, kept at the edge 30 s; without the SQL, rows null and 200
    const store = new Map<string, Response>();
    const cache = { match: async (r: Request) => store.get(r.url)?.clone(), put: async (r: Request, res: Response) => void store.set(r.url, res) };
    const get = (scope: string, headers: Record<string, string> = { 'sec-fetch-site': 'same-origin' }) => new Request(`https://mvit-world.pages.dev/api/board/top?game=dodge&scope=${scope}`, { headers });
    const top1 = await j(boardTopReply(get('all'), env, sb, cache));
    const top2 = await j(boardTopReply(get('all'), env, sb, cache));
    const rows = boardRowsOf(top1.body);
    if (!rows || rows.length !== 2 || rows[0].rank !== 1 || rows[1].name !== 'Explorer' || rows[1].dept !== 'ECE' || top1.cache !== 'MISS' || top2.cache !== 'HIT') faults.push(`top ${JSON.stringify(top1.body)} ${top1.cache}/${top2.cache}`);
    const cross = await j(boardTopReply(get('today', { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' }), env, sb, null));
    if (cross.status !== 403) faults.push('top answered another site');
    sqlThere = false;
    const missing = await j(boardTopReply(get('today'), env, sb, null));
    const missingPost = await j(boardSubmitReply(post('mvit-world.pages.dev', run), env, sb, () => 0, null));
    const noSb = await j(boardTopReply(get('today'), {}, sb, null));
    if (missing.status !== 200 || missing.body.rows !== null || boardRowsOf(missing.body) !== null || noSb.body.rows !== null) faults.push(`missing SQL ${JSON.stringify(missing.body)}`);
    if (missingPost.status !== 200 || missingPost.body.why !== 'off') faults.push(`missing SQL post ${JSON.stringify(missingPost.body)}`);
    // the SQL: idempotent, no duplicate functions, the strict posture
    const sql = readFileSync('supabase/002_nextgen.sql', 'utf8');
    const sqlTerms: Array<[string, boolean]> = [
      ['one board_scores table', (sql.match(/create table if not exists public\.board_scores/g) ?? []).length === 1],
      ['old signatures dropped', sql.includes('drop function if exists public.board_submit(text, text, text, int);') && sql.includes('drop function if exists public.board_top(text, date, int);')],
      ['one board_submit, one board_top', (sql.match(/create or replace function public\.board_submit/g) ?? []).length === 1 && (sql.match(/create or replace function public\.board_top/g) ?? []).length === 1],
      ['columns added idempotently', sql.includes('add column if not exists name') && sql.includes('add column if not exists tries')],
      ['RLS on board_rate', sql.includes('alter table public.board_rate enable row level security;')],
      ['security invoker + empty search_path', (sql.match(/security invoker\s+set search_path = ''/g) ?? []).length >= 3],
      ['service role only', sql.includes('revoke execute on function public.board_submit(text, text, text, text, text, int) from public, anon, authenticated;') && sql.includes('grant execute on function public.board_top(text, text, int) to service_role;')],
      ['no policies', !/create policy/i.test(sql)],
    ];
    for (const [n, ok] of sqlTerms) if (!ok) faults.push(`sql: ${n}`);
    // the browser asks only our own endpoints, and only on our hosts
    const client = readFileSync('src/core/data/board.ts', 'utf8');
    if (/supabase|https?:\/\//i.test(client.replace(/\/\*\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, ''))) faults.push('the client names another host');
    check('Global board for Last Bench Dodge: every perfect run the rules can make is accepted, impossible scores refused; names filtered through the word list ("Explorer" fallback); Production writes, a Preview deploy only checks; other sites 403; the top list kept 30 s at the edge; before 002_nextgen.sql runs, { rows: null } with 200; the SQL stays idempotent with one copy of each function, RLS, invoker, empty search_path, service role only',
      faults.length === 0, faults.join('; ') || `perfect runs reach ${(worst * 100).toFixed(0)}% of the bound`);
  }
  void hitPoses;
  void BOARD;
}

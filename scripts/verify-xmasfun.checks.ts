import { readFileSync } from 'node:fs';
import { COPY } from '../src/core/copy/dictionary';
import { livePlayer } from '../src/core/controller/livePlayer';
import { crowd } from '../src/core/presence/campusNet';
import { packPose, readCard } from '../src/core/presence/crowd';
import { POINT } from '../src/core/presence/emotes';
import { accusedSanta, emoteWorld, pointReply, steerEmote } from '../src/core/presence/emoteHere';
import { endEmote, greetMove, playerEmote, standoffHat } from '../src/core/presence/flair';
import { spotNear } from '../src/core/world/spots';
import { BOARD_SPOT, DESK_ARRIVAL, DESK_SPOT, LIFT_SPOT, inLobby } from '../src/core/world/build/mainBlock/lobbyPlan';
import { DESK_TAP, LOBBY_TAPS } from '../src/core/world/LobbyLayer';
import { isPreviewHost } from '../src/core/net/host';
import { readNyFlags } from '../src/seasons/newYear/schedule';
import { AUTO_MODES } from '../src/seasons/modes';
import { requestedSeason } from '../src/seasons/calendar';
import { readWish, wishLink } from '../src/seasons/festive';
import { BELL_HZ, CAROL, CAROL_PHRASES, carolDone, carolNext, carolPlace, carolScore, carolStars, newCarol, pressBell } from '../src/seasons/christmas/carol';
import { PARCEL_ICON, PARCEL_IDS, drawParcel, openParcel, openedParcel, parcelDay, parcelLink, readParcel, readSavedParcel, xmasFun, xmasFunOn, xmasYear } from '../src/seasons/christmas/fun';
import { CARD_LAYOUT, SHOUT_BOX } from '../src/ui/selfie/postcardCard';
import { stampBox } from '../src/ui/selfie/xmasStamp';

type Check = (name: string, ok: boolean, detail?: string) => void;
const ist = (iso: string): Date => new Date(`${iso}+05:30`);
const read = (f: string): string => readFileSync(f, 'utf8');

/** The worst frame of each kind of day, outdoors and in the lobby, as verify-world counted them */
export interface FunBudget {
  outdoors: Record<'Fast' | 'Full', { ordinary: number; newYear: number; christmasAndNewYear: number; pongal: number }>;
  lobby: Record<'Fast' | 'Full', number>;
}
/** The user's ceilings for Christmas week: tighter than AGENTS.md's 60 */
const CEILING = { Fast: 50, Full: 55 } as const;

export function xmasFunChecks(check: Check, budget: FunBudget, blocked: (x: number, z: number, feet: number) => string | null): void {
  // ---- when: Dec 24 00:00 to the end of Dec 29, India's clock
  {
    const live = (iso: string, q = '', preview = false) => xmasFunOn(requestedSeason(q, ist(iso), AUTO_MODES, preview), ist(iso), q, preview);
    const at: Array<[string, boolean]> = [
      ['2026-12-23T23:59:59', false], ['2026-12-24T00:00:00', true], ['2026-12-25T12:00:00', true], ['2026-12-29T00:00:00', true], ['2026-12-29T23:59:59', true],
      ['2026-12-30T00:00:00', false], ['2026-12-31T23:59:00', false], ['2027-01-01T09:00:00', false], ['2026-07-01T09:00:00', false],
    ];
    const wrong = at.filter(([t, want]) => live(t) !== want).map(([t]) => t);
    check('Secret Santa, Three Santas and the Lift Carol are on from Dec 24 00:00:00 to Dec 29 23:59:59 IST and off by themselves at Dec 30 00:00:00', wrong.length === 0, wrong.join(', '));
    const held = xmasFunOn('christmas', ist('2026-12-30T00:00:00')) || xmasFunOn('christmas', ist('2026-12-31T20:00:00'));
    const site = ['2026-12-30T00:00:00', '2027-01-20T10:00:00', '2026-07-01T10:00:00'].some((t) => live(t, '?xmas=1') || live(t, '?season=christmas'));
    const preview = live('2026-07-01T10:00:00', '?xmas=1', true) && live('2026-12-10T10:00:00', '?xmas=1', true) && !live('2026-12-31T10:00:00', '?xmas=1', true) && !live('2026-07-01T10:00:00', '', true);
    check('from Dec 30 nothing holds them on, not Supabase\'s Christmas switch and not a link; ?xmas=1 shows them out of season on Preview and local pages only', !held && !site && preview, `held ${held}, site ${site}, preview ${preview}`);
    check('the day of a parcel and the year on the stamp are India\'s', parcelDay(ist('2026-12-25T00:10:00')) === '2026-12-25' && parcelDay(ist('2026-12-25T23:50:00')) === '2026-12-25' && xmasYear(ist('2026-12-29T23:59:00')) === 2026);
  }

  // ---- the changeover: an old wish link on New Year's campus
  {
    const link = new URL(wishLink('https://mvit-world.pages.dev/', 'Agi', 'CSE')).search;
    const late = ['2026-12-30T00:00:00', '2026-12-31T23:59:59', '2027-01-01T00:00:00', '2027-01-02T12:00:00'];
    const both = [true, false].flatMap((p) => late.filter((t) => requestedSeason(link, ist(t), AUTO_MODES, p) !== 'newyear'));
    const before = [true, false].every((p) => ['2026-12-24T09:00:00', '2026-12-29T23:59:59'].every((t) => requestedSeason(link, ist(t), AUTO_MODES, p) === 'christmas'));
    const pongal = requestedSeason(link, ist('2027-01-15T10:00:00'), AUTO_MODES, false) === 'pongal';
    const plain = requestedSeason(link, ist('2027-03-01T10:00:00'), AUTO_MODES, false) === 'default';
    const forced = requestedSeason(`${link}&newyear=1`, ist('2026-12-25T10:00:00'), AUTO_MODES, true) === 'newyear';
    const wish = readWish(link);
    check('a wish link opened from Dec 30 00:00 IST keeps New Year\'s campus and never brings Christmas on top of it; until then it opens on Christmas, and at Pongal on Pongal', both.length === 0 && before && pongal && plain && forced && wish?.from === 'Agi', both.join(', '));
    const app = read('src/App.tsx');
    const said = (['general', 'local'] as const).map((v) => COPY[v].festive.friendLate('Agi', 'CSE'));
    check('and its greeting is still there, in words that fit the day, in both voices', said.every((s) => s.includes('Agi') && s.includes('CSE') && /Christmas/.test(s)) && said[0] !== said[1] && app.includes("late={activeSeason.id !== 'christmas'}"));
  }

  // ---- the live site: test links do nothing there, a friend's links do
  {
    const live = isPreviewHost('mvit-world.pages.dev');
    const others = ['feat-xmas.mvit-world.pages.dev', 'preview.mvit-world.pages.dev', 'localhost', '192.168.1.5'].every((h) => isPreviewHost(h));
    const app = read('src/App.tsx');
    // every place these are read, each behind the gate
    const reads = ['at', 'open', 'emote'].filter((k) => {
      const all = app.match(new RegExp(`searchParams\\.(get|has)\\('${k}'\\)`, 'g')) ?? [];
      const gated = app.match(new RegExp(`isPreviewHost\\(\\) \\? searchParams\\.get\\('${k}'\\)`, 'g')) ?? [];
      return all.length !== 1 || gated.length !== 1;
    });
    const days: Array<[string, string]> = [['2026-07-01T10:00:00', 'default'], ['2026-12-25T10:00:00', 'christmas'], ['2026-12-31T10:00:00', 'newyear'], ['2027-01-15T10:00:00', 'pongal']];
    const moved = days.flatMap(([t, own]) => ['?xmas=1', '?newyear=1', '?nycountdown=1', '?xmas=1&newyear=1'].filter((q) => requestedSeason(q, ist(t), AUTO_MODES, live) !== own).map((q) => `${q} on ${t}`));
    const quiet = JSON.stringify(readNyFlags('?newyear=1&nycountdown=1&nyshow=2', live)) === JSON.stringify(readNyFlags('', live)) && readWish('?xmas=1') === null;
    check('on the live site ?xmas=1, ?newyear=1, ?emote=, ?at= and ?open= do nothing on any day; on Preview and local hosts they work', !live && others && reads.length === 0 && moved.length === 0 && quiet, [...reads, ...moved].join(', '));
    const line = (k: string) => app.split('\n').find((l) => l.includes(k)) ?? '';
    check('a friend\'s ?parcel= and ?from= are read on every host, the live site too', !/isPreviewHost/.test(line('const friendParcel =') + line('const friendWish =') + line('if (friendParcel && !friendWish')) && readWish('?xmas=1&from=Agi&dept=CSE')?.from === 'Agi' && readParcel('?parcel=laps')?.id === 'laps' && readParcel('?parcel=nope')?.id === null);
  }

  // ---- parcels
  {
    const good = PARCEL_IDS.every((id) => readParcel(new URL(parcelLink('https://mvit-world.pages.dev', id)).search)?.id === id);
    const bad = ['laps2', 'LAPS', '', ' laps', '__proto__', 'constructor', 'toString', '%3Cscript%3Ealert(1)%3C/script%3E', '%', '%E0%A4%A', '%00', 'a'.repeat(5000), 'laps%0A', '../laps', '0'];
    const threw: string[] = [];
    for (const b of bad)
      try {
        const r = readParcel(`?parcel=${b}`);
        if (!r || r.id !== null) threw.push(b.slice(0, 20));
      } catch {
        threw.push(`${b.slice(0, 20)} threw`);
      }
    const none = readParcel('') === null && readParcel('?at=1,2') === null && readParcel('?parcel=laps&parcel=<b>')?.id === 'laps';
    check('?parcel= takes the sixteen gifts and nothing else: any other label, a broken escape or a page of text is a smudged one, and never throws', good && threw.length === 0 && none, threw.join(', '));
    const saved = readSavedParcel('{"day":"2026-12-25","id":"laps"}')?.id === 'laps' && ['', '{', 'null', '[]', '7', '{"id":"laps"}', '{"day":3,"id":"laps"}', '{"day":"x","id":"nope"}'].every((r) => readSavedParcel(r) === null) && readSavedParcel(null) === null;
    const drawn = new Set<string>();
    for (let k = 0; k < 400; k++) drawn.add(drawParcel('laps', () => k / 400));
    const edges = [0, 1, 1.5, -1, 0.999999].every((r) => (PARCEL_IDS as readonly string[]).includes(drawParcel(null, () => r)));
    check('the day\'s own is drawn from all of them but the last one, and a damaged record is an empty one', saved && drawn.size === PARCEL_IDS.length - 1 && !drawn.has('laps') && edges, `${drawn.size} drawn`);
    const [d1, d2] = ['2099-12-25', '2099-12-26'];
    const first = openedParcel(d1);
    const one = openParcel(d1);
    const same = Array.from({ length: 20 }, () => openParcel(d1)).every((id) => id === one) && openedParcel(d1) === one;
    const next = openedParcel(d2) === null && openParcel(d2) !== one;
    check('one a day: the same gift however often it is opened, another one tomorrow', first === null && same && next);

    const texts = (['general', 'local'] as const).map((v) => COPY[v].parcel);
    const long = texts.flatMap((t) => PARCEL_IDS.filter((id) => !(t.gifts[id].gift.length <= 26 && t.gifts[id].note.length <= 62 && t.gifts[id].from.length <= 24 && t.gifts[id].note)));
    const own = PARCEL_IDS.filter((id) => texts[0].gifts[id].note === texts[1].gifts[id].note);
    const secret = texts.every((t) => PARCEL_IDS.every((id) => !t.sendText.includes(t.gifts[id].gift)));
    check('every gift has its joke in both voices, short enough for the label, and the message to a friend does not give it away', PARCEL_IDS.length >= 12 && PARCEL_IDS.length <= 16 && new Set(PARCEL_IDS).size === PARCEL_IDS.length && Object.keys(PARCEL_ICON).length === PARCEL_IDS.length && long.length === 0 && own.length === 0 && secret && /5 extra laps/i.test(texts[0].gifts.laps.gift) && texts[0].gifts.laps.from === 'PT Sir', [...long, ...own].join(', '));

    const app = read('src/App.tsx');
    const win = read('src/ui/festive/ParcelWindow.tsx');
    const [px, py, pz] = DESK_ARRIVAL.position;
    const gap = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
    const facing = { x: -Math.sin(DESK_ARRIVAL.yaw), z: -Math.cos(DESK_ARRIVAL.yaw) };
    const [tx, , tz] = DESK_TAP.position;
    const looks = (facing.x * (tx - px) + facing.z * (tz - pz)) / Math.hypot(tx - px, tz - pz) > 0.8;
    const hit = blocked(px, pz, py - 1.2);
    check('the parcel waits at the reception: free ground inside the lobby, facing the desk, out of reach of the directory and the lifts', inLobby(px, py, pz) && !hit && looks && spotNear(px, pz) === null && gap(DESK_SPOT, BOARD_SPOT) > 1.6 && gap(DESK_SPOT, LIFT_SPOT) > 3 && Math.hypot(tx - LOBBY_TAPS.directory.position[0], tz - LOBBY_TAPS.directory.position[2]) > 1.5,
      `${px.toFixed(1)}, ${pz.toFixed(1)}: ${hit ?? 'free'}, looks ${looks}, spot ${spotNear(px, pz)}, board ${gap(DESK_SPOT, BOARD_SPOT).toFixed(1)}`);
    check('it is offered only while Christmas week is on, a late one opens where you stand, and a link\'s own text is never shown or written',
      app.includes("desk && atDesk && indoors && !seat ? (desk === 'daily' ? 'tomorrow' : 'parcel')") && app.includes('parcel={desk ?') && app.includes("if (!xmasFun.get()) return later(1200, () => show('late'));") && app.includes("if (!funOn && openWindow === 'parcel' && parcelView.kind !== 'late') setOpenWindow(null);") && !/searchParams|location\.search|dangerouslySetInnerHTML/.test(win));
  }

  // ---- the carol
  {
    check('the carol is the last lines of the Jingle Bells chorus on five notes, C to G, each phrase with a word for every note', BELL_HZ.length === 5 && BELL_HZ.every((f, i) => !i || f > BELL_HZ[i - 1]) && CAROL.join('') === '2222222401233333222244310' && CAROL.every((n) => n >= 0 && n < 5) &&
      (['general', 'local'] as const).every((v) => COPY[v].carol.words.length === CAROL_PHRASES.length && COPY[v].carol.words.every((w, i) => w.length === CAROL_PHRASES[i].length && w.every(Boolean))), CAROL.join(''));
    let r = newCarol();
    const early = carolDone(r);
    for (const n of CAROL) r = pressBell(r, n).run;
    const won = !early && carolDone(r) && carolNext(r) === null && carolScore(r) === 100 && carolStars(100) === 3 && pressBell(r, 2).run === r && !pressBell(r, 2).hit;
    let s = newCarol();
    let stuck = true;
    CAROL.forEach((n, i) => {
      if (i % 5 === 0) for (let k = 0; k < 3; k++) {
        const wrong = pressBell(s, (n + 1) % 5);
        stuck &&= !wrong.hit && wrong.run.at === i;
        s = wrong.run;
      }
      s = pressBell(s, n).run;
    });
    const fair = stuck && carolDone(s) && carolScore(s) === 80 && carolStars(80) === 2 && carolStars(74) === 1 && carolStars(95) === 3;
    let places = true;
    let at = 0;
    CAROL_PHRASES.forEach((p, i) => p.forEach((_, j) => {
      const q = carolPlace(at++);
      places &&= q.phrase === i && q.note === j;
    }));
    check('following the lights to the end is 100% and three stars; a wrong bell holds the light where it is and costs that note once, however often it is hit', won && fair && places, `${carolScore(r)} and ${carolScore(s)}`);
    const lift = read('src/ui/mainBlock/LiftWindow.tsx');
    const card = read('src/ui/festive/CarolCard.tsx');
    const order = ["onClass('board')", "onClass('bench')", '<CarolCard', 't.lift.soon'].map((k) => lift.indexOf(k));
    check('in the lift the classroom\'s two buttons stay first and never move, the carol has a card of its own under them, the floors keep their Phase 2, and no bell rings before a tap',
      order.every((v, i) => v > 0 && (!i || v > order[i - 1])) && lift.includes('singer && <CarolCard') && /const start = useCallback\(\(\) => \{\s*sfx\.unlock\(\)/.test(card) && card.includes('silent ? t.muted : t.hint') && COPY.general.carol.play === 'Play Carol' && COPY.local.carol.title === 'Lift la Jingle Bells');
  }

  // ---- three Santas
  {
    const was = livePlayer.clone();
    const fun = xmasFun.get();
    livePlayer.set(40, 0.825, 40);
    const place = (id: string, x: number, z: number, on: boolean) => crowd.place(id, packPose(x, 0, z, 0, false, false, null, null, false, false, -1, false, on ? { code: POINT, turn: 1 } : null));
    const others = [...crowd.people.values()].map(({ id, card }) => ({ id, card }));
    crowd.roster([...others, { id: 's1', card: readCard({ name: 'One' }) }, { id: 's2', card: readCard({ name: 'Two' }) }]);
    const lens = { x: 40, z: 47 };
    const step = () => {
      greetMove.on = false;
      steerEmote([], lens);
    };
    // set by hand: the guard against pressing it over and over would hold a check up
    const point = () => {
      const t = performance.now() / 1000;
      Object.assign(playerEmote, { code: POINT, turn: (playerEmote.turn + 1) % 4, at: t, until: t + 6 });
    };
    const run = (on: boolean) => {
      xmasFun.set(on);
      place('s1', 38.4, 38.6, true);
      place('s2', 41.7, 38.4, true);
      endEmote();
      step();
      point();
      step();
      const hats = [standoffHat.get(), accusedSanta('s1'), accusedSanta('s2')];
      place('s1', 30, 30, false);
      place('s2', 50, 30, false);
      step();
      endEmote();
      step();
      return { hats, after: [standoffHat.get(), accusedSanta('s1')] };
    };
    const [xmas, plain] = [run(true), run(false)];
    crowd.people.delete('s1');
    crowd.people.delete('s2');
    check('Three Santas: everybody in a Christmas standoff has the Santa hat on for as long as it lasts, and on any other day nobody does', xmas.hats.every(Boolean) && !xmas.after.some(Boolean) && !plain.hats.some(Boolean), JSON.stringify([xmas, plain]));

    // alone: PT Sir first, then a student near by, then Biscuit
    const lent = { ...emoteWorld };
    const alone = (npcs: Array<{ npc: { id: string }; x: number; z: number }>, on = true) => {
      xmasFun.set(on);
      endEmote();
      greetMove.on = false;
      steerEmote(npcs, lens);
      point();
      greetMove.on = false;
      steerEmote(npcs, lens);
      playerEmote.at -= 1.2;
      greetMove.on = false;
      steerEmote(npcs, lens);
      const got = pointReply.get()?.who ?? null;
      endEmote();
      greetMove.on = false;
      steerEmote(npcs, lens);
      return got;
    };
    const near = [{ npc: { id: 'nobody' }, x: 42, z: 40 }];
    emoteWorld.dog = () => ({ x: 41, z: 42 });
    emoteWorld.sir = () => ({ x: 44, z: 44 });
    const sir = alone(near);
    emoteWorld.sir = () => null;
    const [student, dog, off] = [alone(near), alone([]), alone([], false)];
    emoteWorld.dog = () => ({ x: 90, z: 90 });
    const far = alone([]);
    Object.assign(emoteWorld, lent);
    xmasFun.set(fun);
    livePlayer.copy(was);
    check('a lone "Who\'s the real Santa?" is answered: by PT Sir if he is about, else a student near by, else Biscuit', sir === 'sir' && student === 'student' && dog === 'dog' && off === null && far === null, `${sir}, ${student}, ${dog}, ${off}, ${far}`);

    const say = (['general', 'local'] as const).map((v) => COPY[v].person.santa);
    const lines = say.every((s) => s.shout.split('\n').length === 2 && s.shout.split('\n').every((l) => l.length <= 16) && s.ask.length <= 32 && s.students.length >= 4 && [s.sir, s.dog, ...s.students].every((l) => l.length <= 52));
    check('the shout is "Who\'s the real Santa?" and "Yaaru da Original Santa?"', lines && say[0].shout.replace('\n', ' ') === "WHO'S THE REAL SANTA?" && say[1].shout.replace('\n', ' ') === 'YAARU DA ORIGINAL SANTA?');

    const faults: string[] = [];
    for (const f of ['story', 'wide'] as const) for (const shout of [false, true]) {
      const [b, l, sh] = [stampBox(f, shout), CARD_LAYOUT[f], SHOUT_BOX[f]];
      const [x0, y0, x1, y1] = [b.x - b.w / 2, b.y - b.h / 2, b.x + b.w / 2, b.y + b.h / 2];
      if (x0 < l.safe[0] - 1 || y0 < l.safe[1] || x1 > l.safe[2] || y1 > l.safe[3]) faults.push(`${f}: off the safe box`);
      // the type column: place, mark, name and address from the bottom up
      if (y1 > l.bottom - l.title.height - l.small * 1.36 * 2 - 120 && x0 < l.left + l.width + 40) faults.push(`${f}: on the type`);
      if (shout && x1 > sh.x - sh.w / 2 && y1 > sh.y - sh.h / 2 && y0 < sh.y + sh.h / 2) faults.push(`${f}: on the shout`);
    }
    const app = read('src/App.tsx');
    check('the Christmas stamp has a corner of its own on both shapes of the postcard, clear of the shout and the type, and only in Christmas week; the selfie\'s own stamp is untouched', faults.length === 0 && app.includes(': xmasFun.get() ? { stamp:') && !/xmasStamp|xmasFun/.test(read('src/ui/selfie/selfieCard.ts')), faults.join('; '));
    check('?emote=santa (two made-up friends, for one phone) is the Preview-only test page of the standoff, never answered on the live site', app.includes("emoteDemo !== 'spiderman' && emoteDemo !== 'santa'") && /isPreviewHost\(\) \? searchParams\.get\('emote'\) : null/.test(app));
  }

  // ---- what it costs
  {
    const over: string[] = [];
    for (const tier of ['Fast', 'Full'] as const) {
      for (const [day, n] of Object.entries(budget.outdoors[tier])) if (!(n > 0 && n <= CEILING[tier])) over.push(`${tier} outside, ${day}: ${n}`);
      if (!(budget.lobby[tier] > 0 && budget.lobby[tier] <= CEILING[tier])) over.push(`${tier} lobby: ${budget.lobby[tier]}`);
    }
    const o = budget.outdoors;
    check('draw calls keep Christmas week\'s ceilings, Fast 50 and Full 55, outside and inside the lobby, on an ordinary day, at Christmas, at New Year and with both switched on', over.length === 0,
      over.join('; ') || `outside: ordinary ${o.Fast.ordinary}/${o.Full.ordinary}, New Year ${o.Fast.newYear}/${o.Full.newYear}, Christmas (alone or with New Year) ${o.Fast.christmasAndNewYear}/${o.Full.christmasAndNewYear}; lobby, any season ${budget.lobby.Fast}/${budget.lobby.Full} (Fast/Full)`);
    const files = ['src/seasons/christmas/fun.ts', 'src/seasons/christmas/carol.ts', 'src/ui/festive/ParcelWindow.tsx', 'src/ui/festive/CarolCard.tsx', 'src/ui/festive/funCards.ts', 'src/ui/festive/useShare.ts', 'src/ui/selfie/xmasStamp.ts'];
    const drawn = files.filter((f) => /from 'three'|@react-three|<mesh|new THREE/.test(read(f)));
    const net = files.filter((f) => /fetch\(|WebSocket|sendBeacon|XMLHttpRequest|https?:\/\/(?!mvit)/.test(read(f)));
    const layer = read('src/core/world/LobbyLayer.tsx');
    check('the three activities add no draw call and no request: HTML and canvas only, the desk\'s tap box is unseen, and nothing goes to a server', drawn.length === 0 && net.length === 0 && (layer.match(/<mesh/g) ?? []).length === 1 && layer.includes('<mesh key={i} visible={false}'), [...drawn, ...net].join(', '));
    const css = read('src/index.css');
    const mine = css.slice(css.indexOf('/* The Lift Carol'), css.indexOf('/* More below (ui/ScrollArea.tsx)'));
    check('their windows start under the status strip and use no backdrop-filter', mine.length > 2000 && !/backdrop-filter/.test(mine) && /\.parcel-backdrop \{[^}]*top: var\(--strip-clear\)/.test(mine));
  }
}

// 50 campus bots against the campus room (workers/campus-room): a local `wrangler dev`, or a Preview deploy with `--url` (below). Node 24's own WebSocket, no npm installs.
//
//   npx wrangler dev -c workers/campus-room/wrangler.jsonc --port 8790 --var ROOM_TEST:1
//   node scripts/room-bots.mjs [--bots 50] [--movers 15] [--seconds 60] [--host 127.0.0.1:8790]
//
// Movers walk circles and send their place 4 times a second; the rest stand and say `ping` every 10 s (answered by the runtime). It prints
// what went in and out, bytes per player, the delay of a move to the others, and the requests an hour and hours a day that projects to on
// the free plan. Then it checks hibernation: a standing player's place survives the room being rebuilt from its sockets (`/__test/forget`,
// as after hibernation), and a quiet room holds no timer.
//
// Preview mode (a Pages Preview deploy with the CAMPUS_ROOM binding; its 'pv' room, never the live one):
//   node scripts/room-bots.mjs --url https://feat-room.mvit-world.pages.dev
// The bots gather round the player's spawn (the gate apron) so a phone on `?net=do` walks among them; 5 minutes by default (at most 10),
// about 1,000 of the Preview room's 8,000 requests a day. No `/__test` routes there: only what the bots themselves see is measured. The
// live site (`mvit-world.pages.dev` itself) is refused.
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const URL_ARG = arg('url', null);
const PREVIEW = URL_ARG !== null;
const BOTS = Number(arg('bots', 50));
const MOVERS = Number(arg('movers', 15));
const SECONDS = Number(arg('seconds', PREVIEW ? 300 : 60));
const HOST = PREVIEW ? new URL(URL_ARG).host : arg('host', '127.0.0.1:8790');
const LANE = 'pv';
if (PREVIEW) {
  const u = new URL(URL_ARG);
  if (u.protocol !== 'https:' || !/^[a-z0-9-]+\.mvit-world\.pages\.dev$/.test(u.hostname)) throw new Error('--url takes a Preview deploy only (https://<branch>.mvit-world.pages.dev), never the live site');
  if (!(SECONDS > 0 && SECONDS <= 600)) throw new Error('--seconds: 1..600 against Preview');
  if (!(BOTS > 0 && BOTS <= 55)) throw new Error('--bots: 1..55 against Preview (the room seats 60)');
} else if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(HOST)) throw new Error('room-bots runs against a local wrangler dev, or a Preview deploy with --url');
const WS_URL = PREVIEW ? `wss://${HOST}/api/room` : `ws://${HOST}/api/room?lane=${LANE}`;
const HTTP = PREVIEW ? `https://${HOST}` : `http://${HOST}`;
/** Our pages' Origin: the Pages Function lets only our pages in (functions/api/turn.ts `ourPage`) */
const ORIGIN = { Origin: HTTP };
/** Where the bots gather in Preview mode: in front of the spawn (layout.ts PLAYER_SPAWN, 0, 15.4), towards the Buddha */
const GATHER = [0, 7];
const MOVE_MS = 250;
const KEEPALIVE_MS = 10000;
const DAY_LIMIT = 65000; // the live room's `refuse` limit (roomCore.ts ROOM_LIMITS)
const PER_REQUEST = 20;
const CONNECT_REQUESTS = 2;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const stats = async (path = 'stats') => (PREVIEW ? null : (await fetch(`${HTTP}/__test/${path}?lane=${LANE}`)).json());
const pct = (xs, p) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * p))] : NaN);

/** Room ids to bots, and each mover's recent sends (to time how long a move takes to reach the others) */
const byId = new Map();
/** every bot made, so a stopped run (Ctrl+C, a kill signal) still closes each socket with a close frame: a socket that just dies shows on
 *  Cloudflare as a canceled request, counted in the Durable Object's Errors */
const everyBot = new Set();
let quitting = false;
const quitClean = () => {
  if (quitting) process.exit(130);
  quitting = true;
  console.log(`\nstopping: closing ${everyBot.size} sockets cleanly`);
  for (const b of everyBot) b.stop?.();
  setTimeout(() => process.exit(130), 1000);
};
process.on('SIGINT', quitClean);
process.on('SIGTERM', quitClean);
process.on('SIGBREAK', quitClean);
const latencies = [];

function bot(i, { moving, at = null, name = `Bot ${i}` }) {
  const b = { i, moving, id: null, ws: null, sentMsgs: 0, sentBytes: 0, gotMsgs: 0, gotBytes: 0, rows: 0, far: 0, sends: new Map(), heard: [], all: null, timer: 0, opened: false, closed: null };
  // locally anywhere on campus; in Preview round the spawn: walkers circle it, standers in a loose crowd within 3-11 m
  const ring = 3 + Math.random() * 8;
  const around = Math.random() * Math.PI * 2;
  const cx = at ? at[0] : PREVIEW ? GATHER[0] + (moving ? (Math.random() - 0.5) * 4 : Math.cos(around) * ring) : (Math.random() - 0.5) * 240;
  const cz = at ? at[2] : PREVIEW ? GATHER[1] + (moving ? (Math.random() - 0.5) * 4 : Math.sin(around) * ring) : (Math.random() - 0.5) * 240;
  const radius = PREVIEW ? 5 + Math.random() * 7 : 8 + Math.random() * 12;
  let phase = Math.random() * Math.PI * 2;
  const r2 = (n) => Math.round(n * 100) / 100;
  // a Preview stander keeps one spot, facing the middle of the crowd (yaw faces (sin, cos), as greet.ts)
  const spot = at ?? (PREVIEW && !moving ? [r2(cx), 0, r2(cz), r2(Math.atan2(GATHER[0] - cx, GATHER[1] - cz)), 0] : null);
  const send = (text) => {
    if (b.ws.readyState !== WebSocket.OPEN) return;
    b.ws.send(text);
    b.sentMsgs++;
    b.sentBytes += text.length;
  };
  const place = () => {
    // round the circle anticlockwise, facing the way it walks: the velocity (-sin, cos) is yaw -phase
    const p = spot ?? [r2(cx + Math.cos(phase) * radius), 0, r2(cz + Math.sin(phase) * radius), r2(Math.atan2(-Math.sin(phase), Math.cos(phase))), 0];
    b.sends.set(`${p[0]},${p[2]}`, performance.now());
    if (b.sends.size > 12) b.sends.delete(b.sends.keys().next().value);
    send(JSON.stringify({ t: 'p', p }));
  };
  b.start = () =>
    new Promise((resolve) => {
      b.ws = PREVIEW ? new WebSocket(WS_URL, { headers: ORIGIN }) : new WebSocket(WS_URL);
      b.ws.onopen = () => {
        b.opened = true;
        send(JSON.stringify({ t: 'hi', card: { name, dept: 'TEST', colour: '#2d6a9f', style: 'neutral', skin: 0, duel: 1 } }));
        place();
        // 3.6 units a second (a walk) round the circle; standers only keep the line open
        b.timer = moving
          ? setInterval(() => {
              phase += (3.6 * (MOVE_MS / 1000)) / radius;
              place();
            }, MOVE_MS)
          : setInterval(() => send('ping'), KEEPALIVE_MS);
        resolve();
      };
      b.ws.onmessage = (e) => {
        const text = typeof e.data === 'string' ? e.data : '';
        b.gotMsgs++;
        b.gotBytes += text.length;
        if (text === 'pong') return;
        const msg = JSON.parse(text);
        if (msg.t === 'all') {
          b.id = msg.me;
          b.all = msg.who;
          byId.set(b.id, b);
        } else if (msg.t === 's') {
          const now = performance.now();
          for (const row of msg.s ?? []) {
            b.rows++;
            const from = byId.get(row[0]);
            const sent = from?.sends.get(`${row[1]},${row[3]}`);
            if (sent !== undefined) latencies.push(now - sent);
          }
          b.far += (msg.f ?? []).length;
        } else b.heard.push(msg);
      };
      b.ws.onclose = (e) => {
        b.closed = e.code;
        clearInterval(b.timer);
        resolve();
      };
      b.ws.onerror = () => {};
    });
  b.stop = () => {
    clearInterval(b.timer);
    if (b.ws && b.ws.readyState === WebSocket.OPEN) b.ws.close(1000, 'done');
  };
  everyBot.add(b);
  return b;
}

// ---------------------------------------------------------------- the load
if (PREVIEW) {
  // the game's own probe first: no room bound here, no bots
  const probe = await fetch(`${HTTP}/api/room`, { headers: ORIGIN }).then((r) => r.json()).catch(() => null);
  if (probe?.room !== true) throw new Error(`${HTTP}/api/room says ${JSON.stringify(probe)}: no room bound on this deploy`);
  console.log(`Preview room ${HTTP} (its 'pv' room): ${BOTS} bots for ${SECONDS} s round the spawn; open ${HTTP}/?net=do on a phone to walk among them`);
} else {
  const before = await stats();
  console.log(`room ${HTTP} lane '${LANE}': ${before.players} players, ${before.requests} requests counted today, boots ${before.boots}`);
}
const bots = Array.from({ length: BOTS }, (_, i) => bot(i, { moving: i < MOVERS }));
for (const b of bots) {
  await b.start();
  await sleep(20);
}
await sleep(2000); // everyone in: the measured window starts now
console.log(`${bots.filter((b) => b.opened && b.id).length}/${BOTS} joined (${MOVERS} moving at ${1000 / MOVE_MS}/s, ${BOTS - MOVERS} standing, ping every ${KEEPALIVE_MS / 1000} s)`);
const z = bots.map((b) => ({ sm: b.sentMsgs, sb: b.sentBytes, gm: b.gotMsgs, gb: b.gotBytes, rows: b.rows, far: b.far }));
const s0 = await stats();
latencies.length = 0;
const t0 = performance.now();
if (PREVIEW) {
  // a line every 30 s, so a long run shows it is alive (and stops at once on Ctrl+C)
  for (let left = SECONDS; left > 0; left -= 30) {
    await sleep(Math.min(30, left) * 1000);
    const open = bots.filter((b) => b.ws.readyState === WebSocket.OPEN).length;
    const closed = bots.filter((b) => b.closed !== null).map((b) => b.closed);
    console.log(`  ${Math.round((performance.now() - t0) / 1000)} s: ${open}/${BOTS} open${closed.length ? `, closed ${closed.join(',')}` : ''}, ${latencies.length} moves timed`);
  }
} else await sleep(SECONDS * 1000);
const secs = (performance.now() - t0) / 1000;
const s1 = await stats();
const sum = (f) => bots.reduce((a, b, k) => a + f(b, z[k]), 0);
const inMsgs = sum((b, o) => b.sentMsgs - o.sm);
const pings = sum((b, o) => (b.moving ? 0 : b.sentMsgs - o.sm));
const inBytes = sum((b, o) => b.sentBytes - o.sb);
const outMsgs = sum((b, o) => b.gotMsgs - o.gm);
const outBytes = sum((b, o) => b.gotBytes - o.gb);
const rows = sum((b, o) => b.rows - o.rows);
const far = sum((b, o) => b.far - o.far);
const reqHourAll = ((inMsgs / secs) * 3600) / PER_REQUEST;
const reqHourNoPing = (((inMsgs - pings) / secs) * 3600) / PER_REQUEST;
const fmt = (n, d = 1) => n.toLocaleString('en-IN', { maximumFractionDigits: d });
console.log(`\n== ${fmt(secs, 0)} s with ${BOTS} players ==`);
console.log(`in  (players to room): ${fmt(inMsgs / secs)} msg/s (${fmt(pings / secs, 2)} of them pings), ${fmt(inBytes / secs / BOTS)} bytes/s per player`);
console.log(`out (room to players): ${fmt(outMsgs / secs)} msg/s, ${fmt(outBytes / secs / BOTS)} bytes/s per player (${fmt(rows / secs)} exact rows/s, ${fmt(far / secs)} rough far rows/s)`);
if (!PREVIEW) console.log(`room's own count: in ${s1.stats.in - s0.stats.in}, out ${s1.stats.out - s0.stats.out}, flushes ${fmt((s1.stats.flushes - s0.stats.flushes) / secs)}/s, SQLite saves ${s1.stats.saves - s0.stats.saves}`);
console.log(`a move reaches the others in: median ${fmt(pct(latencies, 0.5), 0)} ms, 95% ${fmt(pct(latencies, 0.95), 0)} ms (${latencies.length} rows timed)`);
console.log(`requests/hour: ${fmt(reqHourAll, 0)} if pings are billed, ${fmt(reqHourNoPing, 0)} if not (+${BOTS * CONNECT_REQUESTS} per round of ${BOTS} joins)`);
console.log(`hours/day at the room's ${fmt(DAY_LIMIT, 0)} limit: ${fmt(DAY_LIMIT / reqHourAll)} h (pings billed) to ${fmt(DAY_LIMIT / reqHourNoPing)} h (not)`);
console.log(`JSON ${JSON.stringify({ bots: BOTS, movers: MOVERS, secs: Math.round(secs), inPerSec: inMsgs / secs, pingsPerSec: pings / secs, outPerSec: outMsgs / secs, inBytesPerPlayerSec: inBytes / secs / BOTS, outBytesPerPlayerSec: outBytes / secs / BOTS, p50: pct(latencies, 0.5), p95: pct(latencies, 0.95), reqHourAll, reqHourNoPing })}`);

// a duel invite crosses the room to its addressee alone, with only its five fields (an extra field is dropped)
{
  const [a, b] = [bots[MOVERS], bots[MOVERS + 1]];
  const d = { k: 'invite', id: 'abcde12345', g: 'pen', room: 'fghij67890', text: 'typed words' };
  a.ws.send(JSON.stringify({ t: 'duel', to: b.id, d }));
  await sleep(500);
  const got = b.heard.find((m) => m.t === 'duel');
  const others = bots.filter((x) => x !== b && x.heard.some((m) => m.t === 'duel')).length;
  console.log(`\nduel relay: ${got && got.from === a.id && got.d.id === d.id && !('text' in got.d) ? 'OK' : 'FAILED'} (to the addressee alone: ${others === 0}, fields ${got ? Object.keys(got.d).join(',') : '-'})`);
}

bots.forEach((b) => b.stop());
await sleep(1500);
if (PREVIEW) {
  // no /__test routes on a deploy: the hibernation checks are local only
  const dropped = bots.filter((b) => b.closed !== null && b.closed !== 1000 && b.closed !== 1005).map((b) => b.closed);
  const joined = bots.filter((b) => b.id).length;
  console.log(`\n${joined}/${BOTS} joined; closed by the room: ${dropped.length ? dropped.join(',') : 'none'}. Check Cloudflare: Workers & Pages, mvit-campus-room, Metrics.`);
  process.exit(joined === BOTS && dropped.length === 0 ? 0 : 1);
}
// ---------------------------------------------------------------- quiet: no timer, then hibernation
for (let k = 0; k < 20; k++) {
  const s = await stats();
  if (!s.timer) break;
  await sleep(500);
}
const quiet = await stats();
console.log(`\nempty room: ${quiet.players} players, timer pending: ${quiet.timer}, ${quiet.requests} requests counted today (saved to SQLite)`);

const spot = [12.34, 0, -56.78, 1.57, 2]; // sitting
const stander = bot(900, { moving: false, at: spot, name: 'Stander' });
await stander.start();
await sleep(1500); // the flush that keeps the place on the socket, then the far rows' second
let idle = await stats();
for (let k = 0; k < 20 && idle.timer; k++) {
  await sleep(500);
  idle = await stats();
}
const kept = idle.seats.find((s) => s.id === stander.id);
console.log(`one standing player: timer pending after settling: ${idle.timer}; seat on the socket: ${JSON.stringify(kept?.row)}`);
const woke = await stats('forget'); // memory gone, as after hibernation: rebuilt from the sockets alone
const rebuilt = woke.seats.find((s) => s.id === stander.id);
const late = bot(901, { moving: false, at: [0, 0, 0, 0, 0], name: 'Latecomer' });
await late.start();
await sleep(600);
const seen = late.all?.find((w) => w[0] === stander.id);
const same = JSON.stringify(seen?.[2]) === JSON.stringify(spot) && seen?.[1]?.name === 'Stander';
late.ws.send(JSON.stringify({ t: 'duel', to: stander.id, d: { k: 'invite', id: 'klmno12345', g: 'league', room: 'pqrst67890' } }));
await sleep(500);
const reached = stander.heard.some((m) => m.t === 'duel' && m.from === late.id);
console.log(`after the rebuild (boots ${idle.boots} -> ${woke.boots}): seat ${JSON.stringify(rebuilt?.row)}; a newcomer sees the stander at ${JSON.stringify(seen?.[2])}: ${same ? 'INTACT' : 'LOST'}; the stander's socket still gets messages: ${reached}`);
stander.stop();
late.stop();
await sleep(500);
process.exit(same && reached && !quiet.timer && !idle.timer ? 0 : 1);

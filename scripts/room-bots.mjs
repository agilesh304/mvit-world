// 50 campus bots against the campus room (workers/campus-room), for a LOCAL `wrangler dev` only: Node 24's own WebSocket, no npm installs.
//
//   npx wrangler dev -c workers/campus-room/wrangler.jsonc --port 8790 --var ROOM_TEST:1
//   node scripts/room-bots.mjs [--bots 50] [--movers 15] [--seconds 60] [--host 127.0.0.1:8790]
//
// Movers walk circles and send their place 4 times a second; the rest stand and say `ping` every 10 s (answered by the runtime). It prints
// what went in and out, bytes per player, the delay of a move to the others, and the requests an hour and hours a day that projects to on
// the free plan. Then it checks hibernation: a standing player's place survives the room being rebuilt from its sockets (`/__test/forget`,
// as after hibernation), and a quiet room holds no timer. Never point it at a live address.
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const BOTS = Number(arg('bots', 50));
const MOVERS = Number(arg('movers', 15));
const SECONDS = Number(arg('seconds', 60));
const HOST = arg('host', '127.0.0.1:8790');
const LANE = 'pv';
if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(HOST)) throw new Error('room-bots runs against a local wrangler dev only');
const WS_URL = `ws://${HOST}/api/room?lane=${LANE}`;
const HTTP = `http://${HOST}`;
const MOVE_MS = 250;
const KEEPALIVE_MS = 10000;
const DAY_LIMIT = 65000; // the live room's `refuse` limit (roomCore.ts ROOM_LIMITS)
const PER_REQUEST = 20;
const CONNECT_REQUESTS = 2;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const stats = async (path = 'stats') => (await fetch(`${HTTP}/__test/${path}?lane=${LANE}`)).json();
const pct = (xs, p) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * p))] : NaN);

/** Room ids to bots, and each mover's recent sends (to time how long a move takes to reach the others) */
const byId = new Map();
const latencies = [];

function bot(i, { moving, at = null, name = `Bot ${i}` }) {
  const b = { i, moving, id: null, ws: null, sentMsgs: 0, sentBytes: 0, gotMsgs: 0, gotBytes: 0, rows: 0, far: 0, sends: new Map(), heard: [], all: null, timer: 0, opened: false, closed: null };
  const cx = at ? at[0] : (Math.random() - 0.5) * 240;
  const cz = at ? at[2] : (Math.random() - 0.5) * 240;
  const radius = 8 + Math.random() * 12;
  let phase = Math.random() * Math.PI * 2;
  const send = (text) => {
    if (b.ws.readyState !== WebSocket.OPEN) return;
    b.ws.send(text);
    b.sentMsgs++;
    b.sentBytes += text.length;
  };
  const r2 = (n) => Math.round(n * 100) / 100;
  const place = () => {
    const p = at ?? [r2(cx + Math.cos(phase) * radius), 0, r2(cz + Math.sin(phase) * radius), r2(phase + Math.PI / 2), 0];
    b.sends.set(`${p[0]},${p[2]}`, performance.now());
    if (b.sends.size > 12) b.sends.delete(b.sends.keys().next().value);
    send(JSON.stringify({ t: 'p', p }));
  };
  b.start = () =>
    new Promise((resolve) => {
      b.ws = new WebSocket(WS_URL);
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
    if (b.ws.readyState === WebSocket.OPEN) b.ws.close(1000, 'done');
  };
  return b;
}

// ---------------------------------------------------------------- the load
const before = await stats();
console.log(`room ${HTTP} lane '${LANE}': ${before.players} players, ${before.requests} requests counted today, boots ${before.boots}`);
const bots = Array.from({ length: BOTS }, (_, i) => bot(i, { moving: i < MOVERS }));
for (const b of bots) {
  await b.start();
  await sleep(20);
}
console.log(`${bots.filter((b) => b.opened && b.id).length}/${BOTS} joined (${MOVERS} moving at ${1000 / MOVE_MS}/s, ${BOTS - MOVERS} standing, ping every ${KEEPALIVE_MS / 1000} s)`);
await sleep(2000); // everyone in: the measured window starts now
const z = bots.map((b) => ({ sm: b.sentMsgs, sb: b.sentBytes, gm: b.gotMsgs, gb: b.gotBytes, rows: b.rows, far: b.far }));
const s0 = await stats();
latencies.length = 0;
const t0 = performance.now();
await sleep(SECONDS * 1000);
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
console.log(`room's own count: in ${s1.stats.in - s0.stats.in}, out ${s1.stats.out - s0.stats.out}, flushes ${fmt((s1.stats.flushes - s0.stats.flushes) / secs)}/s, SQLite saves ${s1.stats.saves - s0.stats.saves}`);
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

import type { Wall } from '../ride/rideGround';
import type { OutGround } from './outside';
import { BRIDGES, ENDS, MOUTH, OPENINGS, RAILS, ROAD, SERVICE, SHUT, SLIP, VILLAGE, along, at, heightAt, inTown, isOpen, offRoad, onBeside, railOff, sideLimit, type Along, type Off, type Spot } from './route';
import { POSTS } from './roadside';

/**
 * The highway under a rider's wheels, on its own numbers (route.ts): what is tar, how high it is, and what stands in the way: the middle's kerb, the rails and
 * parapets, the barricades, the posts of the signs, and the hedge or the shops' footpath a long way out. Free ground everywhere else: nothing here steers, holds or pulls anybody. Pure
 */
/** How far one can stray from the village road (its stalls and lamps stand at the kerb: lane.ts), past the village, and from the service road */
const STRAY = { shops: 4.6, fields: 9, service: 6.5 } as const;
const _a: Along = { s: 0, d: 0 };
const _o: Off = { off: 0, x: 0, z: 0, at: 0 };
const _p: Spot = { x: 0, z: 0, yaw: 0, gap: 0, y: 0 };
const _e: Edge = { room: 0, nx: 0, nz: 0 };
interface Edge {
  room: number;
  nx: number;
  nz: number;
}
const { from: M0, to: M1 } = MOUTH;
/** Behind the junction, where only the highway's own coordinates count */
const FAR_Z = SHUT.south + 40;

/** The nearest way back in, and how far inside one is */
function edge(x: number, z: number, out: Edge): Edge {
  out.room = -Infinity;
  const take = (room: number, nx: number, nz: number) => {
    if (room > out.room) [out.room, out.nx, out.nz] = [room, nx, nz];
  };
  if (x < -290 || z > 300) {
    const { s, d } = along(x, z, _a);
    const wide = sideLimit(s, d) - Math.abs(d);
    const long = Math.min(s - ENDS.from, ENDS.to - s);
    at(s, 0, _p);
    if (wide < long) take(wide, -Math.sign(d) * Math.cos(_p.yaw), Math.sign(d) * Math.sin(_p.yaw));
    else {
      const way = s - ENDS.from < ENDS.to - s ? 1 : -1;
      take(long, Math.sin(_p.yaw) * way, Math.cos(_p.yaw) * way);
    }
  }
  if (z < FAR_Z) {
    // the road past the gate, up to the barricade east of it
    const v = offRoad(VILLAGE, x, z, _o);
    const stray = x > -165 ? STRAY.shops : Math.min(STRAY.fields, STRAY.shops + (-165 - x) * 0.1);
    const side = v.off > 1e-4 ? 1 / v.off : 0;
    if (stray - v.off < SHUT.east - x) take(stray - v.off, (v.x - x) * side, (v.z - z) * side);
    else take(SHUT.east - x, -1, 0);
    // out of the gate onto it
    const [dx, dz] = [M1[0] - M0[0], M1[1] - M0[1]];
    const t = Math.max(0, Math.min(1, ((x - M0[0]) * dx + (z - M0[1]) * dz) / (dx * dx + dz * dz)));
    const [mx, mz] = [M0[0] + dx * t - x, M0[1] + dz * t - z];
    const m = Math.hypot(mx, mz);
    take(MOUTH.half - m, m > 1e-4 ? mx / m : 0, m > 1e-4 ? mz / m : 0);
    if (x < -290) {
      const e = offRoad(SERVICE, x, z, _o);
      const k = e.off > 1e-4 ? 1 / e.off : 0;
      if (STRAY.service - e.off < SHUT.south - z) take(STRAY.service - e.off, (e.x - x) * k, (e.z - z) * k);
      else take(SHUT.south - z, 0, -1);
    }
  }
  return out;
}

/** Half the width of the tar at `s`, from the middle: the carriageway, and at the hairpin all the way over to the service road */
const inSlip = (s: number, d: number) => d > 0 && s > SLIP.from && s < SLIP.to && d < 17;

export function roadGround(): OutGround {
  const walls = (x: number, z: number, r: number, out: Wall[]): number => {
    let n = 0;
    const put = (nx: number, nz: number, depth: number) => {
      const w = (out[n++] ??= { nx: 0, nz: 0, depth: 0 });
      w.nx = nx;
      w.nz = nz;
      w.depth = depth;
    };
    if (x < -280 || z > 300) {
      const { s, d } = along(x, z, _a);
      const { yaw, gap } = at(s, 0, _p);
      const [lx, lz] = [Math.cos(yaw), -Math.sin(yaw)];
      const beside = Math.abs(d);
      const way = d < 0 ? -1 : 1;
      // the middle, between its openings
      const kerb = gap - ROAD.half + r - beside;
      if (kerb > 0) {
        let past = Infinity;
        let turn = 1;
        for (const o of OPENINGS) {
          // how far into the kerb's end one is, from the side of the opening
          const e = Math.abs(s - o.s) - o.half + r;
          if (Math.abs(e) < Math.abs(past)) [past, turn] = [e, s < o.s ? 1 : -1];
        }
        if (past > 0) {
          if (past < kerb) put(Math.sin(yaw) * turn, Math.cos(yaw) * turn, past);
          else put(lx * way, lz * way, kerb);
        }
      }
      const rail = railOff(gap);
      const off = beside - rail;
      if (Math.abs(off) < r + 0.09) for (const q of RAILS) if (q.side === way && s > q.from && s < q.to) {
        const to = (off < 0 ? -1 : 1) * way;
        put(lx * to, lz * to, r + 0.09 - Math.abs(off));
        break;
      }
      for (const q of POSTS) {
        if (q.s < s - 9) continue;
        if (q.s > s + 9) break;
        const [qx, qz] = [x - q.x, z - q.z];
        const far = Math.hypot(qx, qz);
        if (far < r + q.r) put(far > 1e-4 ? qx / far : 1, far > 1e-4 ? qz / far : 0, r + q.r - far);
      }
    }
    const e = edge(x, z, _e);
    if (e.room < r) put(e.nx, e.nz, Math.min(1.5, r - e.room));
    return n;
  };
  return {
    walls,
    room: (x, z) => edge(x, z, _e).room,
    height(x, z) {
      if (z < 400) return 0;
      const { s, d } = along(x, z, _a);
      if (!BRIDGES.some((b) => Math.abs(s - b.s) < 160)) return 0;
      const high = heightAt(s);
      const past = Math.abs(d) - railOff(at(s, 0, _p).gap) - 0.12;
      // no rail at the foot of a climb: there the shoulder runs down to the field
      return past < 0 ? high : high < 0.62 && past < 2.4 ? high * (1 - past / 2.4) : 0;
    },
    paved(x, z) {
      if (x < -280 || z > 300) {
        const { s, d } = along(x, z, _a);
        const { gap } = at(s, 0, _p);
        const beside = Math.abs(d) - gap;
        if (Math.abs(beside) < ROAD.half + 0.25 || (beside < 0 && isOpen(s)) || inSlip(s, d) || onBeside(s, d)) return true;
      }
      if (z > FAR_Z) return false;
      return offRoad(VILLAGE, x, z, _o).off < ROAD.village + 0.3 || (x < -290 && offRoad(SERVICE, x, z, _o).off < ROAD.service + 0.3) || (x > -45 && x < -32 && z < 198);
    },
    // the shops stand between a rider and the lens behind them; the barriers and parapets are low
    free(x, z, r) {
      if (x > -280 && z < 300) return true;
      const { s, d } = along(x, z, _a);
      return !inTown(s) || (x > -330 && z < 330) || Math.abs(d) < sideLimit(s, d) + 2.6 - r;
    },
  };
}

import React from 'react';
import { Html } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { toCampus, units } from './build/mainBlock/footprint';
import { BOARD, DESK_FRONT, DESK_TOP, EST, HEIGHTS, LIFT_DOORS, WING_DOORS } from './build/mainBlock/lobbyPlan';
import { WING_IDS, type Wing } from '../data/mainBlockRooms';
import type { P2 } from './geo';

/** Within the lobby: nothing in it answers a tap from the courtyard */
const TAP_DISTANCE = 9;
const FLOOR = HEIGHTS.floor;

/** An unseen box round something that stands along a line of the plan (metres), `thick` deep */
const box = (a: P2, e: P2, height: number, thick: number) => {
  const [p, q] = [toCampus(a), toCampus(e)];
  return {
    position: [(p[0] + q[0]) / 2, units(FLOOR + height / 2), (p[1] + q[1]) / 2] as [number, number, number],
    turn: Math.atan2(-(q[1] - p[1]), q[0] - p[0]),
    size: [Math.hypot(q[0] - p[0], q[1] - p[1]) + units(0.1), units(height), units(thick)] as [number, number, number],
  };
};
const [l1, l2] = LIFT_DOORS;
const half: P2 = [((l2[0] - l1[0]) / 2) * 0.4, ((l2[1] - l1[1]) / 2) * 0.4];
export const LOBBY_TAPS = {
  directory: box(BOARD.a, BOARD.e, BOARD.h, 0.4),
  // both doors and the plate between them
  lift: box([l1[0] - half[0], l1[1] - half[1]], [l2[0] + half[0], l2[1] + half[1]], EST.lifts.head + 0.4, 0.5),
} as const;
/** The reception's long side, only while a Secret Santa Parcel waits on it (seasons/christmas/fun.ts) */
export const DESK_TAP = box(DESK_FRONT[2], DESK_FRONT[3], DESK_TOP + 0.35, 0.7);
/** The closed doors at the ends of the corridors */
export const WING_TAPS = Object.fromEntries(WING_IDS.map((w) => [w, box(WING_DOORS[w].a, WING_DOORS[w].e, EST.doors.top, 0.4)])) as Record<Wing, ReturnType<typeof box>>;

/**
 * Tapping the directory board, the lifts or a corridor's closed doors in the main block's lobby. The things themselves belong to the static campus (build/mainBlock/lobby.ts):
 * nothing here is ever drawn. `parcel`: Christmas week's desk, and `label` the tag over it (HTML, so no draw call) while the player is inside
 */
export const LobbyLayer: React.FC<{ onDirectory: () => void; onLift: () => void; onWing: (wing: Wing) => void; parcel?: { label: string | null; open: () => void } | null }> = ({ onDirectory, onLift, onWing, parcel = null }) => {
  const press = (open: () => void) => (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 6 || e.distance > TAP_DISTANCE) return; // a camera drag that ended here, or a look in from outside
    e.stopPropagation();
    open();
  };
  return (
    <group>
      {([[LOBBY_TAPS.directory, onDirectory], [LOBBY_TAPS.lift, onLift], ...WING_IDS.map((w) => [WING_TAPS[w], () => onWing(w)] as const), ...(parcel ? [[DESK_TAP, parcel.open] as const] : [])] as const).map(([t, open], i) => (
        <mesh key={i} visible={false} position={t.position} rotation={[0, t.turn, 0]} onClick={press(open)}>
          <boxGeometry args={t.size} />
        </mesh>
      ))}
      {parcel?.label && (
        <group position={[DESK_TAP.position[0], units(FLOOR + DESK_TOP + 0.62), DESK_TAP.position[2]]}>
          <Html center zIndexRange={[8, 0]}>
            <button type="button" data-ui-control="true" onClick={parcel.open} className="call-bubble parcel-tag pointer-events-auto">
              {parcel.label}
            </button>
          </Html>
        </group>
      )}
    </group>
  );
};

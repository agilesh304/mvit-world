import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  APJ_SPACE_SPEC, APJ_TERRACE, STRIPED_LAWN, apjSector, AUDITORIUM_SPEC, BACK_GATE, BLUE_SHEDS, BUS_YARD_LOT, CLAY_COURT, COURTYARD_SPEC, DISTRICTS, GAZEBO_GARDEN, GAZEBO_SPEC, HOSTEL_BLOCKS, JUNCTION_PLAZA,
  MAIN_BLOCK_OUTLINE, MAIN_BLOCK_PROW, NORTH_HOSTEL_BLOCKS, OTHER_BLOCKS, PARKING_LOT, PARK_SPEC, POND_SPEC, ROAD_SPLINES, ROTUNDA_SPEC, STAIR_TOWERS, SPORTS_GROUND,
  SPORTS_GROUND_SPEC, splinePoints, type DistrictZone,
} from '../core/world/layout';
import { placeLabel, useCopy } from '../core/copy/VibeContext';
import { useStore } from '../core/activities/store';
import type { ActivitySession } from '../core/activities/types';
import { outNow, outPlan } from '../core/highway/outside';
import { NEWS_STANDS, SMALL_CANTEEN_SITE } from '../core/world/newsStands';
import { PEN_BENCH } from '../core/world/penBench';
import { nearestPlayable, travelTo, type Playable } from '../core/world/playables';
import type { P2 } from '../core/world/geo';
import { ARCH_GATE, AVENUE_PATH, AVENUE_WIDTH, FLOORS, GATE_HALF, GATE_PLANTERS, HOSPITAL, PLAZA, ROAD_END, SECTION, TEMPLE, WEST_ROAD_END, atHospital, avenueSide, avenueTrees } from '../core/world/south/avenue';
import { OSM_CREDIT, OSM_ROADS } from '../core/world/south/osmRoads';
import { EAST_POND, SHELL_LANES, SOUTH_BLOCKS, shellFootprints } from '../core/world/south/shell';
import { YARD, YARD_PAVING } from '../core/world/south/yard';
import { toCampus } from '../core/world/build/mainBlock/footprint';
import { BENCHES, BOARD, CORRIDORS, DESK_BACK, DESK_FRONT, GLASS_LINES, INNER_COLUMNS, LIFT_HALL, LIFT_WALL, NAME_WALL, RING, ROOM } from '../core/world/build/mainBlock/lobbyPlan';
import { WING_COLOURS } from '../core/data/mainBlockRooms';

type LivePosition = React.MutableRefObject<{ x: number; y: number; z: number }>;

const pts = (p: readonly P2[]) => p.map(([x, z]) => `${x.toFixed(1)},${z.toFixed(1)}`).join(' ');

/** The roads outside and the village, each kind as one path: they never change, and there are many of them */
const line = (p: readonly P2[], close = '') => `M${p.map(([x, z]) => `${x.toFixed(1)},${z.toFixed(1)}`).join('L')}${close}`;
const OUTSIDE = {
  lanes: [...OSM_ROADS.filter((r) => r.rank === 0).map((r) => r.path), ...SHELL_LANES.map((l) => l.path)].map((p) => line(p)).join(''),
  roads: OSM_ROADS.filter((r) => r.rank > 0).map((r) => line(r.path)).join(''),
  avenue: line(AVENUE_PATH),
  brick: line(avenueSide((SECTION.kerb + SECTION.wall) / 2, PLAZA.z1, ROAD_END, 8)),
  /** the junction's concrete, the hospital's south yard, the forecourt, the gate's mouth */
  floors: [FLOORS.junction, FLOORS.yard, FLOORS.forecourt, [...GATE_PLANTERS.west, ...[...GATE_PLANTERS.east].reverse()]].map((p) => line(p, 'Z')).join(''),
  houses: shellFootprints().filter((f) => f.id.startsWith('house') || f.id === 'rusi' || f.id === 'melting-mouth').map((f) => line(f.pts, 'Z')).join(''),
};
const AVENUE_TREETOPS = avenueTrees(1);
/** The college's plaza, and the hospital's canopy over its deck */
const COLLEGE_PLAZA = pts([...avenueSide(SECTION.kerb, PLAZA.z0, PLAZA.z1, 10), [0, PLAZA.z1], [0, PLAZA.z0]]);
const PONDS = [...PLAZA.ponds.map((p) => p.edge), ...PLAZA.beds.filter((b) => b.kind === 'lotus').map((b) => Array.from({ length: 8 }, (_, i): P2 => [b.x + b.r * Math.cos(((i + 0.5) * Math.PI) / 4), b.z + b.r * Math.sin(((i + 0.5) * Math.PI) / 4)]))].map((p) => line(p, 'Z')).join('');
/** The brick yard round the globe; before the college's wall the rose tower, the white stairs and the east wing's round end, then the terracotta frame */
const YARD_BRICKS = Object.values(YARD_PAVING).map((p) => line(p, 'Z')).join('');
const YARD_BLOCKS = [YARD.tower, YARD.stairs, YARD.round].map((q) => { const z1 = 'z1' in q ? q.z1 : YARD.wall; return `M${q.x0},${q.z0}H${q.x1}V${z1}H${q.x0}Z`; }).join('');
const YARD_FRAME = line([[YARD.frame.east, YARD.frame.z], [YARD.frame.x, YARD.frame.z], [YARD.frame.x, YARD.frame.south]]);
const CANOPY = pts([atHospital(-HOSPITAL.half, -HOSPITAL.deep), atHospital(HOSPITAL.half, -HOSPITAL.deep), atHospital(HOSPITAL.half, 1.6), atHospital(-HOSPITAL.half, 1.6)]);

/** The plan itself, drawn from the same measurements as the 3D campus (the film's map in the corner draws it too: teaser/FilmCompositor.ts) */
export const CampusPlan: React.FC = React.memo(() => {
  const roads = useMemo(() => ROAD_SPLINES.map((r) => ({ id: r.id, d: pts(splinePoints(r.points, 40).filter((p) => r.id !== 'west-road' || p[1] < WEST_ROAD_END)), w: r.width })), []);
  const [ax, , az] = AUDITORIUM_SPEC.position;
  const [aw, ad] = AUDITORIUM_SPEC.colliderSize;
  return (
    <g strokeLinejoin="round">
      <rect x={-260} y={-300} width={520} height={600} fill="#7d8f5c" />
      <g fill="none" stroke="#59605f">
        <path d={OUTSIDE.lanes} strokeWidth={3.4} stroke="#6d716c" />
        <path d={OUTSIDE.roads} strokeWidth={6.4} />
        <path d={OUTSIDE.floors} fill="#6d716c" stroke="none" />
        <path d={OUTSIDE.brick} strokeWidth={SECTION.wall - SECTION.kerb} stroke="#a9705e" />
        <path d={OUTSIDE.avenue} strokeWidth={AVENUE_WIDTH} />
      </g>
      <path d={OUTSIDE.houses} fill="#c5b99f" />
      <polygon points={COLLEGE_PLAZA} fill="#dbc7a0" />
      <polygon points={pts(EAST_POND)} fill="#4d8a8c" />
      <polygon points={pts(PARK_SPEC.outline)} fill="#8fa566" />
      <path d={YARD_BRICKS} fill="#dbc7a0" />
      <circle cx={PARK_SPEC.statue[0]} cy={PARK_SPEC.statue[2]} r={PARK_SPEC.plazaRadius} fill="#dbc7a0" />
      <circle cx={PARK_SPEC.statue[0]} cy={PARK_SPEC.statue[2]} r={YARD.island} fill="#8fa566" stroke="#f6f3ec" strokeWidth={0.5} />
      <polygon points={pts(GAZEBO_GARDEN)} fill="#8fa566" />
      <polygon points={pts(BUS_YARD_LOT)} fill="#d8c19a" />
      <polygon points={pts(SPORTS_GROUND)} fill="#b8754c" stroke="#9aa35e" strokeWidth={2.4} />
      <polyline points={pts(SPORTS_GROUND_SPEC.path)} fill="none" stroke="#cfc6b4" strokeWidth={SPORTS_GROUND_SPEC.pathWidth} />
      {BLUE_SHEDS.map(([x, z, w, d]) => (
        <rect key={`${x},${z}`} x={x - w / 2} y={z - d / 2} width={w} height={d} fill="#3c79ad" stroke="#d8d9d6" strokeWidth={0.6} />
      ))}
      <polygon points={pts(CLAY_COURT)} fill="#c98a58" />
      <polygon points={pts(POND_SPEC.shore)} fill="#8fae62" />
      {roads.map((r) => (
        <polyline key={r.id} points={r.d} fill="none" stroke="#59605f" strokeWidth={r.w} />
      ))}
      <polygon points={pts(JUNCTION_PLAZA)} fill="#59605f" />
      <polygon points={pts(PARKING_LOT.outline)} fill="#b9b3a6" />
      <polygon points={pts(APJ_TERRACE)} fill="#c27a60" />
      <polygon points={pts(STRIPED_LAWN)} fill="#7fa04a" stroke="#c27a60" strokeWidth={1.2} />
      <circle cx={APJ_SPACE_SPEC.center[0]} cy={APJ_SPACE_SPEC.center[2]} r={APJ_SPACE_SPEC.plazaRadius} fill="#dbb796" />
      <polygon points={pts(apjSector(APJ_SPACE_SPEC.plazaRadius, APJ_SPACE_SPEC.deckOuter, APJ_SPACE_SPEC.a0, APJ_SPACE_SPEC.a1, 12))} fill="#4a5054" />
      <circle r={COURTYARD_SPEC.outerRadius} fill="#dbb796" />
      <circle r={COURTYARD_SPEC.curbRadius} fill="#8fa566" />
      <circle r={1.8} fill="#6c7377" />
      {[...HOSTEL_BLOCKS, ...NORTH_HOSTEL_BLOCKS, ...OTHER_BLOCKS, ...SOUTH_BLOCKS].map((b) => (
        <polygon key={b.id} points={pts(b.pts)} fill="#c9cdca" stroke="#8e9794" strokeWidth={0.6} />
      ))}
      <path d={YARD_BLOCKS} fill="#c9cdca" stroke="#8e9794" strokeWidth={0.6} />
      <path d={YARD_FRAME} fill="none" stroke="#b4573a" strokeWidth={1.2} />
      <rect x={YARD.canteen.x0} y={YARD.canteen.z0} width={YARD.canteen.x1 - YARD.canteen.x0} height={YARD.wall - YARD.canteen.z0} fill="#1f7a45" stroke="#f6f3ec" strokeWidth={0.5} />
      <polygon points={CANOPY} fill="#6b7073" />
      <rect x={TEMPLE.x0} y={TEMPLE.z0} width={TEMPLE.x1 - TEMPLE.x0} height={TEMPLE.z1 - TEMPLE.z0} fill="#e2b04a" stroke="#f6f3ec" strokeWidth={0.6} />
      <path d={PONDS} fill="#5f8f5a" stroke="#3a4046" strokeWidth={0.5} />
      <circle cx={PLAZA.fountain.x} cy={PLAZA.fountain.z} r={PLAZA.fountain.r} fill="#5f8f5a" stroke="#3a4046" strokeWidth={0.5} />
      {AVENUE_TREETOPS.map((t) => (
        <circle key={`${t.x},${t.z}`} cx={t.x} cy={t.z} r={1.9} fill="#5f7f3c" />
      ))}
      <rect x={-GATE_HALF} y={-ARCH_GATE.depth / 2 - 0.4} width={GATE_HALF * 2} height={ARCH_GATE.depth + 0.8} fill="#b4573a" transform={`translate(${ARCH_GATE.x} ${ARCH_GATE.z}) rotate(${(-ARCH_GATE.rot * 180) / Math.PI})`} />
      <polygon points={pts(MAIN_BLOCK_OUTLINE)} fill="#f6f3ec" stroke="#8e9794" strokeWidth={0.8} />
      {STAIR_TOWERS.map((t) => (
        <circle key={`${t.x}`} cx={t.x} cy={t.z} r={t.r} fill="#f6f3ec" stroke="#8e9794" strokeWidth={0.8} />
      ))}
      <polygon points={pts(MAIN_BLOCK_PROW)} fill="#8a1f33" />
      <polygon points={pts(BACK_GATE.outline)} fill="#8a1f33" />
      <circle cx={ROTUNDA_SPEC.position[0]} cy={ROTUNDA_SPEC.position[2]} r={ROTUNDA_SPEC.discRadius} fill="#8a1f33" />
      <rect x={ax - aw / 2} y={az - ad / 2} width={aw} height={ad} fill="#31566e" />
      <circle cx={GAZEBO_SPEC.position[0]} cy={GAZEBO_SPEC.position[2]} r={3.6} fill="#f2e8cf" stroke="#b5634a" strokeWidth={0.8} />
      {NEWS_STANDS.map((s) => (
        <rect key={s.id} x={s.position[0] - 1.3} y={s.position[2] - 1.3} width={2.6} height={2.6} rx={0.5} fill="#f0c51c" stroke="#1c2328" strokeWidth={0.5} />
      ))}
      <rect x={SMALL_CANTEEN_SITE.position[0] - 1.5} y={SMALL_CANTEEN_SITE.position[2] - 1.7} width={3} height={3.4} rx={0.5} fill="#c22349" stroke="#fff" strokeWidth={0.6} />
      <g transform={`translate(${PEN_BENCH.x} ${PEN_BENCH.z}) rotate(-40)`}>
        <rect x={-1.9} y={-1.3} width={3.8} height={2.6} rx={0.5} fill="#8f574c" stroke="#fff" strokeWidth={0.5} />
        <path d="M-1.1,0.3 L1.1,-0.3" stroke="#f0c51c" strokeWidth={0.7} strokeLinecap="round" />
      </g>
    </g>
  );
});

const plan = (p: readonly P2[]) => p.map(toCampus).map(([x, z]) => `${x.toFixed(2)},${z.toFixed(2)}`).join(' ');
/**
 * The main block's ground floor, over the tower on the minimap while you walk in it: the same walls, desk, benches and corridors as the room
 * itself (build/mainBlock/lobbyPlan.ts). The big map and the film keep the plan above as it is
 */
const LobbyPlan: React.FC = React.memo(() => {
  const [cx, cz] = toCampus(RING.centre);
  const ringR = Math.hypot(...((q: P2): P2 => [q[0] - cx, q[1] - cz])(toCampus([RING.centre[0] + (RING.inner + RING.outer) / 2, RING.centre[1]])));
  return (
    <g strokeLinejoin="round" strokeLinecap="round" fill="none">
      <polygon points={plan(ROOM)} fill="#efeadf" stroke="#4a5358" strokeWidth={0.5} />
      {(['A', 'B', 'C'] as const).map((w) => (
        <polygon key={w} points={plan(CORRIDORS[w])} fill={WING_COLOURS[w]} fillOpacity={0.75} />
      ))}
      <polygon points={plan(LIFT_HALL)} fill={WING_COLOURS.B} fillOpacity={0.35} />
      <circle cx={cx} cy={cz} r={ringR} stroke="#4f555c" strokeWidth={0.42} />
      <polygon points={plan([...DESK_FRONT, ...[...DESK_BACK].reverse()])} fill="#23282c" />
      {BENCHES.map((b, i) => (
        <polygon key={i} points={plan(b)} fill="#3b4248" />
      ))}
      {INNER_COLUMNS.map((c) => {
        const [x, z] = toCampus(c);
        return <circle key={`${x}`} cx={x} cy={z} r={0.3} fill="#8fa3c0" />;
      })}
      <polyline points={plan([BOARD.a, BOARD.e])} stroke="#e2466a" strokeWidth={0.5} />
      <polyline points={plan(LIFT_WALL)} stroke="#6d4b3a" strokeWidth={0.7} />
      <polyline points={plan(NAME_WALL)} stroke="#f08a4b" strokeWidth={0.5} />
      <polyline points={plan(GLASS_LINES.left)} stroke="#6fb6cf" strokeWidth={0.45} />
      <polyline points={plan(GLASS_LINES.right)} stroke="#6fb6cf" strokeWidth={0.45} />
    </g>
  );
});

/** Arrow that follows the player without going through React state */
function usePlayerMarker(playerPosRef: LivePosition, headingDeg: number, svg: React.RefObject<SVGSVGElement | null> | null, span: number) {
  const marker = useRef<SVGGElement>(null);
  const heading = useRef(headingDeg);
  heading.current = headingDeg;
  useEffect(() => {
    const update = () => {
      const { x, z } = playerPosRef.current;
      if (!Number.isFinite(x) || !Number.isFinite(z)) return;
      marker.current?.setAttribute('transform', `translate(${x.toFixed(2)} ${z.toFixed(2)}) rotate(${(-heading.current).toFixed(1)})`);
      svg?.current?.setAttribute('viewBox', `${(x - span).toFixed(2)} ${(z - span).toFixed(2)} ${span * 2} ${span * 2}`);
    };
    update();
    const id = window.setInterval(update, 80);
    return () => window.clearInterval(id);
  }, [playerPosRef, svg, span]);
  return marker;
}

/** Where the running activity sends you. On the minimap (`span` > 0) it waits at the edge while the target is outside the picture */
const TargetDot: React.FC<{ session: ActivitySession | null; playerPosRef: LivePosition; span: number; scale: number }> = ({ session, playerPosRef, span, scale }) => {
  const dot = useRef<SVGGElement>(null);
  useEffect(() => {
    if (!session) return;
    const update = () => {
      const target = session.status.get()?.target;
      dot.current?.setAttribute('visibility', target ? 'visible' : 'hidden');
      if (!target) return;
      const { x, z } = playerPosRef.current;
      const keep = (v: number, centre: number) => (span ? Math.min(centre + span - 5 * scale, Math.max(centre - span + 5 * scale, v)) : v);
      dot.current?.setAttribute('transform', `translate(${keep(target.x, x).toFixed(2)} ${keep(target.z, z).toFixed(2)}) scale(${scale})`);
    };
    update();
    const id = window.setInterval(update, 80);
    return () => window.clearInterval(id);
  }, [session, playerPosRef, span, scale]);
  if (!session) return null;
  return (
    <g ref={dot} visibility="hidden">
      <circle r={4} fill="#c22349" stroke="#fff" strokeWidth={1.4} />
      <circle r={1.3} fill="#fff" />
    </g>
  );
};

const Dot: React.FC<{ r: number; colour: string }> = ({ r, colour }) => <circle r={r} fill={colour} stroke="#fff" strokeWidth={r * 0.34} />;
/**
 * What can be played now, in the colours of the rings on the ground (core/world/playables.ts). On the minimap (`span` > 0) the nearest one waits
 * at the edge while it is outside the picture; the others are only drawn where they are, so the edge never fills with dots
 */
const PlayDots: React.FC<{ plays: readonly Playable[]; playerPosRef: LivePosition; span: number; r: number }> = ({ plays, playerPosRef, span, r }) => {
  const edge = useRef<SVGGElement>(null);
  const [nearest, setNearest] = useState<string | null>(null);
  useEffect(() => {
    if (!span) return;
    const update = () => {
      const { x, z } = playerPosRef.current;
      const near = nearestPlayable(x, z, plays);
      const out = near && Math.max(Math.abs(near.play.x - x), Math.abs(near.play.z - z)) > span - r;
      setNearest(out ? near.play.id : null);
      if (!out) return;
      const keep = (v: number, centre: number) => Math.min(centre + span - r * 1.5, Math.max(centre - span + r * 1.5, v));
      edge.current?.setAttribute('transform', `translate(${keep(near.play.x, x).toFixed(2)} ${keep(near.play.z, z).toFixed(2)})`);
    };
    update();
    const id = window.setInterval(update, 80);
    return () => window.clearInterval(id);
  }, [plays, playerPosRef, span, r]);
  const far = plays.find((p) => p.id === nearest);
  return (
    <g data-plays={plays.length}>
      {plays.map((p) => (
        <g key={p.id} transform={`translate(${p.x.toFixed(2)} ${p.z.toFixed(2)})`}>
          <Dot r={r} colour={p.colour} />
        </g>
      ))}
      <g ref={edge} visibility={far ? 'visible' : 'hidden'}>
        <Dot r={r * 0.86} colour={far?.colour ?? '#fff'} />
      </g>
    </g>
  );
};

const PlayerArrow: React.FC<{ markerRef: React.RefObject<SVGGElement | null>; scale: number }> = ({ markerRef, scale }) => (
  <g ref={markerRef}>
    <g transform={`scale(${scale})`}>
      <path d="M0,-5 L3.6,4 L0,2 L-3.6,4 Z" fill="#f0c51c" stroke="#1c2328" strokeWidth={1} strokeLinejoin="round" />
    </g>
  </g>
);

/** Half the width of the minimap's picture, in the game's units: outside, and in the lobby */
const MAP_SPAN = 34;
const LOBBY_SPAN = 13;
const ROAD_SPAN = 78;
export const MiniMap: React.FC<{ playerPosRef: LivePosition; headingDeg: number; session: ActivitySession | null; plays: readonly Playable[]; indoors: boolean; isTouchDevice: boolean; onOpen: () => void }> = ({ playerPosRef, headingDeg, session, plays, indoors, isTouchDevice, onOpen }) => {
  const copy = useCopy();
  const svgRef = useRef<SVGSVGElement>(null);
  // indoors the map comes closer, and what is drawn on it keeps its size in the picture
  // out on the highway it draws back: the road ahead, at the pace one rides
  const out = useStore(outNow) > 0;
  const plan = useStore(outPlan);
  const span = indoors ? LOBBY_SPAN : out ? ROAD_SPAN : MAP_SPAN;
  const size = span / MAP_SPAN;
  const marker = usePlayerMarker(playerPosRef, headingDeg, svgRef, span);
  return (
    <button
      type="button"
      data-ui-control="true"
      onClick={onOpen}
      aria-label={copy.map.open}
      className="hud-minimap panel pointer-events-auto relative h-[84px] w-[84px] overflow-hidden p-0 transition active:scale-95 sm:h-[136px] sm:w-[136px] [@media(max-height:480px)]:h-[92px] [@media(max-height:480px)]:w-[92px]"
    >
      <svg ref={svgRef} viewBox="-34 -34 68 68" className="block h-full w-full">
        {plan && (
          <g fill="none" strokeLinejoin="round">
            <rect x={-1200} y={-1200} width={2400} height={5200} fill="#7d8f5c" />
            <path d={plan.lanes} stroke="#6d716c" strokeWidth={5} />
            <path d={plan.highway} stroke="#454b4d" strokeWidth={6.4} />
          </g>
        )}
        <CampusPlan />
        {out && plan && (
          <g fill="none" strokeLinejoin="round">
            <path d={plan.lanes} stroke="#59605f" strokeWidth={6.4} />
            <path d={plan.highway} stroke="#454b4d" strokeWidth={6.4} />
            <circle cx={plan.finish[0]} cy={plan.finish[1]} r={9} fill="#ffc21f" stroke="#17233a" strokeWidth={3} />
          </g>
        )}
        {indoors && <LobbyPlan />}
        {!session && <PlayDots plays={plays} playerPosRef={playerPosRef} span={span} r={3.1 * size} />}
        <TargetDot session={session} playerPosRef={playerPosRef} span={span} scale={size} />
        <PlayerArrow markerRef={marker} scale={1.05 * size} />
      </svg>
      {!isTouchDevice && (
        <span className="absolute right-1.5 bottom-1.5 hidden sm:block">
          <kbd className="key">M</kbd>
        </span>
      )}
    </button>
  );
};

/** Label offsets so neighbouring names do not collide: [dx, dy, anchor] */
const LABEL: Record<DistrictZone['id'], [number, number, 'start' | 'middle' | 'end']> = {
  courtyard: [0, 7, 'middle'], main_block: [2, 8, 'start'], auditorium: [0, 1.6, 'middle'], open_ground: [0, 0, 'middle'], bus_yard: [0, 1.6, 'middle'], entrance: [8, 7.5, 'start'],
  pond: [0, 1.6, 'middle'], central_park: [4, 4, 'middle'], gazebo: [-3, 12, 'end'], parking: [-6, 1.6, 'end'], canteen: [-5, 1.6, 'end'],
  avenue: [7, 4, 'start'],
};
/** What the big map shows: the campus, or from the avenue the avenue with the campus's near half */
const PANEL_VIEW = { campus: '-78 -194 208 266', avenue: '-140 -66 208 266' } as const;

interface MapPanelProps {
  playerPosRef: LivePosition;
  headingDeg: number;
  currentId: DistrictZone['id'];
  session: ActivitySession | null;
  plays: readonly Playable[];
  onTravel: (zone: DistrictZone) => void;
  onClose: () => void;
}

export const MapPanel: React.FC<MapPanelProps> = ({ playerPosRef, headingDeg, currentId, session, plays, onTravel, onClose }) => {
  const marker = usePlayerMarker(playerPosRef, headingDeg, null, 0);
  const copy = useCopy();
  return (
    <div
      data-ui-control="true"
      className="clear-strip pointer-events-auto fixed inset-0 z-40 flex items-end justify-center bg-[#12171a]/55 sm:items-center sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="map-title"
        onClick={(e) => e.stopPropagation()}
        className="map-panel panel flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-b-none sm:max-h-[86vh] sm:w-auto sm:max-w-[860px] sm:flex-row sm:rounded-b-[14px]"
      >
        <svg viewBox={currentId === 'avenue' ? PANEL_VIEW.avenue : PANEL_VIEW.campus} className="block h-[42dvh] min-h-0 w-full bg-[#7d8f5c] sm:h-[min(78vh,680px)] sm:w-auto" aria-hidden="true">
          <CampusPlan />
          {DISTRICTS.map((d) => {
            const [dx, dy, anchor] = LABEL[d.id];
            return (
              <text
                key={d.id}
                x={d.center[0] + dx}
                y={d.center[2] + dy}
                textAnchor={anchor}
                className="font-display hidden sm:block"
                fontSize={4.6}
                fontWeight={700}
                fill="#fff"
                stroke="#1c2328"
                strokeWidth={1.1}
                paintOrder="stroke"
              >
                {placeLabel(copy, d)}
              </text>
            );
          })}
          <PlayDots plays={plays} playerPosRef={playerPosRef} span={0} r={4} />
          <TargetDot session={session} playerPosRef={playerPosRef} span={0} scale={1.3} />
          <PlayerArrow markerRef={marker} scale={1.5} />
        </svg>
        <div className="flex min-h-0 flex-col p-4 sm:w-[304px] sm:p-5">
          <div className="flex items-center justify-between">
            <h2 id="map-title" className="text-xl font-bold">
              {copy.map.title}
            </h2>
            <button type="button" onClick={onClose} aria-label={copy.map.close} className="grid h-10 w-10 place-items-center rounded-lg text-lg hover:bg-slate-line">
              ✕
            </button>
          </div>
          <p className="text-steel-dim mt-0.5 mb-3 text-[13px]">{copy.map.intro}</p>
          <div className="map-lists min-h-0 overflow-y-auto">
          <h3 className="map-list-title">{copy.play.now}</h3>
          <ul className="mb-3 grid grid-cols-2 gap-1.5">
            {plays.map((p) => (
              <li key={p.id}>
                <button type="button" data-ui-control="true" onClick={() => onTravel(travelTo(p))} className="map-play">
                  <span style={{ backgroundColor: p.colour }} aria-hidden="true" />
                  {copy.play.names[p.id]}
                </button>
              </li>
            ))}
          </ul>
          <h3 className="map-list-title">{copy.play.places}</h3>
          <ul className="grid grid-cols-2 gap-1.5">
            {DISTRICTS.map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  data-ui-control="true"
                  onClick={() => onTravel(d)}
                  aria-current={d.id === currentId ? 'location' : undefined}
                  className={`flex min-h-[42px] w-full items-center rounded-[9px] px-3 text-left text-[14px] font-medium transition ${
                    d.id === currentId ? 'bg-crimson text-white' : 'bg-slate-deep/60 hover:bg-slate-line'
                  }`}
                >
                  {placeLabel(copy, d)}
                </button>
              </li>
            ))}
          </ul>
          </div>
          <p className="text-steel-dim mt-2 text-[11px]">{OSM_CREDIT}</p>
        </div>
      </div>
    </div>
  );
};

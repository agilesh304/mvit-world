import React, { useEffect, useState } from 'react';
import { useCopy } from '../../core/copy/VibeContext';
import { nextLeagueCameraMode, type CameraMode } from '../../core/controller/viewModes';
import { toggleRun } from '../../core/controller/runToggle';
import { ARENA, PROPS, gridAt, toLocal } from '../../core/league/arenaLayout';
import { COLLEGE_BUS } from '../../core/world/layout';
import { MatchHUD } from './MatchHUD';
import { SoundButton } from '../SoundButton';
import { ScreenButton } from '../ScreenButton';
import { useStore } from '../../core/activities/store';
import { hudEditing, hudStyle, useHudLayout } from '../../core/league/hudLayout';
import { squad } from '../../core/league/squad';
import { thumbStick } from '../../core/controller/sprintStick';

interface LeagueHUDProps {
  visible: boolean;
  playerPosRef: React.MutableRefObject<{ x: number; y: number; z: number }>;
  headingDeg: number;
  cameraMode: CameraMode;
  onCycleCamera: () => void;
  onLeave: () => void;
  isTouchDevice: boolean;
}

const { u: WU, v: WV } = ARENA.wall;
const deg = (r: number) => (r * 180) / Math.PI;

/** The ground from above, Blue's end on the left like the blueprints: grids, landmarks and you */
export const ArenaMap: React.FC<{ u: number; v: number; headingDeg: number; label: string }> = ({ u, v, headingDeg, label }) => {
  const bus = (b: { u: number; v: number; a: number }) => (
    <rect x={-COLLEGE_BUS.length / 2} y={-1} width={COLLEGE_BUS.length} height={2} rx={0.4} fill="#e9b01c" transform={`translate(${b.u} ${b.v}) rotate(${deg(b.a)})`} />
  );
  return (
    <svg viewBox={`${-WU - 0.6} ${-WV - 0.6} ${WU * 2 + 1.2} ${WV * 2 + 1.2}`} className="league-minimap block h-auto w-[132px] sm:w-[168px]" role="img" aria-label={label}>
      <rect x={-WU} y={-WV} width={WU * 2} height={WV * 2} rx={1} fill="#8c4f33" stroke="#f3efe2" strokeOpacity={0.5} strokeWidth={0.4} />
      <line x1={0} y1={-WV} x2={0} y2={WV} stroke="#f3efe2" strokeWidth={0.35} />
      {[-ARENA.halfU / 2, ARENA.halfU / 2].map((x) => (
        <line key={x} x1={x} y1={-WV} x2={x} y2={WV} stroke="#f3efe2" strokeOpacity={0.45} strokeWidth={0.3} strokeDasharray="1 1" />
      ))}
      <line x1={-WU} y1={0} x2={WU} y2={0} stroke="#f3efe2" strokeOpacity={0.45} strokeWidth={0.3} strokeDasharray="1 1" />
      <circle cx={0} cy={0} r={4.2} fill="none" stroke="#f3efe2" strokeOpacity={0.6} strokeWidth={0.3} />
      <rect x={PROPS.blueTent.u - 1.8} y={-3.1} width={3.6} height={6.2} fill="#2f6fd0" />
      <rect x={PROPS.orangeTent.u - 1.8} y={-3.1} width={3.6} height={6.2} fill="#f07a1c" />
      {bus(PROPS.bus1)}
      {bus(PROPS.bus2)}
      <rect x={-2.5} y={-1.8} width={5} height={3.6} fill="#a87648" transform={`translate(${PROPS.stage.u} ${PROPS.stage.v}) rotate(${deg(PROPS.stage.a)})`} />
      <rect x={PROPS.tower.u - 1.2} y={PROPS.tower.v - 1.2} width={2.4} height={2.4} fill="#6e4a2c" />
      <rect x={-0.7} y={-0.7} width={1.4} height={1.4} fill="#ffd75a" />
      {/* you: an arrow along the view (the camera looks along -sin, -cos of its yaw; in the map's u-right, v-down frame that is -yaw) */}
      <g transform={`translate(${u} ${v}) rotate(${-headingDeg})`}>
        <path d="M 2.2 0 L -1.3 1.4 L -0.6 0 L -1.3 -1.4 Z" fill="#ffffff" stroke="#1b1d1f" strokeWidth={0.35} />
      </g>
    </svg>
  );
};

/**
 * Ground League's own HUD, in place of the campus one (no map travel, no ID chip, no errands): what this is, where on the ground you are,
 * the view switch and the way out. It keeps to the top edge so the thumb stick and Jump stay clear, upright or sideways
 */
export const LeagueHUD: React.FC<LeagueHUDProps> = ({ visible, playerPosRef, headingDeg, cameraMode, onCycleCamera, onLeave, isTouchDevice }) => {
  const copy = useCopy();
  const t = copy.league.hud;
  const [where, setWhere] = useState<[number, number]>([0, 0]);
  const [menu, setMenu] = useState(false);
  const editing = useStore(hudEditing);
  // the team you sit on (a match keeps the lobby's seats); off a seat, Blue as before
  const sq = useStore(squad);
  const myTeam = sq.members.find((m) => m.id === sq.self)?.team ?? 'blue';
  const { layout } = useHudLayout();
  // the menu lets go of the stick under it, and closes with the HUD
  useEffect(() => {
    if (menu) thumbStick.release();
  }, [menu]);
  useEffect(() => {
    if (!visible) setMenu(false);
  }, [visible]);
  useEffect(() => {
    if (!visible) return;
    const id = window.setInterval(() => {
      const { x, z } = playerPosRef.current;
      setWhere((prev) => {
        const [u, v] = toLocal(x, z);
        return Math.abs(prev[0] - u) + Math.abs(prev[1] - v) > 0.15 ? [u, v] : prev;
      });
    }, 120);
    return () => window.clearInterval(id);
  }, [visible, playerPosRef]);
  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'KeyV') onCycleCamera();
      if (e.code === 'KeyR') toggleRun();
      if (e.key === 'Escape' && !document.pointerLockElement && !hudEditing.get()) setMenu((m) => !m);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, onCycleCamera]);
  if (!visible) return null;
  const grid = gridAt(where[0], where[1]);
  // a match has two views only: Shoulder and Eyes (a drone overview only comes from the URL, for the shots)
  const views = copy.league.match.views;
  const viewName = (m: CameraMode) => (m === 'first' ? views.first : m === 'third' ? views.third : copy.views[m].label);
  return (
    <>
    <MatchHUD touch={isTouchDevice} onLeave={onLeave} />
    <div className="pointer-events-none fixed inset-0 z-10 flex items-start justify-between gap-3 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] pr-[max(0.75rem,env(safe-area-inset-right))] pl-[max(0.75rem,env(safe-area-inset-left))] sm:p-4">
      {/* on a phone held upright the match score (MatchHUD) takes the chip's place: it names both teams already */}
      <div className="flex min-w-0 flex-col items-start gap-2">
        <div className="panel league-chip hidden items-stretch overflow-hidden sm:flex">
          <span className="w-1.5 shrink-0 bg-[#2f6fd0]" />
          <span className="w-1.5 shrink-0 bg-[#f07a1c]" />
          <div className="px-3 py-2 leading-tight">
            <div className="font-display text-[15px] font-extrabold tracking-wide sm:text-[17px]">{copy.league.name}</div>
            <div className="text-steel-dim text-[12px]">
              {t.mode} · <span className={`font-semibold ${myTeam === 'orange' ? 'text-[#f7a35c]' : 'text-[#8fb6f5]'}`}>{t.team[myTeam]}</span>
            </div>
          </div>
        </div>
        <div className="panel hidden px-3 py-1.5 text-[13px] font-semibold sm:block" aria-live="polite">
          {t.grid(grid, t.grids[grid - 1])}
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-2">
        <div className="league-top-row flex gap-2">
          <SoundButton className="panel panel-button pointer-events-auto px-2.5" />
          {/* upright, the score takes the left of this row; the Rotate & Fullscreen prompt does this button's job there */}
          <ScreenButton className="league-screen-button panel panel-button pointer-events-auto px-2.5" />
          <button
            type="button"
            data-ui-control="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleCamera();
            }}
            aria-label={copy.hud.nextView(viewName(cameraMode), viewName(nextLeagueCameraMode(cameraMode)))}
            className="panel panel-button pointer-events-auto"
          >
            <span>{viewName(cameraMode)}</span>
            {!isTouchDevice && <kbd className="key">V</kbd>}
          </button>
          <button
            type="button"
            data-ui-control="true"
            onClick={(e) => {
              e.currentTarget.blur();
              if (document.pointerLockElement) document.exitPointerLock?.();
              setMenu((m) => !m);
            }}
            aria-expanded={menu}
            aria-label={copy.league.menu.open}
            title={copy.league.menu.open}
            className="panel panel-button pointer-events-auto px-3"
          >
            <span aria-hidden="true" className="text-[16px] leading-none">⚙</span>
          </button>
        </div>
        <div className="panel pointer-events-none p-1.5" title={t.map} style={isTouchDevice && !editing ? hudStyle(layout.map) : editing ? { visibility: 'hidden' } : undefined}>
          <ArenaMap u={where[0]} v={where[1]} headingDeg={headingDeg} label={t.map} />
        </div>
      </div>
    </div>
    {/* the match menu: back to the match, the Custom HUD, the way out */}
    {menu && !editing && (
      <div className="league-menu-wrap pointer-events-auto" data-ui-control="true" onClick={() => setMenu(false)}>
        <div className="league-menu tac-panel" role="dialog" aria-label={copy.league.menu.title} onClick={(e) => e.stopPropagation()}>
          <div className="tac-head"><h2 className="tac-title">{copy.league.menu.title}</h2></div>
          <div className="flex flex-col gap-2 p-3">
            <button type="button" onClick={() => setMenu(false)} className="tac-ghost">{copy.league.menu.resume}</button>
            <button
              type="button"
              onClick={() => {
                setMenu(false);
                hudEditing.set(true);
              }}
              className="tac-ghost"
            >
              <span>{copy.league.menu.customHud}</span>
              <span className="text-steel-dim block text-[11px] font-medium">{copy.league.menu.customHint}</span>
            </button>
            <button type="button" onClick={onLeave} title={t.leaveHint} className="tac-cta">
              ✕ {t.leave}
            </button>
          </div>
        </div>
      </div>
    )}
    </>
  );
};

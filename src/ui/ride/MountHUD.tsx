import React, { useEffect, useRef, useState } from 'react';
import { useStore } from '../../core/activities/store';
import { useCopy } from '../../core/copy/VibeContext';
import { mountHud, releaseRide, resetLook, rideLook } from '../../core/ride/rideLive';
import { ownKind } from '../../core/world/bicycle';
import { outNow } from '../../core/highway/outside';
import { useSheetFocused } from '../hudFocus';
import { WayCard, sureHome } from './WayCard';
import { Calls, ICONS, Icon, Pad, Pedals, SoundPad, SteerPad, useRideKeys } from './RideControls';

interface MountHUDProps {
  /** nothing else is open over the campus */
  visible: boolean;
  isTouchDevice: boolean;
  onOff: () => void;
}
/** Radians of look for a px of drag; how much a notch of the wheel takes it away; two taps this near each other put it back */
const TURN = 0.0062;
const WHEEL = 0.0011;
const TWICE = { ms: 320, px: 34 } as const;

/** Everything that is not a control: a drag looks round (the right side on a phone, anywhere with a mouse), two fingers or the wheel go nearer and farther, two
 *  taps and it looks where the road goes again */
const LookPad: React.FC = () => {
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const tap = useRef({ at: 0, x: 0, y: 0, moved: 0 });
  const end = (id: number) => {
    if (!fingers.current.delete(id)) return;
    rideLook.held = fingers.current.size > 0;
  };
  const gap = () => {
    const [a, b] = [...fingers.current.values()];
    return Math.max(24, Math.hypot(a.x - b.x, a.y - b.y));
  };
  useEffect(() => () => void (rideLook.held = false), []);
  return (
    <div
      className="ride-pad"
      onPointerDown={(e) => {
        if (fingers.current.size >= 2) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        rideLook.held = true;
        const last = tap.current;
        const twice = fingers.current.size === 1 && e.timeStamp - last.at < TWICE.ms && last.moved < 12 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < TWICE.px;
        if (twice) resetLook();
        tap.current = { at: twice ? 0 : e.timeStamp, x: e.clientX, y: e.clientY, moved: 0 };
      }}
      onPointerMove={(e) => {
        const f = fingers.current.get(e.pointerId);
        if (!f) return;
        const [dx, dy] = [e.clientX - f.x, e.clientY - f.y];
        const two = fingers.current.size === 2;
        const before = two ? gap() : 1;
        f.x = e.clientX;
        f.y = e.clientY;
        tap.current.moved += Math.abs(dx) + Math.abs(dy);
        if (two) rideLook.zoom *= before / gap();
        const share = two ? 0.5 : 1;
        rideLook.yaw -= dx * TURN * share;
        rideLook.pitch -= dy * TURN * 0.7 * share;
      }}
      onPointerUp={(e) => end(e.pointerId)}
      onPointerCancel={(e) => end(e.pointerId)}
      onLostPointerCapture={(e) => end(e.pointerId)}
      onWheel={(e) => {
        rideLook.zoom *= Math.exp(Math.max(-240, Math.min(240, e.deltaY * (e.deltaMode ? 30 : 1))) * WHEEL);
        rideLook.quiet = 0;
      }}
      onContextMenu={(e) => e.preventDefault()}
    />
  );
};

/**
 * Riding about the campus (core/ride/MountScene.tsx): the same thumbs as the 8:25 Rush, the bars left and the pedals right, under the campus's own HUD, which
 * stays (the map, the chat, the voices). No clock, no arrow, no score: how fast it goes, get off, the sound
 */
export const MountHUD: React.FC<MountHUDProps> = ({ visible, isTouchDevice, onOff }) => {
  const copy = useCopy().ride;
  const hud = useStore(mountHud);
  const focused = useSheetFocused();
  const out = useStore(outNow) > 0;
  // out on the highway the way back asks once more: E does as well (App), and both show it here
  const [sure, setSure] = useState(false);
  useEffect(() => {
    if (!out) return setSure(false);
    const id = window.setInterval(() => setSure(performance.now() < sureHome.until), 150);
    return () => window.clearInterval(id);
  }, [out]);
  const live = visible && !focused;
  useRideKeys(live);
  // a window opened under a moving thumb: nobody rides on while nobody looks
  useEffect(() => {
    if (live) return;
    releaseRide();
    rideLook.held = false;
  }, [live]);
  useEffect(() => {
    const letGo = () => releaseRide();
    const onHide = () => document.hidden && letGo();
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      letGo();
    };
  }, []);
  if (!live) return null;
  const { kind, speed, boost, boosting, view } = hud ?? { kind: ownKind(), speed: 0, boost: 1, boosting: false, view: 'first' };
  return (
    <>
      <div className={`ride-hud mount-under ${boosting ? 'is-boosting' : ''}`}>
        <LookPad />
        {isTouchDevice && <SteerPad touch className="mount-steer" />}
        <div className="ride-rush" aria-hidden="true" />
      </div>
      <div className={`ride-hud mount-over ${isTouchDevice ? 'is-touch' : ''}`}>
        <Calls />
        {out && <WayCard />}
        {/* on a phone the dial over the bars says it, and the pedal shows the boost */}
        {(!isTouchDevice || view !== 'first') && (
          <div className={`mount-dash ${boost >= 0.18 ? 'is-ready' : ''}`}>
            <p>
              <b>{speed}</b> km/h
            </p>
            {!isTouchDevice && (
              <span className="mount-boost">
                <Icon d={ICONS.boost} size={16} />
                <i>
                  <u style={{ scale: `${boost} 1` }} />
                </i>
              </span>
            )}
          </div>
        )}
        {!isTouchDevice && sure && <p className="way-sure">{copy.highway.sure}</p>}
        {isTouchDevice && (
          <>
            <div className="mount-tools">
              <Pad className={`ride-btn-pill ${sure ? 'is-sure' : ''}`} label={out ? copy.highway.home : copy.free.off} onDown={onOff}>
                <Icon d={ICONS.leave} size={17} />
                <span>{out ? (sure ? copy.highway.sure : copy.highway.home) : copy.free.off}</span>
              </Pad>
              <SoundPad />
            </div>
            <Pedals boost={boost} standing={speed < 2} bell={kind === 'cycle'} auto />
          </>
        )}
      </div>
    </>
  );
};

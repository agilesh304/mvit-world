import React, { useEffect, useRef } from 'react';
import { useStore } from '../../core/activities/store';
import { useCopy } from '../../core/copy/VibeContext';
import { mountHud, releaseRide, rideLook } from '../../core/ride/rideLive';
import { ownKind } from '../../core/world/bicycle';
import { useSheetFocused } from '../hudFocus';
import { Calls, ICONS, Icon, Pad, Pedals, SoundPad, SteerPad, useRideKeys } from './RideControls';

interface MountHUDProps {
  /** nothing else is open over the campus */
  visible: boolean;
  isTouchDevice: boolean;
  onOff: () => void;
}
/** Radians of look for a px of drag */
const TURN = 0.0062;

/** Everything that is not a control: a drag looks round (the right side on a phone, anywhere with a mouse) */
const LookPad: React.FC = () => {
  const from = useRef<{ id: number; x: number; y: number } | null>(null);
  const end = (id: number) => {
    if (from.current?.id !== id) return;
    from.current = null;
    rideLook.held = false;
  };
  useEffect(() => () => void (rideLook.held = false), []);
  return (
    <div
      className="ride-pad"
      onPointerDown={(e) => {
        if (from.current) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        from.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
        rideLook.held = true;
      }}
      onPointerMove={(e) => {
        const f = from.current;
        if (!f || f.id !== e.pointerId) return;
        rideLook.yaw -= (e.clientX - f.x) * TURN;
        rideLook.pitch -= (e.clientY - f.y) * TURN * 0.7;
        f.x = e.clientX;
        f.y = e.clientY;
      }}
      onPointerUp={(e) => end(e.pointerId)}
      onPointerCancel={(e) => end(e.pointerId)}
      onLostPointerCapture={(e) => end(e.pointerId)}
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
        {/* on a phone the dial over the bars says it, and the pedal shows the boost */}
        {(!isTouchDevice || view === 'chase') && (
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
        {isTouchDevice && (
          <>
            <div className="mount-tools">
              <Pad className="ride-btn-pill" label={copy.free.off} onDown={onOff}>
                <Icon d={ICONS.leave} size={17} />
                <span>{copy.free.off}</span>
              </Pad>
              <SoundPad />
            </div>
            <Pedals boost={boost} standing={speed < 2} bell={kind === 'cycle'} />
          </>
        )}
      </div>
    </>
  );
};

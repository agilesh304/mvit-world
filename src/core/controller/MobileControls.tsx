import React, { useEffect, useRef, useState } from 'react';
import { useCopy } from '../copy/VibeContext';
import type { CampusNPC } from '../npcs/mockRoster';
import type { SpotAction } from '../world/spots';

export const mobileControlState = {
  joyX: 0,
  joyY: 0,
  run: false,
  jump: false,
};

interface MobileControlsProps {
  visible: boolean;
  nearestNpc: CampusNPC | null;
  onInteractNpc: (npc: CampusNPC) => void;
  /** Standing at a news stand, the canteen or the board: that comes before talking */
  spot: SpotAction | null;
  onSpot: () => void;
  /** On a bench only the stick stays: pushing it gets you up, and the bench brings its own buttons */
  seated: boolean;
}

const JOY_MAX_RADIUS = 42;

export const MobileControls: React.FC<MobileControlsProps> = ({
  visible,
  nearestNpc,
  onInteractNpc,
  spot,
  onSpot,
  seated,
}) => {
  const copy = useCopy();
  const joyPointerIdRef = useRef<number | null>(null);
  const jumpPointerIdRef = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [jumpPressed, setJumpPressed] = useState(false);

  // A window that opens under a moving thumb takes the stick away before pointerup: let go for it, or the player walks on
  useEffect(() => {
    if (visible) return;
    joyPointerIdRef.current = null;
    jumpPointerIdRef.current = null;
    Object.assign(mobileControlState, { joyX: 0, joyY: 0, run: false, jump: false });
    setKnobOffset({ x: 0, y: 0 });
    setJumpPressed(false);
  }, [visible]);
  // A jump that was held down while sitting down ends here: its button is gone
  useEffect(() => {
    if (!seated) return;
    jumpPointerIdRef.current = null;
    mobileControlState.jump = false;
    setJumpPressed(false);
  }, [seated]);

  if (!visible) return null;

  const updateJoystickFromEvent = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, JOY_MAX_RADIUS);
    const scale = dist > 0.001 ? clamped / dist : 0;
    const kx = dx * scale;
    const ky = dy * scale;

    const maxVisualOffset = 21; // ringRadius (47) - knobRadius (22) - 4px
    const visualClamped = Math.min(dist, maxVisualOffset);
    const visualScale = dist > 0.001 ? visualClamped / dist : 0;
    setKnobOffset({ x: dx * visualScale, y: dy * visualScale });

    const nx = kx / JOY_MAX_RADIUS;
    // Pushing thumb UP on screen (negative dy) => +1 forward in BVHEcctrl
    const ny = -ky / JOY_MAX_RADIUS;
    const mag = Math.hypot(nx, ny);
    mobileControlState.joyX = nx;
    mobileControlState.joyY = ny;
    mobileControlState.run = mag > 0.8;
  };

  const resetJoystick = () => {
    joyPointerIdRef.current = null;
    mobileControlState.joyX = 0;
    mobileControlState.joyY = 0;
    mobileControlState.run = false;
    setKnobOffset({ x: 0, y: 0 });
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-30">
      {/* Custom Pointer-Captured Virtual Joystick */}
      <div
        data-ui-control="true"
        style={{ touchAction: 'none', userSelect: 'none' }}
        onPointerDown={(e) => {
          e.stopPropagation();
          if (joyPointerIdRef.current !== null) return;
          joyPointerIdRef.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateJoystickFromEvent(e);
        }}
        onPointerMove={(e) => {
          if (e.pointerId !== joyPointerIdRef.current) return;
          e.stopPropagation();
          updateJoystickFromEvent(e);
        }}
        onPointerUp={(e) => {
          if (e.pointerId !== joyPointerIdRef.current) return;
          e.stopPropagation();
          resetJoystick();
        }}
        onPointerCancel={(e) => {
          if (e.pointerId !== joyPointerIdRef.current) return;
          e.stopPropagation();
          resetJoystick();
        }}
        onLostPointerCapture={(e) => {
          if (e.pointerId !== joyPointerIdRef.current) return;
          resetJoystick();
        }}
        className="pointer-events-auto fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-5 flex h-[124px] w-[124px] items-center justify-center rounded-full"
      >
        <div className="flex h-[94px] w-[94px] items-center justify-center touch-ring rounded-full">
          <div
            style={{
              transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
            }}
            className="h-[44px] w-[44px] rounded-full bg-steel shadow-md transition-transform duration-75 ease-out"
          />
        </div>
      </div>

      {/* Pointer-Captured JUMP Button */}
      {!seated && <button
        type="button"
        data-ui-control="true"
        style={{ touchAction: 'none', userSelect: 'none' }}
        onPointerDown={(e) => {
          e.stopPropagation();
          jumpPointerIdRef.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          mobileControlState.jump = true;
          setJumpPressed(true);
        }}
        onPointerUp={(e) => {
          if (e.pointerId !== jumpPointerIdRef.current) return;
          e.stopPropagation();
          jumpPointerIdRef.current = null;
          mobileControlState.jump = false;
          setJumpPressed(false);
        }}
        onPointerCancel={(e) => {
          if (e.pointerId !== jumpPointerIdRef.current) return;
          e.stopPropagation();
          jumpPointerIdRef.current = null;
          mobileControlState.jump = false;
          setJumpPressed(false);
        }}
        onLostPointerCapture={(e) => {
          if (e.pointerId !== jumpPointerIdRef.current) return;
          jumpPointerIdRef.current = null;
          mobileControlState.jump = false;
          setJumpPressed(false);
        }}
        className={`pointer-events-auto fixed right-6 bottom-7 flex h-[66px] w-[66px] items-center justify-center touch-ring rounded-full transition ${
          jumpPressed ? 'scale-95' : ''
        }`}
      >
        <span className="flex h-[50px] w-[50px] items-center justify-center rounded-full bg-steel text-[12px] font-bold text-slate-deep shadow">
          {copy.hud.jump}
        </span>
      </button>}

      {!seated && (spot || nearestNpc) && (
        <button
          type="button"
          data-ui-control="true"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => (spot ? onSpot() : nearestNpc && onInteractNpc(nearestNpc))}
          className="touch-action pointer-events-auto flex min-h-[46px] items-center rounded-[11px] bg-crimson px-4 text-[14px] font-semibold text-white shadow-lg active:scale-95"
        >
          {spot ? copy.hud.spots[spot] : copy.hud.talkTo(nearestNpc!.name.split(' ')[0])}
        </button>
      )}
    </div>
  );
};

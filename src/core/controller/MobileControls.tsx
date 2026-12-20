import React, { useEffect, useRef, useState } from 'react';
import { useCopy } from '../copy/VibeContext';
import type { WaveTarget } from '../presence/LiveLayer';
import type { CampusNPC } from '../npcs/mockRoster';
import type { SpotAction } from '../world/spots';
import { useStore } from '../activities/store';
import { STICK, thumbStick } from './sprintStick';
import { hudEditing, hudStyle, useHudLayout } from '../league/hudLayout';
import { useSheetFocused } from '../../ui/hudFocus';
import { actionSlot } from '../../ui/actionSlot';

/** The stick itself is `thumbStick` */
export const mobileControlState = { jump: false };

interface MobileControlsProps {
  visible: boolean;
  nearestNpc: CampusNPC | null;
  onInteractNpc: (npc: CampusNPC) => void;
  /** Standing at a news stand, the canteen or the board: that comes before talking */
  spot: SpotAction | null;
  onSpot: () => void;
  /** someone near enough to wave at */
  wave?: WaveTarget | null;
  onWave?: () => void;
  /** opens the card of the live player next to you */
  onChat?: () => void;
  /** On a bench only the stick stays, out of sight until touched: pushing it gets you up, and the bench brings its own buttons */
  seated: boolean;
  /** On a cycle there is no jump: the bell and Get Off take the thumb */
  riding?: boolean;
  /**
   * Ground League: a floating stick, as in a mobile shooter. A thumb anywhere on the left 45% of the screen puts the ring under it (inside
   * the ring walks and strafes, past its upper edge sprints); the right side aims. Jump moves into the match HUD's thumb arc
   */
  arena?: boolean;
  /** Oru Kal: by the stone or in a run, a Kick button beside Jump. It answers on pointer-down (a thumb at a run has no time for a click) */
  kick?: boolean;
  onKick?: () => void;
}

/** How far the knob follows the thumb: inside the ring at a walk, over its edge at a run */
const KNOB_REACH = { walk: 21, run: 34 };
/** The floating stick's zone: the left share of the screen, below this share of its height (the score and meter keep the top) */
export const FLOAT_ZONE = { width: 0.45, top: 0.3 } as const;

export const MobileControls: React.FC<MobileControlsProps> = ({
  visible: shown,
  nearestNpc,
  onInteractNpc,
  spot,
  onSpot,
  wave = null,
  onWave,
  onChat,
  seated,
  riding = false,
  arena = false,
  kick = false,
  onKick,
}) => {
  const copy = useCopy();
  const phase = useStore(thumbStick.phase);
  const jumpPointerIdRef = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [jumpPressed, setJumpPressed] = useState(false);
  // getting on a cycle with a thumb on Jump: the button goes, and the hop it held must not wait for the dismount
  useEffect(() => {
    if (!riding) return;
    jumpPointerIdRef.current = null;
    mobileControlState.jump = false;
    setJumpPressed(false);
  }, [riding]);
  const [kickPressed, setKickPressed] = useState(false);
  /** where the floating stick's ring stands: under the thumb while it is down, null at rest */
  const [floatAt, setFloatAt] = useState<{ x: number; y: number } | null>(null);
  const floatOrigin = useRef({ x: 0, y: 0 });
  /** Ground League's Custom HUD: where the ring rests, and the editor's own copy of the kit while it is open */
  const { layout } = useHudLayout();
  const editing = useStore(hudEditing);
  useEffect(() => {
    // let go (or taken away by a window): the ring goes back to rest; a locked sprint rests there too
    if ((phase === 'idle' && thumbStick.pointer === null) || phase === 'locked') setFloatAt(null);
  }, [phase]);

  // Sheet focus (ui/hudFocus.ts): the chat, the settings, the map or a card is open, and the stick and the action slot step aside for it
  const focused = useSheetFocused();
  const visible = shown && !focused;
  // A window that opens under a moving thumb takes the stick away before pointerup: let go for it, or the player walks on
  useEffect(() => {
    if (visible) return;
    thumbStick.release();
    jumpPointerIdRef.current = null;
    mobileControlState.jump = false;
    setJumpPressed(false);
  }, [visible]);
  // Leaving the tab, a call, the notification shade: nobody runs on while nobody looks
  useEffect(() => {
    const letGo = () => thumbStick.release();
    const onHide = () => document.hidden && letGo();
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', letGo);
    window.addEventListener('blur', letGo);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', letGo);
      window.removeEventListener('blur', letGo);
      letGo();
    };
  }, []);
  // Sitting down ends a run, and a jump that was held down: its button is gone
  useEffect(() => {
    if (!seated) return;
    thumbStick.release();
    jumpPointerIdRef.current = null;
    mobileControlState.jump = false;
    setJumpPressed(false);
  }, [seated]);

  if (!visible) return null;

  /** Where the finger is, measured from the middle of the ring */
  const fromCentre = (e: React.PointerEvent<HTMLDivElement>): [number, number] => {
    const rect = e.currentTarget.getBoundingClientRect();
    return [e.clientX - rect.left - rect.width / 2, e.clientY - rect.top - rect.height / 2];
  };
  const drawKnob = ([dx, dy]: [number, number]) => {
    const dist = Math.hypot(dx, dy);
    const scale = dist > 0.001 ? Math.min(dist, thumbStick.run ? KNOB_REACH.run : KNOB_REACH.walk) / dist : 0;
    setKnobOffset({ x: dx * scale, y: dy * scale });
  };
  const knob = phase === 'locked' ? { x: 0, y: -KNOB_REACH.run } : phase === 'idle' ? { x: 0, y: 0 } : knobOffset;
  const slot = actionSlot({ spot, talk: nearestNpc ? nearestNpc.name.split(' ')[0] : null, wave });

  if (arena) {
    if (editing) return null;
    const fromOrigin = (e: React.PointerEvent): [number, number] => [e.clientX - floatOrigin.current.x, e.clientY - floatOrigin.current.y];
    const ring = (
      <div className={`relative flex h-[124px] w-[124px] items-center justify-center rounded-full transition-opacity duration-150 ${floatAt ? 'opacity-100' : 'opacity-60'}`}>
        {thumbStick.run && (
          <div
            aria-hidden="true"
            style={{ top: 62 - STICK.lockSign - 18 }}
            className={`absolute left-[44px] grid h-9 w-9 place-items-center rounded-full border-2 ${phase === 'armed' ? 'scale-115 border-canary bg-canary text-slate-deep' : 'border-white/60 bg-slate-deep/40 text-white/80'}`}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="7" width="10" height="7" rx="1.6" fill="currentColor" />
              <path d="M5.2 7V4.6a2.8 2.8 0 0 1 5.6 0V7" />
            </svg>
          </div>
        )}
        <div className="flex h-[94px] w-[94px] items-center justify-center touch-ring rounded-full">
          <div style={{ transform: `translate3d(${knob.x}px, ${knob.y}px, 0)` }} className="h-[44px] w-[44px] rounded-full bg-steel shadow-md" />
        </div>
      </div>
    );
    return (
      <div className="pointer-events-none fixed inset-0 z-30">
        {/* the left zone: a thumb anywhere here is the stick */}
        <div
          data-ui-control="true"
          data-stick-zone="true"
          style={{ touchAction: 'none', userSelect: 'none', width: `${FLOAT_ZONE.width * 100}%`, top: `${FLOAT_ZONE.top * 100}%` }}
          onPointerDown={(e) => {
            e.stopPropagation();
            if (thumbStick.pointer !== null) return;
            floatOrigin.current = { x: e.clientX, y: e.clientY };
            if (!thumbStick.down(e.pointerId, 0, 0)) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            setFloatAt({ x: e.clientX, y: e.clientY });
            drawKnob([0, 0]);
          }}
          onPointerMove={(e) => {
            if (e.pointerId !== thumbStick.pointer) return;
            e.stopPropagation();
            const at = fromOrigin(e);
            thumbStick.move(e.pointerId, ...at);
            drawKnob(at);
          }}
          onPointerUp={(e) => {
            if (e.pointerId !== thumbStick.pointer) return;
            e.stopPropagation();
            thumbStick.up(e.pointerId);
            setFloatAt(null);
          }}
          onPointerCancel={(e) => {
            if (e.pointerId !== thumbStick.pointer) return;
            thumbStick.release();
            setFloatAt(null);
          }}
          onLostPointerCapture={(e) => {
            if (e.pointerId === thumbStick.pointer) thumbStick.release();
            setFloatAt(null);
          }}
          className="pointer-events-auto fixed bottom-0 left-0"
        />
        {/* the ring: under the thumb while it is down, resting bottom left otherwise */}
        <div
          aria-hidden="true"
          data-hud="stick"
          className={`pointer-events-none fixed ${floatAt ? '' : 'league-stick-rest'}`}
          style={floatAt ? { left: floatAt.x - 62, top: floatAt.y - 62 } : hudStyle(layout.stick)}
        >
          {ring}
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-30">
      {/* Custom Pointer-Captured Virtual Joystick */}
      <div
        data-ui-control="true"
        style={{ touchAction: 'none', userSelect: 'none' }}
        onPointerDown={(e) => {
          e.stopPropagation();
          const at = fromCentre(e);
          if (!thumbStick.down(e.pointerId, ...at)) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drawKnob(at);
        }}
        onPointerMove={(e) => {
          if (e.pointerId !== thumbStick.pointer) return;
          e.stopPropagation();
          const at = fromCentre(e);
          thumbStick.move(e.pointerId, ...at);
          drawKnob(at);
        }}
        onPointerUp={(e) => {
          if (e.pointerId !== thumbStick.pointer) return;
          e.stopPropagation();
          thumbStick.up(e.pointerId);
        }}
        onPointerCancel={(e) => {
          if (e.pointerId !== thumbStick.pointer) return;
          e.stopPropagation();
          thumbStick.release();
        }}
        onLostPointerCapture={(e) => {
          // after a normal pointerup the stick has let go of the finger already, and a locked run goes on
          if (e.pointerId === thumbStick.pointer) thumbStick.release();
        }}
        className="pointer-events-auto fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-[max(1.25rem,env(safe-area-inset-left))] flex h-[124px] w-[124px] items-center justify-center rounded-full"
      >
        {/* Sprint lock. A child of the stick, so touching it during a locked run ends the run like touching the stick does */}
        {thumbStick.run && !seated && (
          <div
            aria-hidden="true"
            style={{ top: 62 - STICK.lockSign - 18 }}
            className={`absolute left-[44px] grid h-9 w-9 place-items-center rounded-full border-2 transition duration-150 ${
              phase === 'run'
                ? 'pointer-events-none border-white/60 bg-slate-deep/40 text-white/80'
                : phase === 'armed'
                  ? 'pointer-events-none scale-115 border-canary bg-canary text-slate-deep'
                  : 'pointer-events-auto border-canary/80 bg-slate-deep/60 text-canary'
            }`}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="7" width="10" height="7" rx="1.6" fill="currentColor" />
              <path d={phase === 'run' ? 'M5.2 7V4.6a2.8 2.8 0 0 1 5.4-1' : 'M5.2 7V4.6a2.8 2.8 0 0 1 5.6 0V7'} />
            </svg>
          </div>
        )}
        {/* On a bench the ring is out of the picture, but a thumb there still finds it: a push gets you up, like the Stand up button */}
        <div
          className={`flex h-[94px] w-[94px] items-center justify-center touch-ring rounded-full transition-opacity duration-200 ${
            seated && phase === 'idle' ? 'opacity-0' : 'opacity-100'
          }`}
        >
          <div
            style={{
              transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
            }}
            className="h-[44px] w-[44px] rounded-full bg-steel shadow-md transition-transform duration-75 ease-out"
          />
        </div>
      </div>

      {/* Pointer-Captured JUMP Button */}
      {!seated && !riding && <button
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
        className={`hud-jump pointer-events-auto fixed right-[max(1.5rem,env(safe-area-inset-right))] bottom-7 flex h-[66px] w-[66px] items-center justify-center rounded-full transition ${
          jumpPressed ? 'scale-95' : ''
        }`}
      >
        <span className="hud-jump-core">
          {copy.hud.jump}
        </span>
      </button>}

      {!seated && kick && (
        <button
          type="button"
          data-ui-control="true"
          aria-label={copy.hud.kickHint}
          style={{ touchAction: 'none', userSelect: 'none' }}
          onPointerDown={(e) => {
            e.stopPropagation();
            onKick?.();
            setKickPressed(true);
          }}
          onPointerUp={() => setKickPressed(false)}
          onPointerCancel={() => setKickPressed(false)}
          onPointerLeave={() => setKickPressed(false)}
          className={`hud-jump hud-kick pointer-events-auto fixed flex h-[66px] w-[66px] items-center justify-center rounded-full transition ${kickPressed ? 'scale-90' : ''}`}
        >
          <span className="hud-jump-core hud-kick-core">{copy.hud.kick}</span>
        </button>
      )}

      {/* the contextual action slot (ui/actionSlot.ts): one primary button, at most one compact chip over it */}
      {!seated && slot.secondary && wave && (
        <div className="touch-wave">
          <button
            type="button"
            data-ui-control="true"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={slot.secondary === 'meet' ? onChat : onWave}
            className={`hud-chip pointer-events-auto px-3.5 active:scale-95${slot.secondary === 'meet' ? ' hud-chip-chat' : ''}`}
          >
            {slot.secondary === 'meet' ? copy.hud.chatWith(wave.name) : wave.kind === 'live' ? `👋 ${copy.person.wave}` : copy.hud.waveAt(wave.name)}
          </button>
        </div>
      )}

      {!seated && slot.primary && (
        <button
          type="button"
          data-ui-control="true"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => {
            if (slot.primary === 'spot') onSpot();
            else if (slot.primary === 'talk') nearestNpc && onInteractNpc(nearestNpc);
            else if (slot.primary === 'meet') onChat?.();
            else onWave?.();
          }}
          className={`touch-action hud-action pointer-events-auto active:scale-95 ${kick ? 'touch-action-kick' : ''}`}
        >
          {slot.primary === 'spot' && spot
            ? copy.hud.spots[spot]
            : slot.primary === 'talk' && nearestNpc
              ? copy.hud.talkTo(nearestNpc.name.split(' ')[0])
              : slot.primary === 'meet' && wave
                ? copy.hud.chatWith(wave.name)
                : wave
                  ? copy.hud.waveAt(wave.name)
                  : null}
        </button>
      )}
    </div>
  );
};

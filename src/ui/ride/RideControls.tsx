import React, { useEffect, useRef, useState } from 'react';
import { useStore } from '../../core/activities/store';
import { muted, setMuted, sfx } from '../../core/audio/sfx';
import { useCopy } from '../../core/copy/VibeContext';
import { releaseRide, rideCalls, rideInput, type RideCall } from '../../core/ride/rideLive';

/**
 * The hands on whatever is ridden, shared by the 8:25 Rush (RideHUD.tsx) and riding about the campus (MountHUD.tsx): the bars under the left thumb, the
 * pedals under the right, the held keys, the plates over the road, the sound's switch. They write `rideInput`, which the riding rules read every frame
 */

/** How far the thumb goes for a full steer, px */
const REACH = 58;
/** On an upright phone the thumb bends more and slides further: a longer way to full lock, gentler round the middle */
const TALL = { reach: 74, soft: 1.55 } as const;
const isTall = (): boolean => window.innerHeight > window.innerWidth;
/** How long each plate stays, ms */
const LASTS: Record<RideCall['kind'], number> = { count: 850, go: 900, near: 900, mult: 1100, goal: 2000, place: 2200, bump: 1300, wall: 1200, air: 1000, fall: 2100, up: 1700, low: 1600, over: 1400 };

export const ICONS = {
  bell: 'M11 3a5 5 0 0 1 5 5v4l1.6 3H4.4L6 12V8a5 5 0 0 1 5-5zM9 18a2 2 0 0 0 4 0',
  boost: 'M12.5 2.5 5 12.5h5.2L9.5 19.5 17 9.5h-5.2z',
  // a hailer, not a loudspeaker: that is the sound's switch
  horn: 'M3 9.2v3.6h3L15.5 17V5L6 9.2zM6.2 13l1.2 5h2.5l-1-4M18.2 8.4l1.8-1.2M18.6 11H21M18.2 13.6l1.8 1.2',
  view: 'M2.5 11S5.6 5.5 11 5.5 19.5 11 19.5 11 16.4 16.5 11 16.5 2.5 11 2.5 11zM11 8.6a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8z',
  leave: 'M12 4H5v14h7M9.5 11H19M16 8l3 3-3 3',
  go: 'M4 11h13M12 6l5 5-5 5',
  back: 'M4 8h9a4.5 4.5 0 0 1 0 9H7M7.5 4.5 4 8l3.5 3.5',
} as const;
export const Icon: React.FC<{ d: string; size?: number }> = ({ d, size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

/** Typing somewhere (the chat, a name): the keys are letters */
export const typing = (e: KeyboardEvent): boolean => Boolean((e.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable="true"]'));

/** The driving keys, held ones by code, so two fingers on two keys never lose one another. `press`: every other key, once as it goes down */
export function useRideKeys(on: boolean, press?: (code: string) => void): void {
  const other = useRef(press);
  other.current = press;
  useEffect(() => {
    if (!on) return;
    const held = new Set<string>();
    const apply = () => {
      const left = held.has('KeyA') || held.has('ArrowLeft');
      const right = held.has('KeyD') || held.has('ArrowRight');
      rideInput.steer = (right ? 1 : 0) - (left ? 1 : 0);
      rideInput.gas = held.has('KeyW') || held.has('ArrowUp') ? 1 : 0;
      rideInput.brake = held.has('KeyS') || held.has('ArrowDown') ? 1 : 0;
      rideInput.boost = held.has('Space') || held.has('ShiftLeft') || held.has('ShiftRight');
    };
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      held.add(e.code);
      apply();
      other.current?.(e.code);
    };
    const up = (e: KeyboardEvent) => {
      if (held.delete(e.code)) apply();
    };
    const off = () => {
      held.clear();
      releaseRide();
    };
    // the chat opened with a key still down: its release goes to the letters
    const focus = (e: FocusEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('input, textarea')) off();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', off);
    window.addEventListener('focusin', focus);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', off);
      window.removeEventListener('focusin', focus);
      off();
    };
  }, [on]);
}

/** The bars under the left thumb: wherever it lands is the middle, and that comes along when it goes further than full lock. Before it lands, a grip shows where */
export const SteerPad: React.FC<{ touch: boolean; className?: string }> = ({ touch, className = '' }) => {
  const from = useRef<{ id: number; x: number; reach: readonly [number, number]; soft: number } | null>(null);
  const [knob, setKnob] = useState<{ x: number; y: number; d: number } | null>(null);
  const end = (id: number) => {
    if (from.current?.id !== id) return;
    from.current = null;
    rideInput.steer = 0;
    setKnob(null);
  };
  useEffect(() => () => void (rideInput.steer = 0), []);
  return (
    <div
      className={`ride-pad ${className}`}
      data-ui-control="true"
      onPointerDown={(e) => {
        if (from.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        // a thumb that lands near the edge has less way to go on that side: full lock is always within its reach
        const tall = isTall();
        const far = tall ? TALL.reach : REACH;
        from.current = { id: e.pointerId, x: e.clientX, reach: [tall ? Math.max(26, Math.min(far, e.clientX - 14)) : far, far], soft: tall ? TALL.soft : 1.25 };
        setKnob({ x: e.clientX, y: e.clientY, d: 0 });
      }}
      onPointerMove={(e) => {
        const f = from.current;
        if (!f || f.id !== e.pointerId) return;
        const d = e.clientX - f.x;
        const reach = f.reach[d < 0 ? 0 : 1];
        if (Math.abs(d) > reach) f.x = e.clientX - Math.sign(d) * reach;
        const s = Math.max(-1, Math.min(1, d / reach));
        // a little dead in the middle, and gentler at first: a thumb is never quite still
        rideInput.steer = Math.sign(s) * Math.pow(Math.max(0, (Math.abs(s) - 0.05) / 0.95), f.soft);
        setKnob({ x: f.x, y: e.clientY, d: s * REACH });
      }}
      onPointerUp={(e) => end(e.pointerId)}
      onPointerCancel={(e) => end(e.pointerId)}
      onLostPointerCapture={(e) => end(e.pointerId)}
    >
      {(knob || touch) && (
        <span className={`ride-knob ${knob ? '' : 'is-resting'}`} style={knob ? { left: knob.x, top: knob.y } : undefined} aria-hidden="true">
          <i style={knob ? { translate: `${knob.d}px 0` } : undefined} />
        </span>
      )}
    </div>
  );
};

type Pedal = 'gas' | 'brake' | 'boost' | 'horn' | 'auto';
/**
 * The right thumb's pedals: go, brake (and back up, standing still), boost, and the horn (a cycle's bell). A thumb rests between them and slides from one to
 * the next without looking: each finger presses whichever is nearest. Boost is the throttle too. `auto`: on an upright phone a switch over GO keeps the
 * throttle open by itself till the brake is touched, so a long road needs no thumb held down
 */
export const Pedals: React.FC<{ boost: number; standing: boolean; bell?: boolean; auto?: boolean }> = ({ boost, standing, bell = false, auto = false }) => {
  const copy = useCopy().ride;
  const box = useRef<HTMLDivElement>(null);
  const fingers = useRef(new Map<number, Pedal>());
  const [down, setDown] = useState<readonly Pedal[]>([]);
  const going = useRef(false);
  const [goes, setGoes] = useState(false);
  const keepGoing = (on: boolean) => {
    going.current = on;
    setGoes(on);
  };
  const nearest = (x: number, y: number): Pedal => {
    let best: Pedal = 'gas';
    let least = Infinity;
    for (const el of box.current?.querySelectorAll<HTMLElement>('[data-pedal]') ?? []) {
      const r = el.getBoundingClientRect();
      if (!r.width) continue; // not shown this way up
      // from its edge, not its middle: the big one is as easy to hit as it looks
      const d = Math.hypot(Math.max(0, Math.abs(x - (r.left + r.right) / 2) - r.width / 2), Math.max(0, Math.abs(y - (r.top + r.bottom) / 2) - r.height / 2));
      if (d < least) [least, best] = [d, el.dataset.pedal as Pedal];
    }
    return best;
  };
  const apply = () => {
    const on = [...new Set(fingers.current.values())];
    if (on.includes('brake') && going.current) keepGoing(false);
    rideInput.gas = on.includes('gas') || going.current ? 1 : 0;
    rideInput.brake = on.includes('brake') ? 1 : 0;
    rideInput.boost = on.includes('boost');
    setDown(on);
  };
  const press = (id: number, x: number, y: number, landed: boolean) => {
    const to = nearest(x, y);
    if (fingers.current.get(id) === to) return;
    // a thumb on the pedals never honks by sliding past it
    if (to === 'horn' || to === 'auto') {
      if (!landed) return;
      if (to === 'horn') rideInput.horn++;
      else keepGoing(!going.current);
    }
    fingers.current.set(id, to);
    apply();
  };
  const lift = (id: number) => {
    if (fingers.current.delete(id)) apply();
  };
  useEffect(() => () => releaseRide(), []);
  // turned on its side the switch is gone, and so is what it held
  useEffect(() => {
    if (!goes) return;
    const turned = () => {
      if (isTall()) return;
      keepGoing(false);
      apply();
    };
    window.addEventListener('resize', turned);
    return () => window.removeEventListener('resize', turned);
  }, [goes]);
  const is = (p: Pedal) => (down.includes(p) ? 'is-down' : '');
  return (
    <div
      ref={box}
      className="ride-pedals"
      data-ui-control="true"
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        press(e.pointerId, e.clientX, e.clientY, true);
      }}
      onPointerMove={(e) => {
        const at = fingers.current.get(e.pointerId);
        if (at && at !== 'horn' && at !== 'auto') press(e.pointerId, e.clientX, e.clientY, false);
      }}
      onPointerUp={(e) => lift(e.pointerId)}
      onPointerCancel={(e) => lift(e.pointerId)}
      onLostPointerCapture={(e) => lift(e.pointerId)}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span data-pedal="horn" role="button" aria-label={bell ? copy.free.bell : copy.hud.horn} className={`ride-pedal ride-pedal-horn ${is('horn')}`}>
        <Icon d={bell ? ICONS.bell : ICONS.horn} size={bell ? 24 : 20} />
      </span>
      <span
        data-pedal="boost"
        role="button"
        aria-label={copy.hud.boost}
        className={`ride-pedal ride-pedal-boost ${boost >= 0.18 ? 'is-ready' : ''} ${is('boost')}`}
        style={{ '--fill': `${Math.round(boost * 360)}deg` } as React.CSSProperties}
      >
        <Icon d={ICONS.boost} size={26} />
        <b>{copy.hud.boost}</b>
      </span>
      <span data-pedal="brake" role="button" aria-label={copy.hud.brake} className={`ride-pedal ride-pedal-brake ${is('brake')}`}>
        <b>{standing ? copy.hud.reverse : copy.hud.brake}</b>
      </span>
      {auto && (
        <span data-pedal="auto" role="button" aria-label={copy.free.autoLong} aria-pressed={goes} className={`ride-pedal ride-pedal-auto ${goes ? 'is-on' : ''} ${is('auto')}`}>
          <b>{copy.free.auto}</b>
        </span>
      )}
      <span data-pedal="gas" role="button" aria-label={copy.hud.gas} className={`ride-pedal ride-pedal-gas ${goes ? 'is-held' : ''} ${is('gas')}`}>
        <b>{copy.hud.gas}</b>
      </span>
    </div>
  );
};

/** A button that answers as the finger lands, and lets go when it leaves */
export const Pad: React.FC<{ className: string; label: string; onDown: () => void; onUp?: () => void; style?: React.CSSProperties; pressed?: boolean; children: React.ReactNode }> = ({ className, label, onDown, onUp, style, pressed, children }) => (
  <button
    type="button"
    data-ui-control="true"
    className={`ride-btn ${className}`}
    aria-label={label}
    aria-pressed={pressed}
    title={label}
    style={style}
    onPointerDown={(e) => {
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      onDown();
    }}
    onPointerUp={onUp}
    onPointerCancel={onUp}
    onLostPointerCapture={onUp}
    onContextMenu={(e) => e.preventDefault()}
    // the keyboard's own press (a pointer's has answered already)
    onClick={(e) => {
      if (e.detail === 0) onDown();
      e.currentTarget.blur();
    }}
  >
    {children}
  </button>
);

/** Every sound of the game on or off, engine, horn and all: the same switch as the campus's own */
export const SoundPad: React.FC<{ word?: boolean }> = ({ word = false }) => {
  const text = useCopy().sound;
  const silent = useStore(muted);
  return (
    <Pad
      className={`${word ? 'ride-btn-pill' : 'ride-btn-small'} ride-sound ${silent ? 'is-silent' : ''}`}
      label={silent ? text.on : text.off}
      pressed={!silent}
      onDown={() => {
        sfx.unlock(); // inside the press, which is when a browser allows sound
        setMuted(!silent);
      }}
    >
      <svg width="19" height="19" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 8.5v5h3.5L11 17.5v-13L6.5 8.5z" fill="currentColor" />
        {silent ? <path d="M14.5 8.5l5 5M19.5 8.5l-5 5" /> : <path d="M14.5 8c1.7 1.7 1.7 4.3 0 6M17 5.5c3.2 3.2 3.2 7.8 0 11" />}
      </svg>
      {word && <span>{silent ? text.on : text.off}</span>}
    </Pad>
  );
};

/** The plates over the road, each gone by itself */
export const Calls: React.FC = () => {
  const copy = useCopy().ride;
  const calls = useStore(rideCalls);
  const [, look] = useState(0);
  useEffect(() => {
    const last = calls[calls.length - 1];
    if (!last) return;
    const id = window.setTimeout(() => look((n) => n + 1), LASTS[last.kind] + 30);
    return () => window.clearTimeout(id);
  }, [calls]);
  const now = performance.now();
  const live = calls.filter((c) => now - c.at < LASTS[c.kind]);
  // the close passes follow one another at the sides; in the middle only the latest, and a stop reached is not talked over by the chain it made
  const middle = live.filter((c) => c.kind !== 'near' && !(c.kind === 'mult' && live.some((g) => g.kind === 'goal'))).slice(-1);
  const near = live.filter((c) => c.kind === 'near').slice(-3);
  const shown = [...near, ...middle];
  return (
    <div className="ride-calls" aria-live="polite">
      {shown.map((c) => {
        if (c.kind === 'near')
          return (
            // two on one side at once: the older one moves up for the newer
            <p key={c.id} className={`ride-near ride-near-${c.side > 0 ? 'right' : 'left'} ride-near-${c.tier}`} style={{ '--n': near.filter((o) => o.kind === 'near' && o.side === c.side && o.id > c.id).length } as React.CSSProperties}>
              {c.points > 0 && <b>+{c.points}</b>}
              <span>{c.oncoming ? copy.calls.oncoming : copy.calls.near[c.tier]}</span>
            </p>
          );
        if (c.kind === 'count' || c.kind === 'go')
          return (
            <p key={c.id} className={`ride-count ${c.kind === 'go' ? 'ride-count-go' : ''}`}>
              {c.kind === 'go' ? copy.calls.go : c.n}
            </p>
          );
        if (c.kind === 'mult')
          return (
            <p key={c.id} className="ride-mult">
              ×{c.mult}
            </p>
          );
        if (c.kind === 'goal')
          return (
            <p key={c.id} className="ride-goal">
              <b>{copy.done[c.station][c.errand] ?? copy.done[c.station][0]}</b>
              <span>
                {copy.calls.seconds(Math.round(c.seconds))} · +{c.points}
              </span>
            </p>
          );
        if (c.kind === 'place')
          return (
            <p key={c.id} className="ride-goal">
              <b>{copy.highway.reached[c.place]}</b>
            </p>
          );
        if (c.kind === 'air')
          return (
            <p key={c.id} className="ride-goal ride-air">
              <b>{copy.calls.air}</b>
              <span>{c.seconds ? copy.free.air(c.seconds) : `+${c.points}`}</span>
            </p>
          );
        if (c.kind === 'fall' || c.kind === 'up') {
          const lines = c.kind === 'up' ? copy.calls.up : copy.calls.fall[c.why];
          return (
            <p key={c.id} className={`ride-spill ride-spill-${c.kind}`}>
              {lines[c.line % lines.length]}
            </p>
          );
        }
        return (
          <p key={c.id} className={`ride-word ride-word-${c.kind}`}>
            {c.kind === 'bump' ? `${copy.calls.bump[c.vehicle]}${c.free ? '' : ` ${copy.calls.lost}`}` : c.kind === 'wall' ? copy.calls.wall : c.kind === 'low' ? copy.calls.low : copy.calls.over}
          </p>
        );
      })}
    </div>
  );
};

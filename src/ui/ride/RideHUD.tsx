import React, { useEffect, useRef, useState } from 'react';
import type { ActivityOverlayProps } from '../../core/activities/types';
import { useStore } from '../../core/activities/store';
import { sfx } from '../../core/audio/sfx';
import { useCopy } from '../../core/copy/VibeContext';
import { releaseRide, rideActs, rideCalls, rideHud, rideInput, rideReady, type RideCall, type RideHudState } from '../../core/ride/rideLive';
import type { RideVehicleId } from '../../core/ride/rideRules';
import type { Cue } from '../../core/ride/roads';

/** How far the thumb goes for a full steer, px */
const REACH = 58;
/** A campus unit is 1.2 m; past 20 m the sign counts in fives */
const metresOf = (units: number): number => {
  const m = units * 1.2;
  return m > 20 ? Math.round(m / 5) * 5 : Math.round(m);
};
/** Closer than this a turn is now: the sign blinks like an indicator (campus units) */
const SOON = 14;
/** How long each plate stays, ms */
const LASTS: Record<RideCall['kind'], number> = { count: 850, go: 900, near: 900, mult: 1100, goal: 2000, bump: 1300, wall: 1200, air: 1000, low: 1600, over: 1400 };
const HINT_MS = 5200;

const ICONS = {
  bell: 'M11 3a5 5 0 0 1 5 5v4l1.6 3H4.4L6 12V8a5 5 0 0 1 5-5zM9 18a2 2 0 0 0 4 0',
  boost: 'M12.5 2.5 5 12.5h5.2L9.5 19.5 17 9.5h-5.2z',
  horn: 'M4 9v4h3l6 4V5L7 9zM16 8.2a4 4 0 0 1 0 5.6',
  view: 'M2.5 11S5.6 5.5 11 5.5 19.5 11 19.5 11 16.4 16.5 11 16.5 2.5 11 2.5 11zM11 8.6a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8z',
  leave: 'M12 4H5v14h7M9.5 11H19M16 8l3 3-3 3',
  go: 'M4 11h13M12 6l5 5-5 5',
  back: 'M4 8h9a4.5 4.5 0 0 1 0 9H7M7.5 4.5 4 8l3.5 3.5',
} as const;
/** The sign's arrows, as painted on a road: a thick line and its head, 48 square */
const ARROWS: Record<Cue['kind'], { line: string; head: string }> = {
  straight: { line: 'M24 43V16', head: '24,3 11,19 37,19' },
  road: { line: 'M24 43V16', head: '24,3 11,19 37,19' },
  left: { line: 'M34 43V25a8 8 0 0 0-8-8H17', head: '3,17 19,4 19,30' },
  right: { line: 'M14 43V25a8 8 0 0 1 8-8h9', head: '45,17 29,4 29,30' },
  'bear-left': { line: 'M31 43V31q0-4-3-7l-9-9', head: '9,5 11.5,24.5 28.5,7.5' },
  'bear-right': { line: 'M17 43V31q0-4 3-7l9-9', head: '39,5 36.5,24.5 19.5,7.5' },
  back: { line: 'M35 43V19a10 10 0 0 0-20 0v8', head: '15,43 2,26 28,26' },
  here: { line: 'M13 44V6', head: '13,5 40,14.5 13,24' },
};
const Icon: React.FC<{ d: string; size?: number }> = ({ d, size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

/** The keys: held ones by code, so two fingers on two keys never lose one another */
function useRideKeys(stage: RideHudState['stage'], start: () => void): void {
  const go = useRef(start);
  go.current = start;
  useEffect(() => {
    const held = new Set<string>();
    const steer = () => {
      const left = held.has('KeyA') || held.has('ArrowLeft');
      const right = held.has('KeyD') || held.has('ArrowRight');
      rideInput.steer = (right ? 1 : 0) - (left ? 1 : 0);
      rideInput.gas = held.has('KeyW') || held.has('ArrowUp') ? 1 : 0;
      rideInput.brake = held.has('KeyS') || held.has('ArrowDown') ? 1 : 0;
      rideInput.boost = held.has('Space') || held.has('ShiftLeft') || held.has('ShiftRight');
    };
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      if (e.code === 'Escape') return rideActs.leave();
      if (stage === 'pick' || stage === 'over') {
        if (e.code === 'Enter' || e.code === 'Space') go.current();
        return;
      }
      if (e.code === 'KeyV') return rideActs.view();
      if (e.code === 'KeyH' || e.code === 'KeyE') {
        rideInput.horn++;
        return;
      }
      if (e.code === 'KeyR') {
        rideInput.reset++;
        return;
      }
      held.add(e.code);
      steer();
    };
    const up = (e: KeyboardEvent) => {
      if (held.delete(e.code)) steer();
    };
    const off = () => {
      held.clear();
      releaseRide();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', off);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', off);
      off();
    };
  }, [stage]);
}

/** The bars under the left thumb: wherever it lands is the middle, and that comes along when it goes further than full lock. Before it lands, a grip shows where */
const SteerPad: React.FC<{ touch: boolean }> = ({ touch }) => {
  const from = useRef<{ id: number; x: number } | null>(null);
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
      className="ride-pad"
      data-ui-control="true"
      onPointerDown={(e) => {
        if (from.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        from.current = { id: e.pointerId, x: e.clientX };
        setKnob({ x: e.clientX, y: e.clientY, d: 0 });
      }}
      onPointerMove={(e) => {
        const f = from.current;
        if (!f || f.id !== e.pointerId) return;
        const d = e.clientX - f.x;
        if (Math.abs(d) > REACH) f.x = e.clientX - Math.sign(d) * REACH;
        const s = Math.max(-1, Math.min(1, d / REACH));
        // a little dead in the middle, and gentler at first: a thumb is never quite still
        rideInput.steer = Math.sign(s) * Math.pow(Math.max(0, (Math.abs(s) - 0.05) / 0.95), 1.25);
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

type Pedal = 'gas' | 'brake' | 'boost' | 'horn';
/**
 * The right thumb's pedals: go, brake (and back up, standing still), boost, and the horn. A thumb rests between them and slides from one to the next without
 * looking: each finger presses whichever is nearest. Boost is the throttle too
 */
const Pedals: React.FC<{ hud: RideHudState }> = ({ hud }) => {
  const copy = useCopy().ride;
  const box = useRef<HTMLDivElement>(null);
  const fingers = useRef(new Map<number, Pedal>());
  const [down, setDown] = useState<readonly Pedal[]>([]);
  const nearest = (x: number, y: number): Pedal => {
    let best: Pedal = 'gas';
    let least = Infinity;
    for (const el of box.current?.querySelectorAll<HTMLElement>('[data-pedal]') ?? []) {
      const r = el.getBoundingClientRect();
      // from its edge, not its middle: the big one is as easy to hit as it looks
      const d = Math.hypot(Math.max(0, Math.abs(x - (r.left + r.right) / 2) - r.width / 2), Math.max(0, Math.abs(y - (r.top + r.bottom) / 2) - r.height / 2));
      if (d < least) [least, best] = [d, el.dataset.pedal as Pedal];
    }
    return best;
  };
  const apply = () => {
    const on = [...new Set(fingers.current.values())];
    rideInput.gas = on.includes('gas') ? 1 : 0;
    rideInput.brake = on.includes('brake') ? 1 : 0;
    rideInput.boost = on.includes('boost');
    setDown(on);
  };
  const press = (id: number, x: number, y: number, landed: boolean) => {
    const to = nearest(x, y);
    if (fingers.current.get(id) === to) return;
    // a thumb on the pedals never honks by sliding past it
    if (to === 'horn') {
      if (!landed) return;
      rideInput.horn++;
    }
    fingers.current.set(id, to);
    apply();
  };
  const lift = (id: number) => {
    if (fingers.current.delete(id)) apply();
  };
  useEffect(() => () => releaseRide(), []);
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
        if (at && at !== 'horn') press(e.pointerId, e.clientX, e.clientY, false);
      }}
      onPointerUp={(e) => lift(e.pointerId)}
      onPointerCancel={(e) => lift(e.pointerId)}
      onLostPointerCapture={(e) => lift(e.pointerId)}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span data-pedal="horn" role="button" aria-label={copy.hud.horn} className={`ride-pedal ride-pedal-horn ${is('horn')}`}>
        <Icon d={ICONS.horn} />
      </span>
      <span
        data-pedal="boost"
        role="button"
        aria-label={copy.hud.boost}
        className={`ride-pedal ride-pedal-boost ${hud.boost >= 0.18 ? 'is-ready' : ''} ${is('boost')}`}
        style={{ '--fill': `${Math.round(hud.boost * 360)}deg` } as React.CSSProperties}
      >
        <Icon d={ICONS.boost} size={26} />
        <b>{copy.hud.boost}</b>
      </span>
      <span data-pedal="brake" role="button" aria-label={copy.hud.brake} className={`ride-pedal ride-pedal-brake ${is('brake')}`}>
        <b>{hud.stage === 'ride' && hud.speed < 2 ? copy.hud.reverse : copy.hud.brake}</b>
      </span>
      <span data-pedal="gas" role="button" aria-label={copy.hud.gas} className={`ride-pedal ride-pedal-gas ${is('gas')}`}>
        <b>{copy.hud.gas}</b>
      </span>
    </div>
  );
};

/** The one thing that shows the way: a road sign with the next turn on it, how far off it is, and under it where you are going. All the driving is yours */
const Way: React.FC<{ hud: RideHudState }> = ({ hud }) => {
  const copy = useCopy().ride;
  const { cue, goal } = hud;
  if (!goal) return null;
  const turn = cue.kind !== 'straight' && cue.kind !== 'here' && cue.kind !== 'road';
  const soon = turn && cue.metres < SOON;
  const arrow = ARROWS[cue.kind];
  const metres = cue.kind === 'straight' || cue.kind === 'here' ? goal.metres : cue.metres;
  return (
    <div className={`ride-way ${cue.kind === 'road' ? 'is-off' : cue.kind === 'here' ? 'is-here' : ''}`}>
      <div className="ride-sign">
        <svg key={cue.kind} className={soon ? 'is-soon' : ''} viewBox="0 0 48 48" aria-hidden="true" style={cue.kind === 'road' ? { rotate: `${Math.round((-cue.angle * 180) / Math.PI)}deg` } : undefined}>
          <path d={arrow.line} fill="none" stroke="currentColor" strokeWidth={cue.kind === 'here' ? 4.5 : 9} strokeLinecap="butt" strokeLinejoin="round" />
          <polygon points={arrow.head} fill="currentColor" />
        </svg>
        <p>
          <b>{turn && cue.metres < 5 ? copy.cues.now : copy.hud.metres(metresOf(metres))}</b>
          <span>{copy.cues[cue.kind]}</span>
        </p>
      </div>
      <p className="ride-to" key={hud.goals}>
        <b>{copy.stations[goal.station]}</b>
        <span>{copy.errands[goal.station][goal.errand] ?? copy.errands[goal.station][0]}</span>
      </p>
    </div>
  );
};

/** A button that answers as the finger lands, and lets go when it leaves */
const Pad: React.FC<{ className: string; label: string; onDown: () => void; onUp?: () => void; style?: React.CSSProperties; children: React.ReactNode }> = ({ className, label, onDown, onUp, style, children }) => (
  <button
    type="button"
    data-ui-control="true"
    className={`ride-btn ${className}`}
    aria-label={label}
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
  >
    {children}
  </button>
);

/** The plates over the road, each gone by itself */
const Calls: React.FC = () => {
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
              <b>+{c.points}</b>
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
        if (c.kind === 'air')
          return (
            <p key={c.id} className="ride-goal ride-air">
              <b>{copy.calls.air}</b>
              <span>+{c.points}</span>
            </p>
          );
        return (
          <p key={c.id} className={`ride-word ride-word-${c.kind}`}>
            {c.kind === 'bump' ? copy.calls.bump[c.vehicle] : c.kind === 'wall' ? copy.calls.wall : c.kind === 'low' ? copy.calls.low : copy.calls.over}
          </p>
        );
      })}
    </div>
  );
};

const VEHICLES: readonly RideVehicleId[] = ['scooter', 'auto'];
const ART: Record<RideVehicleId, string> = { scooter: '🛵', auto: '🛺' };

/** Before the start: which one, seen from where, go */
const Pick: React.FC<{ hud: RideHudState; touch: boolean; vehicle: RideVehicleId; onVehicle: (v: RideVehicleId) => void; onStart: () => void }> = ({ hud, touch, vehicle, onVehicle, onStart }) => {
  const copy = useCopy().ride;
  return (
    <section className="ride-sheet pointer-events-auto" data-ui-control="true">
      <header className="ride-sheet-head">
        <p className="ride-sheet-tag">{copy.name}</p>
        <h2>{copy.pick.title}</h2>
        <p className="ride-sheet-sub">{copy.pick.sub}</p>
      </header>
      <div className="ride-sheet-body">
        <div className="ride-vehicles" role="radiogroup" aria-label={copy.pick.choose}>
          {VEHICLES.map((v) => (
            <button key={v} type="button" role="radio" aria-checked={vehicle === v} data-ui-control="true" className={`ride-vehicle ${vehicle === v ? 'is-on' : ''}`} onClick={() => (sfx.tagged(), onVehicle(v))}>
              <span className="ride-vehicle-art" aria-hidden="true">
                {ART[v]}
              </span>
              <span>
                <b>{copy.pick.vehicles[v].name}</b>
                <small>{copy.pick.vehicles[v].line}</small>
              </span>
            </button>
          ))}
        </div>
        <p className="ride-sheet-row">
          <button type="button" data-ui-control="true" className="ride-link" onClick={() => rideActs.view()}>
            <Icon d={ICONS.view} size={17} />
            {copy.pick.view[hud.view]}
          </button>
          {hud.best > 0 && <span className="ride-best">{copy.pick.best(hud.best)}</span>}
        </p>
      </div>
      <footer className="ride-sheet-foot">
        <button type="button" data-ui-control="true" className="class-choice class-choice-leave" onClick={() => rideActs.leave()}>
          <span className="class-choice-label">{copy.leave}</span>
          {!touch && <span className="hud-keytag">[Esc]</span>}
        </button>
        <button type="button" data-ui-control="true" className="class-choice class-choice-main ride-start" onClick={onStart}>
          <span className="class-choice-label">{copy.pick.start}</span>
          {!touch && <span className="hud-keytag">[Enter]</span>}
        </button>
      </footer>
    </section>
  );
};

/** The bell has rung: what the register says, the numbers, once more or back */
const Card: React.FC<{ hud: RideHudState; touch: boolean; onAgain: () => void }> = ({ hud, touch, onAgain }) => {
  const copy = useCopy().ride;
  const r = hud.result;
  if (!r) return null;
  return (
    <section className="ride-sheet ride-card pointer-events-auto" data-ui-control="true" aria-live="assertive">
      <header className="ride-sheet-head">
        <p className="ride-sheet-tag">{copy.card.title}</p>
        <p className={`ride-stamp ride-stamp-${r.rank}`}>{copy.ranks[r.rank].stamp}</p>
        <p className="ride-sheet-sub">{copy.ranks[r.rank].line}</p>
      </header>
      <div className="ride-sheet-body">
        <p className="ride-card-score">
          <b>{r.score.toLocaleString('en-IN')}</b>
          <span className={r.newBest ? 'is-new' : ''}>{r.newBest ? copy.card.newBest : copy.card.best(hud.best)}</span>
        </p>
        <dl className="ride-card-stats">
          <div>
            <dt>{copy.card.stops}</dt>
            <dd>{r.goals}</dd>
          </div>
          <div>
            <dt>{copy.card.near}</dt>
            <dd>{r.near}</dd>
          </div>
          <div>
            <dt>{copy.card.chain}</dt>
            <dd>×{r.bestMult}</dd>
          </div>
        </dl>
      </div>
      <footer className="ride-sheet-foot">
        <button type="button" data-ui-control="true" className="class-choice class-choice-leave" onClick={() => rideActs.leave()}>
          <span className="class-choice-label">{copy.leave}</span>
          {!touch && <span className="hud-keytag">[Esc]</span>}
        </button>
        <button type="button" data-ui-control="true" className="class-choice class-choice-main" onClick={onAgain}>
          <span className="class-choice-label">{copy.card.again}</span>
          {!touch && <span className="hud-keytag">[Enter]</span>}
        </button>
      </footer>
    </section>
  );
};

/**
 * The Campus Ride's HUD (core/ride): the bell's clock and the sign with the next turn at the top, the score with its chain on the right, the plates for
 * what just happened, and on a phone the bars under the left thumb and the pedals under the right. The middle of the picture stays the road's
 */
const RideHUD: React.FC<ActivityOverlayProps> = ({ session, isTouchDevice }) => {
  const copy = useCopy().ride;
  const hud = useStore(rideHud);
  const ready = useStore(rideReady);
  const bot = (session.memory.options as { bot?: boolean } | undefined)?.bot === true;
  const [vehicle, setVehicle] = useState<RideVehicleId | null>(null);
  const chosen = vehicle ?? hud.vehicle;
  const start = () => {
    sfx.unlock();
    rideActs.start(chosen);
  };
  useRideKeys(hud.stage, start);
  const riding = hud.stage === 'ready' || hud.stage === 'ride';
  const [hint, setHint] = useState(false);
  useEffect(() => {
    if (hud.stage !== 'ready' || bot) return;
    setHint(true);
    const id = window.setTimeout(() => setHint(false), HINT_MS);
    return () => window.clearTimeout(id);
  }, [hud.stage, bot]);
  if (!ready) return null;
  const low = hud.stage === 'ride' && hud.left < 10;
  return (
    <div className={`ride-hud ${isTouchDevice ? 'is-touch' : ''} ${hud.boosting ? 'is-boosting' : ''}`}>
      {riding && !bot && <SteerPad touch={isTouchDevice} />}
      {riding && <div className="ride-rush" aria-hidden="true" />}
      {low && <div className="ride-low" aria-hidden="true" />}
      {riding && (
        <div className="ride-top">
          <div className={`ride-bell ${low ? 'is-low' : ''}`} aria-label={copy.hud.bell}>
            <Icon d={ICONS.bell} size={22} />
            <b>{Math.ceil(hud.left)}</b>
          </div>
          <Way hud={hud} />
        </div>
      )}
      {riding && (
        <div className="ride-score">
          <b>{hud.score.toLocaleString('en-IN')}</b>
          <span className={`ride-chain ${hud.mult > 1 ? 'is-on' : ''}`}>
            <strong>×{hud.mult}</strong>
            <i style={{ scale: `${hud.holds} 1` }} />
          </span>
          {hud.view === 'chase' && <em>{hud.speed} km/h</em>}
        </div>
      )}
      <Calls />
      {riding && !bot && !isTouchDevice && <p className={`ride-keys ${hint ? '' : 'is-quiet'}`}>{copy.keys}</p>}
      {riding && !bot && isTouchDevice && hint && <p className="ride-hint">{copy.touchHint}</p>}
      {riding && !bot && (
        <div className="ride-tools">
          <Pad className="ride-btn-small" label={copy.leave} onDown={() => rideActs.leave()}>
            <Icon d={ICONS.leave} size={18} />
          </Pad>
          <Pad className="ride-btn-small" label={copy.hud.view} onDown={() => rideActs.view()}>
            <Icon d={ICONS.view} size={18} />
          </Pad>
        </div>
      )}
      {riding && !bot && isTouchDevice && <Pedals hud={hud} />}
      {hud.stage === 'ride' && !bot && (hud.stuck || (hud.cue.kind === 'road' && hud.cue.metres > 12)) && (
        <Pad className="ride-back" label={copy.hud.reset} onDown={() => rideInput.reset++}>
          <Icon d={ICONS.back} size={18} />
          <span>{copy.hud.reset}</span>
          {!isTouchDevice && <span className="hud-keytag">[R]</span>}
        </Pad>
      )}
      {riding && !isTouchDevice && (
        <div className={`ride-meter ${hud.boost >= 0.18 ? 'is-ready' : ''}`}>
          <Icon d={ICONS.boost} size={16} />
          <i>
            <u style={{ scale: `${hud.boost} 1` }} />
          </i>
        </div>
      )}
      {hud.stage === 'pick' && <Pick hud={hud} touch={isTouchDevice} vehicle={chosen} onVehicle={setVehicle} onStart={start} />}
      {hud.stage === 'over' && <Card hud={hud} touch={isTouchDevice} onAgain={start} />}
    </div>
  );
};
export default RideHUD;

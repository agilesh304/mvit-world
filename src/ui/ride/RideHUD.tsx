import React, { useEffect, useRef, useState } from 'react';
import type { ActivityOverlayProps } from '../../core/activities/types';
import { useStore } from '../../core/activities/store';
import { sfx } from '../../core/audio/sfx';
import { useCopy } from '../../core/copy/VibeContext';
import { releaseRide, rideActs, rideCalls, rideHud, rideInput, rideReady, type RideCall, type RideHudState } from '../../core/ride/rideLive';
import type { RideVehicleId } from '../../core/ride/rideRules';

/** How far the thumb goes for a full steer, px */
const REACH = 58;
/** How long each plate stays, ms */
const LASTS: Record<RideCall['kind'], number> = { count: 850, go: 900, near: 900, mult: 1100, goal: 2000, bump: 1300, low: 1600, over: 1400 };
const HINT_MS = 5200;

const ICONS = {
  bell: 'M11 3a5 5 0 0 1 5 5v4l1.6 3H4.4L6 12V8a5 5 0 0 1 5-5zM9 18a2 2 0 0 0 4 0',
  boost: 'M12.5 2.5 5 12.5h5.2L9.5 19.5 17 9.5h-5.2z',
  horn: 'M4 9v4h3l6 4V5L7 9zM16 8.2a4 4 0 0 1 0 5.6',
  view: 'M2.5 11S5.6 5.5 11 5.5 19.5 11 19.5 11 16.4 16.5 11 16.5 2.5 11 2.5 11zM11 8.6a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8z',
  leave: 'M12 4H5v14h7M9.5 11H19M16 8l3 3-3 3',
  go: 'M4 11h13M12 6l5 5-5 5',
} as const;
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
      rideInput.brake = held.has('KeyS') || held.has('ArrowDown');
      rideInput.boost = held.has('Space') || held.has('ShiftLeft') || held.has('ShiftRight') || held.has('KeyW') || held.has('ArrowUp');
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

/** Drag anywhere to steer: the thumb's own place is the middle, and it comes along when it goes further than a full steer */
const SteerPad: React.FC = () => {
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
        rideInput.steer = Math.sign(s) * Math.pow(Math.max(0, (Math.abs(s) - 0.06) / 0.94), 1.15);
        setKnob({ x: f.x, y: e.clientY, d: s * REACH });
      }}
      onPointerUp={(e) => end(e.pointerId)}
      onPointerCancel={(e) => end(e.pointerId)}
      onLostPointerCapture={(e) => end(e.pointerId)}
    >
      {knob && (
        <span className="ride-knob" style={{ left: knob.x, top: knob.y }} aria-hidden="true">
          <i style={{ translate: `${knob.d}px 0` }} />
        </span>
      )}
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
                {copy.calls.seconds(c.seconds)} · +{c.points}
              </span>
            </p>
          );
        return (
          <p key={c.id} className={`ride-word ride-word-${c.kind}`}>
            {c.kind === 'bump' ? copy.calls.bump[c.vehicle] : c.kind === 'low' ? copy.calls.low : copy.calls.over}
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
 * The Campus Ride's HUD (core/ride): the bell's clock over the road with the next stop under it, the score with its chain on the right, the
 * plates for what just happened, and on a phone the boost, brake and horn under the right thumb while the whole screen steers. The middle of the
 * picture stays the road's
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
      {riding && !bot && <SteerPad />}
      {riding && <div className="ride-rush" aria-hidden="true" />}
      {low && <div className="ride-low" aria-hidden="true" />}
      {riding && (
        <div className={`ride-bell ${low ? 'is-low' : ''}`}>
          <Icon d={ICONS.bell} size={22} />
          <b>{Math.ceil(hud.left)}</b>
          <span>{copy.hud.bell}</span>
        </div>
      )}
      {riding && hud.goal && (
        <div className="ride-task" key={`${hud.goals}`}>
          <b>{copy.stations[hud.goal.station]}</b>
          <span>{copy.errands[hud.goal.station][hud.goal.errand] ?? copy.errands[hud.goal.station][0]}</span>
          <em>{copy.hud.metres(hud.goal.metres)}</em>
        </div>
      )}
      {riding && (
        <div className="ride-score">
          <b>{hud.score.toLocaleString('en-IN')}</b>
          <span className={`ride-chain ${hud.mult > 1 ? 'is-on' : ''}`}>
            <strong>×{hud.mult}</strong>
            <i style={{ scale: `${hud.holds} 1` }} />
          </span>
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
      {riding && !bot && isTouchDevice && (
        <div className="ride-thumb">
          <Pad className="ride-btn-horn" label={copy.hud.horn} onDown={() => rideInput.horn++}>
            <Icon d={ICONS.horn} />
          </Pad>
          <Pad className="ride-btn-brake" label={copy.hud.brake} onDown={() => (rideInput.brake = true)} onUp={() => (rideInput.brake = false)}>
            <span>{copy.hud.brake}</span>
          </Pad>
          <Pad
            className={`ride-btn-boost ${hud.boost >= 0.18 ? 'is-ready' : ''}`}
            label={copy.hud.boost}
            onDown={() => (rideInput.boost = true)}
            onUp={() => (rideInput.boost = false)}
            style={{ '--fill': `${Math.round(hud.boost * 360)}deg` } as React.CSSProperties}
          >
            <Icon d={ICONS.boost} size={30} />
            <span>{copy.hud.boost}</span>
          </Pad>
        </div>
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

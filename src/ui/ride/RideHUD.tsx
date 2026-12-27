import React, { useEffect, useState } from 'react';
import type { ActivityOverlayProps } from '../../core/activities/types';
import { useStore } from '../../core/activities/store';
import { muted, setMuted, sfx } from '../../core/audio/sfx';
import { useCopy } from '../../core/copy/VibeContext';
import { rideActs, rideHud, rideInput, rideReady, type RideHudState } from '../../core/ride/rideLive';
import type { RideVehicleId } from '../../core/ride/rideRules';
import type { Cue } from '../../core/ride/roads';
import { Calls, ICONS, Icon, Pad, Pedals, SoundPad, SteerPad, useRideKeys } from './RideControls';

/** A campus unit is 1.2 m; past 20 m the sign counts in fives */
const metresOf = (units: number): number => {
  const m = units * 1.2;
  return m > 20 ? Math.round(m / 5) * 5 : Math.round(m);
};
/** Closer than this a turn is now: the sign blinks like an indicator (campus units) */
const SOON = 14;
const HINT_MS = 5200;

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

const VEHICLES: readonly RideVehicleId[] = ['scooter', 'auto'];
const ART: Record<RideVehicleId, string> = { scooter: '🛵', auto: '🛺' };

/** Before the start: against the bell or just out for a ride, which one, seen from where, go */
const Pick: React.FC<{ hud: RideHudState; touch: boolean; vehicle: RideVehicleId; free: boolean; onVehicle: (v: RideVehicleId) => void; onFree: (free: boolean) => void; onStart: () => void }> = ({ hud, touch, vehicle, free, onVehicle, onFree, onStart }) => {
  const copy = useCopy().ride;
  return (
    <section className="ride-sheet pointer-events-auto" data-ui-control="true">
      <header className="ride-sheet-head">
        <p className="ride-sheet-tag">{copy.name}</p>
        <div className="ride-modes" role="radiogroup" aria-label={copy.pick.mode}>
          {[false, true].map((f) => (
            <button key={String(f)} type="button" role="radio" aria-checked={free === f} data-ui-control="true" className={`ride-mode ${free === f ? 'is-on' : ''}`} onClick={() => (sfx.tagged(), onFree(f))}>
              {f ? copy.free.title : copy.pick.title}
            </button>
          ))}
        </div>
        <p className="ride-sheet-sub">{free ? copy.free.sub : copy.pick.sub}</p>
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
                <small>{free ? copy.pick.vehicles[v].free : copy.pick.vehicles[v].line}</small>
              </span>
            </button>
          ))}
        </div>
        <p className="ride-sheet-row">
          <button type="button" data-ui-control="true" className="ride-link" onClick={() => rideActs.view()}>
            <Icon d={ICONS.view} size={17} />
            {copy.pick.view[hud.view]}
          </button>
          {hud.best > 0 && !free && <span className="ride-best">{copy.pick.best(hud.best)}</span>}
          <SoundPad />
        </p>
      </div>
      <footer className="ride-sheet-foot">
        <button type="button" data-ui-control="true" className="class-choice class-choice-leave" onClick={() => rideActs.leave()}>
          <span className="class-choice-label">{copy.leave}</span>
          {!touch && <span className="hud-keytag">[Esc]</span>}
        </button>
        <button type="button" data-ui-control="true" className="class-choice class-choice-main ride-start" onClick={onStart}>
          <span className="class-choice-label">{free ? copy.free.start : copy.pick.start}</span>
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
  const [free, setFree] = useState(false);
  const start = () => {
    sfx.unlock();
    rideActs.start(chosen);
  };
  /** out onto the campus with it: no clock, no errands (App: the curtain, then onto the one parked by the Main Gate) */
  const go = () => {
    if (!free) return start();
    sfx.unlock();
    rideActs.free(chosen);
  };
  useRideKeys(!bot, (code) => {
    if (code === 'Escape') return rideActs.leave();
    if (hud.stage === 'pick' || hud.stage === 'over') {
      if (code === 'Enter' || code === 'Space') (hud.stage === 'pick' ? go : start)();
    } else if (code === 'KeyV') rideActs.view();
    else if (code === 'KeyH' || code === 'KeyE') rideInput.horn++;
    else if (code === 'KeyR') rideInput.reset++;
    else if (code === 'KeyN') setMuted(!muted.get());
  });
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
          <SoundPad />
        </div>
      )}
      {riding && !bot && isTouchDevice && <Pedals boost={hud.boost} standing={hud.stage === 'ride' && hud.speed < 2} />}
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
      {hud.stage === 'pick' && <Pick hud={hud} touch={isTouchDevice} vehicle={chosen} free={free} onVehicle={(v) => (setVehicle(v), rideActs.choose(v))} onFree={setFree} onStart={go} />}
      {hud.stage === 'over' && <Card hud={hud} touch={isTouchDevice} onAgain={start} />}
    </div>
  );
};
export default RideHUD;

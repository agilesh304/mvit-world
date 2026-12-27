import React, { useEffect, useRef, useState } from 'react';
import { useCopy } from '../../core/copy/VibeContext';
import { useStore } from '../../core/activities/store';
import { leagueAim, leagueInput, leagueView, lookBy, pointerLock, type MatchFeedLine } from '../../core/league/leagueLive';
import { thumbStick } from '../../core/controller/sprintStick';
import { mobileControlState } from '../../core/controller/MobileControls';
import { GEAR_ORDER, MATCH, type GearId } from '../../core/league/leagueRules';
import { TEAM_COLOURS, type Team } from '../../core/league/arenaLayout';
import { duelLeftIn, squad, squadToLobby } from '../../core/league/squad';
import { askFullscreen } from '../../core/fullscreen';
import { setDrum } from '../../core/audio/worldAmbience';
import { hudEditing, hudStyle, useHudLayout } from '../../core/league/hudLayout';
import { POPS, STREAK, callout, inkOnGlass, popLabels, reticle } from '../../core/league/combatFeel';

interface MatchHUDProps {
  touch: boolean;
  onLeave: () => void;
}

/** A duel's end card goes back to campus by itself after this many seconds */
export const DUEL_END_S = 12;

const clockText = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;
const teamText = (t: Team) => (t === 'blue' ? '#8fb6f5' : '#ffb27a');

/** A held button: pointer down sets, up, cancel or a lost capture clears. Never a click, so the thumb can stay on it */
function holdProps(set: (on: boolean) => void) {
  return {
    'data-ui-control': 'true',
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      set(true);
    },
    onPointerUp: () => set(false),
    onPointerCancel: () => set(false),
    onLostPointerCapture: () => set(false),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  } as const;
}

/**
 * A button that acts the moment it is touched. Never a click: a phone sends no click for a second finger, so with a thumb on the stick or on
 * Splash a click button does nothing (Duck could not be let go). The keyboard's Enter and Space still come as a click without a pointer
 */
function pressProps(act: () => void) {
  return {
    'data-ui-control': 'true',
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      if (e.button === 0) act();
    },
    onClick: (e: React.MouseEvent<HTMLButtonElement>) => {
      e.currentTarget.blur();
      if (e.detail === 0) act();
    },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  } as const;
}
const toggleDuck = () => {
  leagueInput.crouch = !leagueInput.crouch;
};
const openDesk = () => {
  leagueInput.desk++;
};
const askDash = () => {
  leagueInput.dash++;
};
const holdReticle = (el: HTMLElement | null) => {
  reticle.el = el;
  reticle.bloom = -1;
};

/** The numbers off your splashes: labels the match writes and moves itself (MatchScene `drawPops`), so React draws them once */
const PopLayer = React.memo(function PopLayer() {
  return (
    <div className="league-pops" aria-hidden="true">
      {Array.from({ length: POPS.max }, (_, i) => (
        <span key={i} className="league-pop" style={{ opacity: 0 }} ref={(el) => void (popLabels[i] = el)} />
      ))}
    </div>
  );
});

/** A streak called out under the score, and ink on the glasses when a big splash lands on you: each plays once and goes by itself */
const Moments: React.FC = () => {
  const t = useCopy().league.match;
  const call = useStore(callout);
  const ink = useStore(inkOnGlass);
  return (
    <>
      {ink && (
        <div key={`ink${ink.id}`} className={`league-ink league-ink-${ink.spot} ${ink.heavy ? 'league-ink-heavy' : ''}`} style={{ ['--ink' as string]: ink.colour }} aria-hidden="true">
          <span /><span /><span />
        </div>
      )}
      {call && (
        <div key={`call${call.id}`} className={`league-call league-call-${call.kind}`} style={{ animationDuration: `${STREAK.shows}s` }} role="status">
          {t.calls[call.kind]}
        </div>
      )}
    </>
  );
};

/** A phone held upright (the arena reads best sideways) */
function usePortrait(): boolean {
  const query = '(orientation: portrait)';
  const [portrait, setPortrait] = useState(() => typeof window !== 'undefined' && window.matchMedia?.(query).matches === true);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return;
    const on = () => setPortrait(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return portrait;
}

/**
 * The match on screen, over the arena HUD, laid out like a shooter. Score and clock, Cleanliness, the feed; the crosshair in the middle of the
 * picture with a hit mark when your splash lands and arcs that point to where a splash on you came from; overhead bars are in the scene.
 * - Laptop: the gear bar at the bottom with the keys, and "Click to aim" until the mouse is captured.
 * - Phone: the gear bar bottom centre; Splash (hold, and drag it to aim while splashing), Zoom, Desk, Duck and Jump in an arc under the
 *   right thumb; the floating stick on the left is MobileControls. Upright, a banner suggests turning the phone.
 */
export const MatchHUD: React.FC<MatchHUDProps> = ({ touch, onLeave }) => {
  const copy = useCopy();
  const t = copy.league.match;
  const view = useStore(leagueView);
  const lock = useStore(pointerLock);
  const room = useStore(squad);
  const guest = room.role === 'guest';
  const portrait = usePortrait();
  const { layout } = useHudLayout();
  const editing = useStore(hudEditing);
  const [rotateHidden, setRotateHidden] = useState(false);
  const [hit, setHit] = useState(0);
  const lastLanded = useRef(0);
  const [firing, setFiring] = useState(false);
  const [lifting, setLifting] = useState(false);
  const [jumping, setJumping] = useState(false);
  const [zoomOn, setZoomOn] = useState(false);
  const fireDrag = useRef<{ id: number; x: number; y: number } | null>(null);
  useEffect(() => {
    if (!view) return;
    if (view.landed > lastLanded.current) setHit((n) => n + 1);
    lastLanded.current = view.landed;
  }, [view]);
  // "Splash!" for a moment when the countdown runs out
  const phase = view?.phase;
  const [go, setGo] = useState(false);
  const lastPhase = useRef(phase);
  useEffect(() => {
    if (lastPhase.current === 'countdown' && phase === 'play') {
      setGo(true);
      const id = window.setTimeout(() => setGo(false), 1100);
      lastPhase.current = phase;
      return () => window.clearTimeout(id);
    }
    lastPhase.current = phase;
  }, [phase]);
  // the festival drum: driving through the countdown and once either side is two soaks from winning or the clock is nearly out
  const tense = !view ? 0 : view.phase === 'countdown' ? 1 : view.phase === 'play' && (Math.max(view.score.blue, view.score.orange) >= view.target - 2 || view.clock <= 20) ? 0.85 : 0;
  useEffect(() => {
    setDrum(tense);
  }, [tense]);
  useEffect(() => () => setDrum(0), []);
  // the end card covers the screen: let go of the stick and the held buttons under it
  const over = !!view?.over;
  const kneeling = view ? view.you.state !== 'play' : false;
  // a duel from the campus is one match: its end card counts down and takes both back (core/duel)
  const duel = room.duel;
  const [backIn, setBackIn] = useState(DUEL_END_S);
  useEffect(() => {
    if (!over || !duel) return;
    setBackIn(DUEL_END_S);
    const id = window.setInterval(() => setBackIn((s) => s - 1), 1000);
    return () => window.clearInterval(id);
  }, [over, duel]);
  const leaveRef = useRef(onLeave);
  leaveRef.current = onLeave;
  useEffect(() => {
    if (over && duel && backIn <= 0) leaveRef.current();
  }, [over, duel, backIn]);
  // a duel's other player left (squad.ts afterLeave): the match stands still, a card says who, and App takes this player back after 6 s
  const left = room.duel ? room.left : null;
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!left) return;
    const id = window.setInterval(() => setTick((n) => n + 1), 500);
    return () => window.clearInterval(id);
  }, [left]);
  const stopped = over || !!left;
  useEffect(() => {
    if (!stopped) return;
    thumbStick.release();
    leagueInput.fire = false;
    leagueInput.highFive = false;
    mobileControlState.jump = false;
    leagueAim.zoom = false;
    fireDrag.current = null;
    setFiring(false);
    setLifting(false);
    setJumping(false);
    setZoomOn(false);
    if (document.pointerLockElement) document.exitPointerLock?.();
  }, [stopped]);
  // kneeling drops the zoom
  useEffect(() => {
    if (!kneeling || !touch) return;
    leagueAim.zoom = false;
    setZoomOn(false);
  }, [kneeling, touch]);
  useEffect(
    () => () => {
      leagueInput.fire = false;
      leagueInput.highFive = false;
      mobileControlState.jump = false;
      leagueAim.zoom = false;
    },
    []
  );
  if (!view) return null;
  const you = view.you;
  const name = (n: string, isYou: boolean) => (isYou ? t.you : n);
  const feedText = (f: MatchFeedLine) =>
    f.kind === 'soak' ? t.feed.soak(name(f.by, f.byYou), name(f.who, f.whoYou)) : f.kind === 'highFive' ? t.feed.highFive(name(f.by, f.byYou), name(f.who, f.whoYou)) : f.kind === 'drum' ? t.feed.drum(name(f.by, f.byYou)) : f.kind === 'crateReady' ? `⚡ ${t.crateReady}` : t.feed.crate(name(f.who, f.whoYou));
  const meterColour = you.clean > 60 ? '#5fd38a' : you.clean > 30 ? '#f0c51c' : '#ff6b8a';
  const playing = view.phase === 'play';
  const setFire = (on: boolean) => {
    leagueInput.fire = on;
    setFiring(on);
    if (!on) fireDrag.current = null;
  };
  const setLift = (on: boolean) => {
    leagueInput.highFive = on;
    setLifting(on);
  };
  const setJump = (on: boolean) => {
    mobileControlState.jump = on;
    setJumping(on);
  };
  const gearCount = (g: GearId) => (g === 'bottle' ? <span className="league-tank" style={{ ['--fill' as string]: `${Math.round(you.tank * 100)}%` }} /> : g === 'balloon' ? <span className="text-[11px] font-bold">×{you.balloons}</span> : <span className="text-[11px] font-bold">∞</span>);
  // a slot answers the moment a finger lands (never a click: a thumb that slides a hair, or a second finger while Splash is held, lost it)
  const pick = (g: GearId) => {
    leagueInput.gearPick = g;
  };
  const gearSlot = (g: GearId, i: number) => {
    const ready = you.ready[g];
    const on = (you.picking ?? you.gear) === g;
    return (
      <button
        key={g}
        type="button"
        data-ui-control="true"
        onPointerDown={(e) => {
          e.stopPropagation();
          if (e.button === 0) pick(g);
        }}
        onClick={(e) => {
          e.currentTarget.blur();
          if (e.detail === 0) pick(g); // the keyboard's Enter or Space; a pointer has already picked on the way down
        }}
        onContextMenu={(e) => e.preventDefault()}
        title={t.gear[g]}
        aria-label={t.gear[g]}
        aria-pressed={on}
        className={`${touch ? 'league-gear' : 'league-slot'} pointer-events-auto relative ${on ? (touch ? 'league-gear-on' : 'league-slot-on') : ''} ${ready < 1 ? 'league-gear-wait' : ''}`}
      >
        {!touch && <kbd className="key">{i + 1}</kbd>}
        <span className={touch ? 'text-[11px] font-bold leading-none' : 'text-[13px] font-semibold'}>{t.gearShort[g]}</span>
        {gearCount(g)}
        {/* reloading: the band drawing back, the tank filling, the next balloon */}
        {ready < 1 && <span className="league-ready" aria-hidden="true"><span style={{ width: `${Math.round(ready * 100)}%` }} /></span>}
      </button>
    );
  };
  const aiming = playing && you.state === 'play';
  // laptop: before the mouse is captured, say how; once captured the cursor is gone and so is the line
  const prompt = !touch && !view.over && lock !== 'locked' ? (lock === 'blocked' ? t.aimDrag : t.aimPrompt) : null;

  return (
    <div className="pointer-events-none fixed inset-0 z-[35]">
      <PopLayer />
      {view.phase !== 'over' && <Moments />}
      {/* score and clock */}
      <div className="league-score-pos">
        <div className="league-score">
          <span className="league-score-team" style={{ background: TEAM_COLOURS.blue.jersey }}>{view.score.blue}</span>
          <span className="league-score-mid">
            <span className="font-display text-[17px] font-extrabold tabular-nums">{clockText(view.clock)}</span>
            <span className="text-[10px] tracking-wide text-steel-dim uppercase">{t.firstTo(view.target)}</span>
          </span>
          <span className="league-score-team" style={{ background: TEAM_COLOURS.orange.jersey }}>{view.score.orange}</span>
        </div>
      </div>

      {/* Cleanliness, under the team chip (under the score on a phone held upright) */}
      <div className="league-meter">
        <div className="flex items-center justify-between gap-3 text-[12px] font-semibold">
          <span>{t.clean}</span>
          <span className="tabular-nums">{you.clean}</span>
        </div>
        <div className="league-meter-track">
          <div className="league-meter-fill" style={{ width: `${you.clean}%`, background: meterColour }} />
        </div>
        {you.boost > 0 && <div className="mt-1 text-[11px] font-bold text-[#ffd75a]">⚡ {t.boost} {you.boost}</div>}
      </div>

      {/* the micro kill-feed, top right under the map: three lines at most, each gone in 2.2 s; the crate as a chip under it */}
      <div className="league-feed" aria-live="polite">
        {view.feed.map((f) => (
          <div
            key={f.id}
            className={`league-feed-line ${f.kind === 'crateReady' ? 'league-feed-crate' : ''}`}
            style={{ borderRightColor: f.kind === 'crateReady' ? '#ffd75a' : teamText(f.byTeam), ...(f.hold ? { animation: 'none' } : f.seconds ? { animationDuration: `${f.seconds}s` } : {}) }}
          >
            {feedText(f)}
          </div>
        ))}
      </div>

      {/* the crosshair: the middle of the picture, where the lens's ray goes; a hit mark when your splash lands */}
      {aiming && (
        <div ref={holdReticle} className={`league-reticle ${you.zoom ? 'league-reticle-zoom' : ''} ${you.locked ? 'league-reticle-lock' : ''}`} aria-hidden="true">
          <span className="league-tick league-tick-t" />
          <span className="league-tick league-tick-b" />
          <span className="league-tick league-tick-l" />
          <span className="league-tick league-tick-r" />
          <span className="league-reticle-dot" />
          {hit > 0 && (
            <span key={hit} className="league-hit">
              <span /><span /><span /><span />
            </span>
          )}
        </div>
      )}
      {/* a splash on you: an arc on the side it came from */}
      {view.incoming.length > 0 && view.phase !== 'over' && (
        <div className="league-incoming" role="img" aria-label={t.incoming}>
          {view.incoming.map((i) => (
            <span key={i.id} className="league-incoming-arc" style={{ transform: `rotate(${i.angle}rad)` }} />
          ))}
        </div>
      )}
      {prompt && <div className="league-aim-prompt">{prompt}</div>}

      {/* countdown, the crate */}
      {view.phase === 'countdown' && (
        <div className="league-count" aria-live="assertive">
          <span key={view.countdown} className="league-count-n">{view.countdown}</span>
        </div>
      )}
      {playing && go && <div className="league-count"><span className="league-count-n league-count-go">{t.go}</span></div>}

      {/* kneeling: a slim pill above the gear bar (the High-Five filling it, or the seconds to the tent) */}
      {you.state !== 'play' && view.phase !== 'over' && (
        <div className={`league-down ${touch ? '' : 'league-down-desk'}`} role="status" aria-label={t.soaked} title={you.helper ? t.beingLifted(you.helper) : t.waitLift}>
          <span className="text-[#ff9db3]">💦 {t.soakedShort}</span>
          {you.state === 'down' ? (
            <span className="league-lift-track"><span className="league-lift-fill block" style={{ width: `${Math.round((you.helper ? you.lifted : 1 - you.timer / MATCH.downed) * 100)}%` }} /></span>
          ) : (
            <span className="flex-1 truncate text-right text-[11px] font-semibold opacity-85">{t.back(you.timer)}</span>
          )}
        </div>
      )}
      {you.canLift && playing && (
        touch ? (
          <button type="button" {...holdProps(setLift)} className={`league-lift-button pointer-events-auto ${lifting ? 'scale-95' : ''}`}>
            <span>{t.liftButton}</span>
            <span className="text-[12px] font-semibold opacity-90">{you.canLift}</span>
            <span className="league-lift-ring" style={{ ['--fill' as string]: `${Math.round(you.lifting * 100)}%` }} />
          </button>
        ) : (
          <div className="league-lift-hint">
            {t.lift(you.canLift, false)}
            <div className="league-lift-track"><div className="league-lift-fill" style={{ width: `${Math.round(you.lifting * 100)}%` }} /></div>
          </div>
        )
      )}

      {/* the kit */}
      {touch ? (
        !editing && <>
          <div className="league-gearbar pointer-events-auto" data-hud="gear-bar" data-ui-control="true" onPointerDown={(e) => e.stopPropagation()} style={{ touchAction: 'none', ...hudStyle(layout.gear) }}>{GEAR_ORDER.map(gearSlot)}</div>
          <div className="league-arc">
            {/* Splash: hold to splash, and drag the thumb on it to aim while splashing */}
            <button
              type="button"
              {...holdProps(setFire)}
              onPointerDown={(e) => {
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                fireDrag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
                setFire(true);
              }}
              onPointerMove={(e) => {
                const d = fireDrag.current;
                if (!d || d.id !== e.pointerId) return;
                lookBy(e.clientX - d.x, e.clientY - d.y, 'touch');
                d.x = e.clientX;
                d.y = e.clientY;
              }}
              aria-label={t.splash}
              style={hudStyle(layout.splash)}
              className={`league-fire pointer-events-auto ${firing ? 'league-fire-on' : ''}`}
            >
              {t.splash}
            </button>
            <button
              type="button"
              {...pressProps(() => {
                leagueAim.zoom = !zoomOn;
                setZoomOn(!zoomOn);
              })}
              aria-pressed={zoomOn}
              style={hudStyle(layout.zoom)}
              className={`league-round league-arc-zoom pointer-events-auto ${zoomOn ? 'league-round-on' : ''}`}
            >
              <span className="text-[12px] font-bold">{t.zoom}</span>
            </button>
            <button
              type="button"
              {...pressProps(openDesk)}
              aria-label={t.desk}
              disabled={you.desks < 1}
              style={{ ...hudStyle(layout.desk), ['--fill' as string]: `${Math.round(you.deskReady * 100)}%` }}
              className={`league-round league-arc-desk pointer-events-auto ${you.desks < 1 ? 'league-round-wait' : ''}`}
            >
              <span className="text-[12px] font-bold">{t.deskShort}</span>
              <span className="text-[10px] opacity-80">×{you.desks}</span>
            </button>
            <button
              type="button"
              {...pressProps(toggleDuck)}
              aria-pressed={you.crouch}
              style={hudStyle(layout.duck)}
              className={`league-round league-arc-duck pointer-events-auto ${you.crouch ? 'league-round-on' : ''}`}
            >
              <span className="text-[12px] font-bold">{you.crouch ? t.stand : t.crouch}</span>
            </button>
            <button type="button" {...holdProps(setJump)} style={hudStyle(layout.jump)} className={`league-round league-arc-jump pointer-events-auto ${jumping ? 'league-round-on' : ''}`}>
              <span className="text-[12px] font-bold">{t.jump}</span>
            </button>
            <button
              type="button"
              {...pressProps(askDash)}
              aria-disabled={you.dashReady < 1}
              style={{ ...hudStyle(layout.dash), ['--fill' as string]: `${Math.round(you.dashReady * 100)}%` }}
              className={`league-round league-arc-dash pointer-events-auto ${you.dashReady < 1 ? 'league-round-wait' : ''}`}
            >
              <span className="text-[12px] font-bold">{t.dash}</span>
            </button>
          </div>
          {portrait && !rotateHidden && !view.over && (
            <div className="league-rotate pointer-events-auto" data-ui-control="true" role="status">
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => {
                  askFullscreen(false);
                  setRotateHidden(true);
                }}
                className="flex items-center gap-2 font-bold"
              >
                <span aria-hidden="true">⟳ ⛶</span>
                <span>{t.rotate}</span>
              </button>
              <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={() => setRotateHidden(true)} className="league-rotate-hide">
                {t.rotateHide}
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="league-desk-kit">
          <div className="flex items-stretch gap-1.5">
            {GEAR_ORDER.map(gearSlot)}
            <button type="button" {...pressProps(openDesk)} title={t.desk} aria-label={t.desk} className="league-slot pointer-events-auto" disabled={you.desks < 1}>
              <kbd className="key">E</kbd>
              <span className="text-[13px] font-semibold">{t.deskShort}</span>
              <span className="text-[11px] font-bold">×{you.desks}</span>
            </button>
            <button type="button" {...pressProps(toggleDuck)} aria-pressed={you.crouch} className={`league-slot pointer-events-auto ${you.crouch ? 'league-slot-on' : ''}`}>
              <kbd className="key">C</kbd>
              <span className="text-[13px] font-semibold">{you.crouch ? t.stand : t.crouch}</span>
            </button>
            <button type="button" {...pressProps(askDash)} aria-disabled={you.dashReady < 1} className={`league-slot pointer-events-auto relative ${you.dashReady < 1 ? 'league-gear-wait' : ''}`}>
              <kbd className="key">X</kbd>
              <span className="text-[13px] font-semibold">{t.dash}</span>
              {you.dashReady < 1 && <span className="league-ready" aria-hidden="true"><span style={{ width: `${Math.round(you.dashReady * 100)}%` }} /></span>}
            </button>
          </div>
          <div className="league-keys">{t.keys}</div>
        </div>
      )}

      {/* a duel's other player left: no bot takes their place, the match ends here */}
      {left && (
        <div className="league-end-wrap pointer-events-auto" data-ui-control="true">
          <div className="league-end panel" role="dialog" aria-label={copy.duel.left(left.name)}>
            <div className="px-5 pt-5 pb-5 text-center">
              <div className="font-display text-[22px] leading-tight font-extrabold">{copy.duel.left(left.name)}</div>
              <button type="button" onClick={onLeave} className="action-button mt-4 w-full px-4 text-[15px]">
                {copy.duel.backIn(duelLeftIn(left, Date.now()))}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* the end */}
      {view.over && !left && (
        <div className="league-end-wrap pointer-events-auto" data-ui-control="true">
          <div className="league-end panel" role="dialog" aria-label={view.over.winner === 'draw' ? t.end.draw : t.end[view.over.winner]}>
            <div className="flex">
              <span className="h-1.5 flex-1" style={{ background: TEAM_COLOURS.blue.jersey }} />
              <span className="h-1.5 flex-1" style={{ background: TEAM_COLOURS.orange.jersey }} />
            </div>
            <div className="px-5 pt-4 pb-5 text-center">
              <div className="font-display text-[22px] leading-tight font-extrabold" style={{ color: view.over.winner === 'draw' ? undefined : teamText(view.over.winner) }}>
                {view.over.winner === 'draw' ? t.end.draw : t.end[view.over.winner]}
              </div>
              <div className="font-display mt-1 text-[34px] font-extrabold tabular-nums">
                <span style={{ color: teamText('blue') }}>{view.score.blue}</span>
                <span className="text-steel-dim px-2 text-[24px]">–</span>
                <span style={{ color: teamText('orange') }}>{view.score.orange}</span>
              </div>
              <div className="league-mvp mt-3">
                <div className="text-[11px] tracking-wider text-[#ffd75a] uppercase">★ {t.end.mvp}</div>
                <div className="text-[18px] font-bold" style={{ color: teamText(view.over.mvp.team) }}>{view.over.mvp.you ? t.you : view.over.mvp.name}</div>
                <div className="text-[12px] text-steel-dim">{t.end.line(view.over.mvp.tags, view.over.mvp.hits, view.over.mvp.highFives)}</div>
              </div>
              <div className="mt-3 text-[12px] text-steel-dim">
                {t.end.yours}: {t.end.line(view.over.you.tags, view.over.you.hits, view.over.you.highFives)}
              </div>
              <div className="mt-4 flex gap-2">
                <button type="button" onClick={onLeave} className="panel panel-button flex-1 justify-center">
                  {duel ? copy.duel.backIn(Math.max(0, backIn)) : t.end.back}
                </button>
                {!guest && !duel && (
                  <button type="button" onClick={squadToLobby} className="panel panel-button justify-center px-3">
                    {t.end.lobby}
                  </button>
                )}
                {!duel && (
                  <button type="button" disabled={guest} onClick={() => leagueInput.again++} className="action-button flex-1 px-4 text-[15px]">
                    {guest ? t.end.waitHost : t.end.again}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

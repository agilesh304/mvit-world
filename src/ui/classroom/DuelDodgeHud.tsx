import React, { useEffect, useRef, useState } from 'react';
import { useStore } from '../../core/activities/store';
import { useCopy } from '../../core/copy/VibeContext';
import { sfx } from '../../core/audio/sfx';
import { classActs } from '../../core/classroom/classroomState';
import { DUEL_DODGE, DUEL_KINDS, SCREEN_SIDES, THROWER_SCREEN, dodgerOf, duelTotal, throwerOf } from '../../core/classroom/duelDodge';
import { DUEL_LEFT_MS, RESULT_BACK_MS, backIn, type DodgeDuel } from '../../core/classroom/dodgeDuelNet';
import type { ScreenKind } from '../../core/classroom/framing';
import type { Lane, ThrowKind } from '../../core/classroom/rules';
import { DodgeTouch } from './DodgeHud';

/** The power meter sweeps 0..1..0 in this many ms (linear, so the press reads the same value the bar shows) */
export const SWEEP_MS = 1250;
/** Where the sweep is `ms` after it began: 0..1 */
export const sweepAt = (ms: number): number => {
  const k = (((ms % (2 * SWEEP_MS)) + 2 * SWEEP_MS) % (2 * SWEEP_MS)) / SWEEP_MS;
  return k <= 1 ? k : 2 - k;
};
/** The no-show card waits this long before going back */
const NO_SHOW_MS = 4000;

/** A countdown that re-renders once a second while it runs */
function useSecondsTo(from: number | null, ms: number): number {
  const [, setBeat] = useState(0);
  const left = from === null ? 0 : backIn(from, ms, Date.now());
  useEffect(() => {
    if (from === null || left <= 0) return;
    const id = window.setTimeout(() => setBeat((n) => n + 1), 250);
    return () => window.clearTimeout(id);
  });
  return left;
}

/**
 * The 1v1 Last Bench Dodge HUD (core/classroom/dodgeDuelNet.ts): one block under the strip, stacked so nothing in it can overlap (the bar:
 * both names and totals, the half and its clock; the one role line with the lives; a callout for a hit, the knockout or the swap), the
 * thrower's kit (kind, lane as the thrower sees it from the lecturer's side, the power meter; keys 1 2 3 and A W D) or the dodger's pads, and the result
 * card with only "Back to campus", which goes by itself after 12 s. The other player leaving: "<Name> left the duel", back after 6 s.
 * Never a bot, never coins
 */
export const DuelDodgeHud: React.FC<{ duel: DodgeDuel; touch: boolean; kind: ScreenKind }> = ({ duel, touch, kind }) => {
  const all = useCopy();
  const t = all.classroom.duel;
  const hud = useStore(duel.hud);
  const [pick, setPick] = useState<ThrowKind>('straight');
  const born = useRef(typeof performance !== 'undefined' ? performance.now() : 0);
  const [note, setNote] = useState<{ text: string; key: number; tone: 'info' | 'hit' | 'out' } | null>(null);
  const me = hud.me;
  const rival = hud.names[me === 0 ? 1 : 0];
  // (the kit steps aside while a knockout plays: nothing can be thrown then)
  const throwing = hud.phase === 'play' && throwerOf(hud.half) === me && !hud.out;
  const dodging = hud.phase === 'play' && dodgerOf(hud.half) === me;

  // the meter's sweep starts when the kit appears (its CSS animation with it): the press reads the same moment of the sweep the needle shows
  useEffect(() => {
    if (throwing) born.current = typeof performance !== 'undefined' ? performance.now() : 0;
  }, [throwing]);

  const fire = (lane: Lane) => {
    sfx.unlock();
    const power = sweepAt((typeof performance !== 'undefined' ? performance.now() : 0) - born.current);
    const why = duel.throwNow(pick, lane, power);
    if (why) setNote({ text: t.refused[why], key: Date.now(), tone: 'info' });
  };
  const fireRef = useRef(fire);
  fireRef.current = fire;

  // keys: 1 2 3 the kind, A W D (or the arrows) throw at a lane; Esc leaves the duel (the overlay's own key)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement | null)?.closest?.('input, textarea, select')) return;
      const k = e.code;
      const n = k === 'Digit1' || k === 'Numpad1' ? 0 : k === 'Digit2' || k === 'Numpad2' ? 1 : k === 'Digit3' || k === 'Numpad3' ? 2 : -1;
      if (n >= 0) return setPick(DUEL_KINDS[n]);
      // the keys as the thrower sees the room: A the left of the screen (the rival's right), D its right
      const side = k === 'KeyA' || k === 'ArrowLeft' ? 'left' : k === 'KeyW' || k === 'ArrowUp' ? 'centre' : k === 'KeyD' || k === 'ArrowRight' ? 'right' : null;
      const lane: Lane | null = side ? THROWER_SCREEN[side] : null;
      const h = duel.hud.get();
      if (lane && h.phase === 'play' && throwerOf(h.half) === h.me) fireRef.current(lane);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [duel]);

  // the swap as a callout for a moment (each half's start needs none: the role line under the bar says who throws)
  const lastPhase = useRef(hud.phase);
  useEffect(() => {
    const was = lastPhase.current;
    lastPhase.current = hud.phase;
    if (hud.phase === 'swap' && was !== 'swap') setNote({ text: t.swap, key: Date.now(), tone: 'info' });
  }, [hud.phase, t]);
  // a hit, on both screens: the dodger's "Hit!" (and a red flash round the edge), the thrower's points; the third the knockout's "Out!"
  const lastHits = useRef(hud.hits);
  const [flash, setFlash] = useState(0);
  useEffect(() => {
    if (hud.hits <= lastHits.current) return void (lastHits.current = hud.hits);
    lastHits.current = hud.hits;
    const mine = dodgerOf(hud.half) === me;
    const out = hud.hitLives <= 0;
    setNote({ text: out ? (mine ? t.out : t.outRival(rival)) : mine ? t.hit : t.hitRival(DUEL_DODGE.hitPoints), key: Date.now(), tone: out ? 'out' : 'hit' });
    if (mine) setFlash(Date.now());
  }, [hud.hits, hud.hitLives, hud.half, me, rival, t]);
  useEffect(() => {
    if (!note) return;
    const id = window.setTimeout(() => setNote(null), note.tone === 'out' ? DUEL_DODGE.outHold * 1000 + 300 : 1300);
    return () => window.clearTimeout(id);
  }, [note]);

  // the ways back: the result after 12 s, the other player gone after 6 s, a link that never opened after 4 s
  const [overAt, setOverAt] = useState<number | null>(null);
  useEffect(() => {
    if (hud.result && overAt === null) setOverAt(Date.now());
  }, [hud.result, overAt]);
  const backResult = useSecondsTo(overAt, RESULT_BACK_MS);
  const backLeft = useSecondsTo(hud.left?.at ?? null, DUEL_LEFT_MS);
  const [noShowAt] = useState<{ at: number | null }>({ at: null });
  if (hud.noShow && noShowAt.at === null) noShowAt.at = Date.now();
  const backNoShow = useSecondsTo(noShowAt.at, NO_SHOW_MS);
  useEffect(() => {
    const due = [overAt !== null && !hud.left ? overAt + RESULT_BACK_MS : Infinity, hud.left ? hud.left.at + DUEL_LEFT_MS : Infinity, noShowAt.at !== null ? noShowAt.at + NO_SHOW_MS : Infinity];
    const at = Math.min(...due);
    if (at === Infinity) return;
    const id = window.setTimeout(() => classActs.leave(), Math.max(0, at - Date.now()));
    return () => window.clearTimeout(id);
  }, [overAt, hud.left, hud.noShow, noShowAt]);

  const leave = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    sfx.unlock();
    classActs.leave();
  };
  const totals: [number, number] = [duelTotal(hud.sides[0]), duelTotal(hud.sides[1])];
  const lives = Array.from({ length: DUEL_DODGE.lives }, (_, i) => i < hud.lives);

  // the other player left, or never came
  if (hud.left || hud.noShow)
    return (
      <section className={`class-card class-card-in dodge-card dduel-card dodge-card-${kind} pointer-events-auto`} aria-live="assertive">
        <p className="class-card-title">{hud.left ? all.duel.left(hud.left.name) : all.duel.noShow(rival)}</p>
        <div className="dodge-card-actions">
          <button type="button" data-ui-control="true" className="class-choice class-choice-main" onClick={leave}>
            <span className="class-choice-label">{all.duel.backIn(hud.left ? backLeft : backNoShow)}</span>
          </button>
        </div>
      </section>
    );

  if (hud.result) {
    const r = hud.result;
    const head = r.winner === null ? t.result.draw : r.winner === me ? t.result.won : t.result.lost(rival);
    const col = (side: 0 | 1) => (
      <div className={`dduel-col ${r.winner === side ? 'dduel-col-win' : ''}`}>
        <p className="dduel-col-name">{hud.names[side]}</p>
        <dl>
          <div>
            <dt>{t.result.dodges}</dt>
            <dd>{hud.sides[side].dodges}</dd>
          </div>
          <div>
            <dt>{t.result.hits}</dt>
            <dd>{hud.sides[side].hits}</dd>
          </div>
          <div>
            <dt>{t.result.survived}</dt>
            <dd>{hud.sides[side].survived ? '✓' : '–'}</dd>
          </div>
          <div className="dduel-total">
            <dt>{t.result.total}</dt>
            <dd>{r.totals[side]}</dd>
          </div>
        </dl>
      </div>
    );
    return (
      <section className={`class-card class-card-in dodge-card dduel-card dodge-card-${kind} pointer-events-auto`} aria-live="assertive">
        <p className="class-card-tag">{t.result.title}</p>
        <p className="class-card-title">{head}</p>
        <p className="dduel-by">{t.result.by[r.by]}</p>
        <div className="dduel-cols">
          {col(0)}
          {col(1)}
        </div>
        <p className="dduel-coins">{t.result.coins}</p>
        <div className="dodge-card-actions">
          <button type="button" data-ui-control="true" className="class-choice class-choice-main" onClick={leave}>
            <span className="class-choice-label">{all.duel.backIn(backResult)}</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <>
      <div className={`dduel-top dduel-${kind}`}>
        <div className="dduel-bar" aria-live="polite">
          <span className={`dduel-side ${me === 0 ? 'dduel-me' : ''}`}>
            <b>{hud.names[0]}</b> {totals[0]}
          </span>
          <span className="dduel-mid">
            {hud.phase === 'wait' ? all.duel.connecting(rival) : hud.phase === 'swap' ? t.swap : `${t.half(hud.half + 1)} · ${hud.clock}s`}
          </span>
          <span className={`dduel-side ${me === 1 ? 'dduel-me' : ''}`}>
            {totals[1]} <b>{hud.names[1]}</b>
          </span>
        </div>
        {hud.phase !== 'wait' && hud.phase !== 'over' && (
          <div key={`role-${hud.half}`} className={`dduel-role ${throwerOf(hud.half) === me ? 'dduel-role-throw' : 'dduel-role-dodge'}`}>
            <span>{throwerOf(hud.half) === me ? t.youThrow : t.youDodge}</span>
            <span className="dduel-lives" aria-label={`${t.lives} ${hud.lives}`}>
              {lives.map((on, i) => (
                <i key={i} className={on ? 'on' : ''} />
              ))}
            </span>
          </div>
        )}
        {note && (
          <p key={note.key} className={`dduel-call dduel-call-${note.tone}`} role="status">
            {note.text}
          </p>
        )}
      </div>
      {flash > 0 && <div key={flash} className="dduel-flash" aria-hidden="true" />}
      {throwing && (
        <div className={`dduel-kit dduel-kit-${kind} pointer-events-auto`}>
          <div className="dduel-kinds" role="radiogroup" aria-label={t.power}>
            {DUEL_KINDS.map((k, i) => (
              <button key={k} type="button" role="radio" aria-checked={pick === k} data-ui-control="true" className={`dduel-kind ${pick === k ? 'dduel-kind-on' : ''}`} onClick={() => setPick(k)}>
                {t.kinds[k]}
                {!touch && <span className="hud-keytag">[{i + 1}]</span>}
              </button>
            ))}
            <span className="dduel-power" aria-label={t.power}>
              <i />
            </span>
          </div>
          <div className="dduel-lanes">
            {/* laid out as the thrower sees the room: the left button throws at the left of the screen (THROWER_SCREEN) */}
            {SCREEN_SIDES.map((side) => (
              <button
                key={side}
                type="button"
                data-ui-control="true"
                data-lane={THROWER_SCREEN[side]}
                disabled={!hud.ready}
                className={`dduel-lane ${hud.ready ? '' : 'dduel-lane-off'}`}
                onPointerDown={(e) => {
                  e.preventDefault();
                  fire(THROWER_SCREEN[side]);
                }}
                onContextMenu={(e) => e.preventDefault()}
              >
                {t.lanes[side]}
                {!touch && <span className="hud-keytag">[{side === 'left' ? 'A' : side === 'centre' ? 'W' : 'D'}]</span>}
              </button>
            ))}
          </div>
          {!touch && <p className="dduel-keys">{t.throwKeys}</p>}
        </div>
      )}
      {dodging && touch && <DodgeTouch kind={kind} cover={false} />}
      {dodging && !touch && <p className="dodge-keys">{t.dodgeKeys}</p>}
      <button type="button" data-ui-control="true" className="class-back hud-chip pointer-events-auto" onClick={leave}>
        <span className="font-display font-extrabold uppercase">{t.leave}</span>
        {!touch && <span className="hud-keytag">[Esc]</span>}
      </button>
    </>
  );
};

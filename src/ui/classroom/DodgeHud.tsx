import React, { useEffect, useRef, useState } from 'react';
import { useStore } from '../../core/activities/store';
import { useCopy } from '../../core/copy/VibeContext';
import { sfx } from '../../core/audio/sfx';
import { DODGE_IDLE, classView, dodgeActs, dodgeHud, dodgeInput, type DodgeHud as Hud } from '../../core/classroom/classroomState';
import { COVER } from '../../core/classroom/rules';
import type { ScreenKind } from '../../core/classroom/framing';
import { dodgeBoard, loadBoard, sendDodgeRun, type BoardScope } from '../../core/data/board';

/** How long a toast stays, ms, and how long the touch hint shows at the start of a run */
const TOAST_MS = 1300;
const HINT_MS = 3600;

/** The touch kit's glyphs (the HUD's stroke style): lean left and right, duck, the notebook */
const GLYPH = {
  left: 'M13.5 5l-6 6 6 6',
  right: 'M8.5 5l6 6-6 6',
  duck: 'M5 8.5l6 6 6-6M5 4.5h12',
  cover: 'M5 4h10a2 2 0 0 1 2 2v12H7a2 2 0 0 1-2-2zM5 16a2 2 0 0 1 2-2h10M9 8h5',
} as const;
const Glyph: React.FC<{ d: string }> = ({ d }) => (
  <svg width="24" height="24" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

type Hold = 'left' | 'right' | 'duck';

/**
 * A button held with a finger: down sets the input, up, cancel or a lost capture lets it go (a finger sliding off still lets go). The
 * keyboard's own keys are untouched: both write the same `dodgeInput`
 */
function useHold(key: Hold, onChange: (key: Hold, on: boolean) => void) {
  const end = () => {
    dodgeInput[key] = false;
    onChange(key, false);
  };
  return {
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      sfx.unlock();
      dodgeInput[key] = true;
      if (key !== 'duck') dodgeInput.side = key;
      onChange(key, true);
    },
    onPointerUp: end,
    onPointerCancel: end,
    onLostPointerCapture: end,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  };
}

/**
 * The touch kit, laid for the thumbs: upright, a bar along the bottom (lean, duck, lean) with the notebook above its middle; on its side,
 * the leans under the left thumb and duck and the notebook under the right
 */
export const DodgeTouch: React.FC<{ kind: ScreenKind; hud?: Hud; cover?: boolean }> = ({ kind, hud = DODGE_IDLE, cover = true }) => {
  const copy = useCopy().classroom.dodge;
  const [held, setHeld] = useState<Record<Hold, boolean>>({ left: false, right: false, duck: false });
  const change = (key: Hold, on: boolean) => setHeld((h) => (h[key] === on ? h : { ...h, [key]: on }));
  const left = useHold('left', change);
  const right = useHold('right', change);
  const duck = useHold('duck', change);
  // a finger still down when the kit goes (the knockout): nothing stays held
  useEffect(
    () => () => {
      dodgeInput.left = dodgeInput.right = dodgeInput.duck = false;
    },
    []
  );
  const ready = hud.unlocked && hud.charges > 0;
  const pad = (key: Hold, label: string, handlers: ReturnType<typeof useHold>) => (
    <button type="button" data-ui-control="true" aria-label={`${label} ${key === 'duck' ? '' : key}`.trim()} className={`dodge-pad dodge-pad-${key} ${held[key] ? 'dodge-pad-held' : ''}`} {...handlers}>
      <Glyph d={GLYPH[key]} />
      <span>{label}</span>
    </button>
  );
  const notebook = (
    <button
      type="button"
      data-ui-control="true"
      aria-label={copy.cover}
      disabled={!ready}
      className={`dodge-pad dodge-pad-cover ${hud.cover ? 'dodge-pad-held' : ''} ${ready ? '' : 'dodge-pad-off'}`}
      onPointerDown={(e) => {
        e.preventDefault();
        sfx.unlock();
        dodgeInput.cover++;
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Glyph d={GLYPH.cover} />
      <span>{hud.unlocked ? copy.cover : copy.locked(COVER.unlockAt)}</span>
      {hud.unlocked && (
        <span className="dodge-charges">
          {Array.from({ length: COVER.charges }, (_, i) => (
            <i key={i} className={i < hud.charges ? 'on' : ''} />
          ))}
        </span>
      )}
    </button>
  );
  if (kind === 'portrait')
    return (
      <div className="dodge-touch dodge-touch-portrait pointer-events-auto">
        {cover && <div className="dodge-touch-cover">{notebook}</div>}
        <div className="dodge-touch-row">
          {pad('left', copy.left, left)}
          {pad('duck', copy.duck, duck)}
          {pad('right', copy.right, right)}
        </div>
      </div>
    );
  return (
    <>
      <div className="dodge-touch dodge-touch-lthumb pointer-events-auto">
        {pad('left', copy.left, left)}
        {pad('right', copy.right, right)}
      </div>
      <div className="dodge-touch dodge-touch-rthumb pointer-events-auto">
        {cover && notebook}
        {pad('duck', copy.duck, duck)}
      </div>
    </>
  );
};

/** One line over the room for a moment: a near miss, a notebook save, a new wave, the notebook unlocked, the knockout */
function useToast(hud: Hud): { text: string; key: number; tone: string } | null {
  const copy = useCopy().classroom.dodge;
  const last = useRef(hud);
  const [toast, setToast] = useState<{ text: string; key: number; tone: string } | null>(null);
  useEffect(() => {
    const was = last.current;
    last.current = hud;
    if (hud.run !== was.run) return setToast(null);
    let next: { text: string; tone: string } | null = null;
    if (hud.phase === 'out' && was.phase === 'play') next = { text: copy.out, tone: 'out' };
    else if (hud.wave > was.wave) next = { text: copy.wave(hud.wave), tone: 'wave' };
    else if (hud.unlocked && !was.unlocked) next = { text: copy.unlocked, tone: 'unlock' };
    else if (hud.blocks > was.blocks) next = { text: copy.blocked, tone: 'block' };
    else if (hud.close > was.close) next = { text: copy.close, tone: 'close' };
    if (next) setToast({ ...next, key: Date.now() });
  }, [hud, copy]);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), toast.tone === 'out' ? 2000 : TOAST_MS);
    return () => window.clearTimeout(id);
  }, [toast]);
  return toast;
}

/**
 * Last Bench Dodge's HUD over the bench view, in the outdoor HUD's language (dark glass, crimson and gold, the display face in capitals):
 * the score with the best beside it and the wave, the Notebook Cover's state, the keys on a laptop or the touch kit on a phone, a toast
 * for each moment that matters; after a knockout, the scorecard with Retry and Back. Everything reads `dodgeHud`, which the scene changes
 * only on an event
 */
export const DodgeHud: React.FC<{ touch: boolean; kind: ScreenKind; who?: { name: string; dept: string } }> = ({ touch, kind, who = { name: '', dept: '' } }) => {
  const copy = useCopy().classroom.dodge;
  const hud = useStore(dodgeHud);
  const toast = useToast(hud);
  // the global board: read when the bench opens (so "New Global #1!" knows the score to beat), and each run sent once at its knockout
  useEffect(() => {
    void loadBoard();
  }, []);
  const sent = useRef(0);
  useEffect(() => {
    if (hud.phase !== 'out' || hud.bot || sent.current === hud.run) return;
    sent.current = hud.run;
    void sendDodgeRun({ score: hud.score, secs: hud.secs, close: hud.close, blocks: hud.blocks }, who);
  }, [hud.phase, hud.run, hud.bot, hud.score, hud.secs, hud.close, hud.blocks, who]);
  // the touch hint at the start of each run, gone after a few seconds
  const [hint, setHint] = useState(false);
  useEffect(() => {
    if (!touch || hud.phase !== 'play') return;
    setHint(true);
    const id = window.setTimeout(() => setHint(false), HINT_MS);
    return () => window.clearTimeout(id);
  }, [touch, hud.run]);
  if (hud.phase === 'idle') return null;
  const line = copy.card.lines.find((l) => hud.score <= l.upTo) ?? copy.card.lines[copy.card.lines.length - 1];
  const card = hud.phase === 'card';
  const playing = hud.phase === 'play';
  return (
    <>
      {!card && (
        <div className={`dodge-score dodge-${kind}`} aria-live="polite">
          <div className="dodge-score-main">
            <span className="dodge-score-label">{copy.score}</span>
            <span key={hud.score} className="dodge-score-value">
              {hud.score}
            </span>
          </div>
          <div className="dodge-score-side">
            <span>
              {copy.best} {Math.max(hud.best, hud.score)}
            </span>
            <span className="dodge-wave">{copy.waveTag(hud.wave)}</span>
          </div>
        </div>
      )}
      {!card && !touch && (
        <div className={`dodge-cover-chip hud-chip ${hud.cover ? 'dodge-cover-up' : ''} ${hud.unlocked && hud.charges > 0 ? '' : 'dodge-cover-off'}`}>
          <span className="font-display font-extrabold uppercase">{hud.unlocked ? copy.cover : copy.locked(COVER.unlockAt)}</span>
          {hud.unlocked && (
            <span className="dodge-charges" aria-label={`${hud.charges}`}>
              {Array.from({ length: COVER.charges }, (_, i) => (
                <i key={i} className={i < hud.charges ? 'on' : ''} />
              ))}
            </span>
          )}
          {hud.unlocked && <span className="hud-keytag">[Space]</span>}
        </div>
      )}
      {toast && (
        <p key={toast.key} className={`dodge-toast dodge-toast-${toast.tone} dodge-toast-${kind}`} role="status">
          {toast.text}
        </p>
      )}
      {!touch && playing && <p className="dodge-keys">{copy.keys}</p>}
      {touch && playing && hint && <p className={`dodge-hint dodge-hint-${kind}`}>{copy.touchHint}</p>}
      {touch && playing && <DodgeTouch kind={kind} hud={hud} />}
      {card && (
        <section className={`class-card class-card-in dodge-card dodge-card-${kind} pointer-events-auto`} aria-live="assertive">
          <p className="class-card-tag">{copy.card.title}</p>
          <div className="dodge-card-score">
            <span className="dodge-card-value">{hud.score}</span>
            <span className="dodge-card-label">{copy.card.score}</span>
          </div>
          {hud.newBest ? <p className="dodge-card-best dodge-card-new">{copy.card.newBest}</p> : <p className="dodge-card-best">{`${copy.card.best} ${hud.best}`}</p>}
          <dl className="dodge-card-stats">
            <div>
              <dt>{copy.card.close}</dt>
              <dd>{hud.close}</dd>
            </div>
            <div>
              <dt>{copy.card.blocks}</dt>
              <dd>{hud.blocks}</dd>
            </div>
            <div>
              <dt>{copy.card.wave}</dt>
              <dd>{hud.wave + 1}</dd>
            </div>
          </dl>
          <GlobalBoard score={hud.score} />
          <p className="class-card-body">{line.text}</p>
          <div className="dodge-card-actions">
            <button
              type="button"
              data-ui-control="true"
              className="class-choice class-choice-main"
              onClick={(e) => {
                e.currentTarget.blur();
                sfx.unlock();
                dodgeActs.retry();
              }}
            >
              <span className="class-choice-label">{copy.card.retry}</span>
              {!touch && <span className="hud-keytag">[R]</span>}
            </button>
            <button type="button" data-ui-control="true" className="class-choice" onClick={() => classView.set('door')}>
              <span className="class-choice-label">{copy.card.back}</span>
              {!touch && <span className="hud-keytag">[Esc]</span>}
            </button>
          </div>
        </section>
      )}
    </>
  );
};

/**
 * The global scorecard on the card (core/data/board.ts): "New Global #1!" when this run beat it, the #1 itself, and the Top 10 with a Today |
 * All-Time toggle. Nothing at all where there is no board (no server, 002_nextgen.sql not run): the Personal Best above still shows
 */
export const GlobalBoard: React.FC<{ score: number }> = ({ score }) => {
  const copy = useCopy().classroom.dodge.board;
  const board = useStore(dodgeBoard);
  const [scope, setScope] = useState<BoardScope>('today');
  const rows = board[scope];
  if (!board.today && !board.all) return null;
  const top = board.all && board.all.length ? board.all[0] : null;
  return (
    <div className="dodge-board">
      <div className="dodge-board-head" role="tablist" aria-label={copy.title}>
        <span className="dodge-board-title">{copy.title}</span>
        {(['today', 'all'] as const).map((s) => (
          <button key={s} type="button" role="tab" aria-selected={scope === s} data-ui-control="true" className="dodge-board-tab" onClick={() => setScope(s)}>
            {s === 'today' ? copy.today : copy.all}
          </button>
        ))}
      </div>
      {board.newTop && score > 0 && <p className="dodge-board-new">{copy.newTop}</p>}
      {top && (
        <p className="dodge-board-top">
          {`${copy.top}: ${top.name || copy.explorer}${top.dept ? ` · ${top.dept}` : ''} · ${top.score}`}
        </p>
      )}
      {rows && rows.length > 0 ? (
        <ol className="dodge-board-list">
          {rows.map((r) => (
            <li key={r.rank}>
              <b>{r.rank}</b>
              <span>{`${r.name || copy.explorer}${r.dept ? ` · ${r.dept}` : ''}`}</span>
              <em>{r.score}</em>
            </li>
          ))}
        </ol>
      ) : (
        <p className="dodge-board-note">{copy.empty}</p>
      )}
      {board.preview && <p className="dodge-board-note">{copy.preview}</p>}
    </div>
  );
};

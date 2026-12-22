import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ActivityOverlayProps } from '../../core/activities/types';
import { useStore } from '../../core/activities/store';
import { useCopy, useVibe } from '../../core/copy/VibeContext';
import { conceptBoard } from '../../core/data';
import { CONCEPT_DEPTS, type ConceptBoard, type ConceptDept } from '../../core/data/concepts';
import { conceptIsNew, daily, markConceptSeen, seenConcept } from '../../core/data/dailyLive';
import { ConceptBody } from '../daily/TodayCards';
import { setClassScreen } from '../../core/world/textures';
import { sfx } from '../../core/audio/sfx';
import { classActs, classDuel, classSettled, classView, type ClassOptions } from '../../core/classroom/classroomState';
import { boardOnScreen, classShot, screenKind, type ClassView } from '../../core/classroom/framing';
import { DodgeHud } from './DodgeHud';
import { DuelDodgeHud } from './DuelDodgeHud';
import { DodgeChallenge } from './DodgeChallenge';

/** The window's size, live (a phone turning round re-lays the buttons and the board's card) */
function useViewport(): { w: number; h: number } {
  const [size, setSize] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  useEffect(() => {
    const on = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', on);
    window.addEventListener('orientationchange', on);
    return () => {
      window.removeEventListener('resize', on);
      window.removeEventListener('orientationchange', on);
    };
  }, []);
  return size;
}

/** The HUD's line icons (the outdoor HUD's stroke style): the board, the bench, the door, back */
const ICONS = {
  board: 'M3 4.5h16v10.5H3zM8 18.5h6M11 15v3.5',
  bench: 'M4 7.5h14M4 12h14M6 7.5v10.5M16 7.5v10.5M3 15.5h16',
  leave: 'M12 4H5v14h7M9.5 11H19M16 8l3 3-3 3',
  back: 'M13.5 5l-6 6 6 6',
  duel: 'M11 3.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15zM11 7.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM11 10.2v1.6',
} as const;
const ChoiceIcon: React.FC<{ d: string }> = ({ d }) => (
  <svg width="18" height="18" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

/** The board's pills: today's concept for everyone, then each department's own */
type BoardPill = 'TODAY' | ConceptDept;
export const BOARD_PILLS: readonly BoardPill[] = ['TODAY', ...CONCEPT_DEPTS];

/** The sizes tried for the words on the board's card, largest first (`--k`, index.css .class-tv) */
const CARD_SIZES = [1.5, 1.4, 1.3, 1.22, 1.15, 1.08, 1.02, 0.96, 0.9, 0.84, 0.78, 0.7] as const;
/** The card's words as large as the board has room for, whatever the concept's length and the screen's size: down from the largest until all of it fits */
function useFit(what: string): React.RefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    for (const k of CARD_SIZES) {
      el.style.setProperty('--k', String(k));
      // where the last block ends by layout, not by scrollHeight: that counts the 6 px slide the words arrive with, and nothing would ever fit
      const last = el.lastElementChild as HTMLElement | null;
      const end = last === null ? 0 : last.offsetTop + last.offsetHeight - el.offsetTop;
      if (end <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1) break;
    }
  }, [what]);
  return ref;
}

const go = (view: ClassView) => {
  sfx.unlock();
  sfx.tagged();
  classView.set(view);
};

/**
 * The classroom's HUD (core/classroom), in the outdoor HUD's own language (index.css: dark glass, crimson and gold, the display face in
 * capitals). In the hub: the place badge, then the Digital Board, the Back Bench (the crimson action) and Leave as buttons (a tap on the
 * board or the bench in the room does the same), in a row along the bottom on every screen. On the board: its Concept card, over the screen on a wide picture
 * and under the board upright, where `framing.ts` put the board. At the bench: Last Bench Dodge. Keys: 1 the board, 2 the bench, Esc back
 * (and out from the door)
 */
export const ClassroomOverlay: React.FC<ActivityOverlayProps> = ({ isTouchDevice, session, day }) => {
  const all = useCopy();
  const copy = all.classroom;
  const { vibe } = useVibe();
  const view = useStore(classView);
  // the camera has arrived: the board's card waits for this, so it never floats across the room while the lens glides to the board
  const settled = useStore(classSettled);
  const { w, h } = useViewport();
  // a 1v1 duel from the campus (dodgeDuelNet.ts): the bench only, its own HUD, Esc leaves the duel
  const duel = classDuel(session.memory);
  const opts = session.memory.options as Partial<ClassOptions> | undefined;
  const who = { name: opts?.name ?? '', dept: opts?.dept ?? '' };
  const [picking, setPicking] = useState(false);
  const aspect = w / Math.max(1, h);
  const kind = screenKind(aspect, isTouchDevice);

  // the Digital Board: it opens on today's concept (core/data/dailyLive.ts), the same for everyone; every department's own for the press day,
  // loaded once, is a pill away
  const today = useStore(daily)?.concept ?? null;
  const isNew = conceptIsNew(daily.get(), useStore(seenConcept));
  const [concepts, setConcepts] = useState<ConceptBoard | null>(null);
  const [pill, setPill] = useState<BoardPill>('TODAY');
  const dept: ConceptDept | null = pill === 'TODAY' ? null : pill;
  const labels = BOARD_PILLS.map((p) => (p === 'TODAY' ? copy.board.today.toUpperCase() : p));
  const labelsKey = labels.join();
  useEffect(() => {
    let live = true;
    conceptBoard
      .getBoard(day)
      .then((b) => live && setConcepts(b))
      .catch(() => {}); // the screen keeps its pills and grey lines
    return () => {
      live = false;
    };
  }, [day]);
  // the screen in the room shows the same concept as the card, in the same voice
  useEffect(() => {
    const depts = labelsKey.split(',');
    const fresh = isNew ? all.daily.today.fresh : '';
    if (dept === null) {
      if (today) setClassScreen({ depts, dept: depts[0], subject: today.subject, title: today.title, gist: today.summary, code: today.code, tip: { label: all.daily.today.tip, text: today.tip }, fresh });
    } else if (concepts) {
      const c = concepts[dept].concept;
      setClassScreen({ depts, dept, subject: c.subject, title: c.title[vibe], gist: c.gist[vibe], tip: { label: copy.board.example, text: c.example[vibe] }, fresh });
    }
  }, [concepts, today, dept, vibe, isNew, labelsKey, all, copy]);
  // read: the NEW dot goes when the reader steps back from the board, so it is still there while they look
  const reading = view === 'board' && settled && dept === null && today !== null;
  useEffect(() => {
    if (reading) return () => markConceptSeen();
  }, [reading]);
  const pick = (d: BoardPill) => {
    sfx.unlock();
    sfx.tick();
    setPill(d);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement | null)?.closest?.('input, textarea, select');
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing) return;
      const now = classView.get();
      if (duel) {
        if (e.key === 'Escape') classActs.leave();
        return;
      }
      if (e.key === 'Escape' || e.code === 'Backspace') {
        if (now === 'door') classActs.leave();
        else go('door');
      } else if (now === 'door' && (e.code === 'Digit1' || e.code === 'Numpad1')) go('board');
      else if (now === 'door' && (e.code === 'Digit2' || e.code === 'Numpad2')) go('bench');
      else if (now === 'board' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'KeyA' || e.code === 'KeyD')) {
        const step = e.code === 'ArrowLeft' || e.code === 'KeyA' ? -1 : 1;
        sfx.unlock();
        sfx.tick();
        setPill((d) => BOARD_PILLS[(BOARD_PILLS.indexOf(d) + step + BOARD_PILLS.length) % BOARD_PILLS.length]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [duel]);

  // the board's screen on the picture, from the same framing as the camera: the Concept card lies over it (or under it, upright)
  let card: React.CSSProperties | undefined;
  if (view === 'board') {
    const r = boardOnScreen(classShot('board', aspect, isTouchDevice), aspect);
    const px = (x: number) => ((x + 1) / 2) * w;
    const py = (y: number) => ((1 - y) / 2) * h;
    card =
      kind === 'portrait'
        ? { left: 12, right: 12, top: py(r.y0) + 14 }
        : { left: px(r.x0), top: py(r.y1), width: px(r.x1) - px(r.x0), height: py(r.y0) - py(r.y1) };
  }

  const keys = !isTouchDevice;
  const fit = useFit([pill, today?.title, concepts?.CSE.day, vibe, w, h, view, settled].join('|'));
  return (
    <div className={`class-ui class-${kind} pointer-events-none fixed inset-0 z-20`}>
      {duel ? null : view === 'door' ? (
        <>
          {/* the outdoor HUD's place badge: where you are, and what to do */}
          <div className="class-title hud-loc">
            <div className="min-w-0 leading-tight">
              <div className="hud-loc-title">{copy.door.title}</div>
              <div className="hud-loc-sub">{copy.door.hint(isTouchDevice)}</div>
            </div>
          </div>
          {!picking && (
          <nav className="class-choices pointer-events-auto" aria-label={copy.door.title}>
            <button type="button" data-ui-control="true" className="class-choice" onClick={() => go('board')}>
              <span className="class-choice-icon">
                <ChoiceIcon d={ICONS.board} />
                {isNew && <span className="class-choice-dot"><span className="sr-only">{all.daily.today.fresh}</span></span>}
              </span>
              <span className="class-choice-label">{copy.door.board}</span>
              {keys && <span className="hud-keytag">[1]</span>}
            </button>
            <button type="button" data-ui-control="true" className="class-choice class-choice-main" onClick={() => go('bench')}>
              <ChoiceIcon d={ICONS.bench} />
              <span className="class-choice-label">{copy.door.bench}</span>
              {keys && <span className="hud-keytag">[2]</span>}
            </button>
            <button type="button" data-ui-control="true" className="class-choice class-choice-duel" onClick={() => setPicking(true)}>
              <ChoiceIcon d={ICONS.duel} />
              <span className="class-choice-label">{copy.door.challenge}</span>
            </button>
            <button
              type="button"
              data-ui-control="true"
              className="class-choice class-choice-leave"
              onClick={(e) => {
                e.currentTarget.blur();
                classActs.leave();
              }}
            >
              <ChoiceIcon d={ICONS.leave} />
              <span className="class-choice-label">{copy.door.leave}</span>
              {keys && <span className="hud-keytag">[Esc]</span>}
            </button>
          </nav>
          )}
        </>
      ) : (
        <button type="button" data-ui-control="true" className="class-back hud-chip pointer-events-auto" onClick={() => go('door')}>
          <ChoiceIcon d={ICONS.back} />
          <span className="font-display font-extrabold uppercase">{copy.back}</span>
          {keys && <span className="hud-keytag">[Esc]</span>}
        </button>
      )}
      {view === 'board' && settled && card && (
        <section className={`class-card class-card-in class-board-card pointer-events-auto ${kind === 'portrait' ? 'class-card-below' : 'class-board-wide'}`} style={card} aria-live="polite">
          <div ref={fit} className="class-tv">
          <div className="class-pills" role="tablist" aria-label={copy.board.depts}>
            {BOARD_PILLS.map((d, i) => (
              <button key={d} type="button" role="tab" aria-selected={d === pill} data-ui-control="true" className={`class-pill ${d === pill ? 'class-pill-on' : ''}`} onClick={() => pick(d)}>
                {labels[i]}
              </button>
            ))}
          </div>
          {dept === null && today ? (
            <div key="today" className="class-concept">
              <p className="class-card-tag">
                {`${copy.board.title} · ${today.subject}`}
                {isNew && <span className="new-dot">{all.daily.today.fresh}</span>}
              </p>
              <h2 className="class-card-title">{today.title}</h2>
              <ConceptBody concept={today} />
              {keys && <p className="class-concept-keys">{copy.board.keys}</p>}
            </div>
          ) : dept !== null && concepts ? (
            <div key={`${dept}-${vibe}`} className="class-concept">
              <p className="class-card-tag">{`${copy.board.title} · ${concepts[dept].concept.subject}`}</p>
              <h2 className="class-card-title">{concepts[dept].concept.title[vibe]}</h2>
              <p className="class-card-body">{concepts[dept].concept.gist[vibe]}</p>
              <p className="class-concept-example">
                <span>{copy.board.example}</span> {concepts[dept].concept.example[vibe]}
              </p>
              {keys && <p className="class-concept-keys">{copy.board.keys}</p>}
            </div>
          ) : (
            <p className="class-card-body">{copy.board.loading}</p>
          )}
          </div>
        </section>
      )}
      {view === 'door' && picking && !duel && <DodgeChallenge onClose={() => setPicking(false)} />}
      {view === 'bench' && (duel ? <DuelDodgeHud duel={duel} touch={isTouchDevice} kind={kind} /> : <DodgeHud touch={isTouchDevice} kind={kind} who={who} />)}
    </div>
  );
};

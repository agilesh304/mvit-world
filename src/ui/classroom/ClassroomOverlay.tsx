import React, { useEffect, useState } from 'react';
import type { ActivityOverlayProps } from '../../core/activities/types';
import { useStore } from '../../core/activities/store';
import { useCopy, useVibe } from '../../core/copy/VibeContext';
import { conceptBoard } from '../../core/data';
import { CONCEPT_DEPTS, conceptDept, type ConceptBoard, type ConceptDept } from '../../core/data/concepts';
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
  const copy = useCopy().classroom;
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

  // the Digital Board: every department's concept for the press day, loaded once; it opens on the player's department
  const [concepts, setConcepts] = useState<ConceptBoard | null>(null);
  const [dept, setDept] = useState<ConceptDept>(() => conceptDept((session.memory.options as Partial<ClassOptions> | undefined)?.dept));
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
    if (!concepts) return;
    const c = concepts[dept].concept;
    setClassScreen({ depts: CONCEPT_DEPTS, dept, subject: c.subject, title: c.title[vibe], gist: c.gist[vibe] });
  }, [concepts, dept, vibe]);
  const pick = (d: ConceptDept) => {
    sfx.unlock();
    sfx.tick();
    setDept(d);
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
        setDept((d) => CONCEPT_DEPTS[(CONCEPT_DEPTS.indexOf(d) + step + CONCEPT_DEPTS.length) % CONCEPT_DEPTS.length]);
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
              <ChoiceIcon d={ICONS.board} />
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
        <section className={`class-card class-card-in class-board-card pointer-events-auto ${kind === 'portrait' ? 'class-card-below' : ''}`} style={card} aria-live="polite">
          <div className="class-pills" role="tablist" aria-label={copy.board.depts}>
            {CONCEPT_DEPTS.map((d) => (
              <button key={d} type="button" role="tab" aria-selected={d === dept} data-ui-control="true" className={`class-pill ${d === dept ? 'class-pill-on' : ''}`} onClick={() => pick(d)}>
                {d}
              </button>
            ))}
          </div>
          {concepts ? (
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
        </section>
      )}
      {view === 'door' && picking && !duel && <DodgeChallenge onClose={() => setPicking(false)} />}
      {view === 'bench' && (duel ? <DuelDodgeHud duel={duel} touch={isTouchDevice} kind={kind} /> : <DodgeHud touch={isTouchDevice} kind={kind} who={who} />)}
    </div>
  );
};

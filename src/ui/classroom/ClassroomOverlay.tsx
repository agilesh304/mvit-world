import React, { useEffect, useState } from 'react';
import type { ActivityOverlayProps } from '../../core/activities/types';
import { useStore } from '../../core/activities/store';
import { useCopy } from '../../core/copy/VibeContext';
import { sfx } from '../../core/audio/sfx';
import { classActs, classView } from '../../core/classroom/classroomState';
import { boardOnScreen, classShot, screenKind, type ClassView } from '../../core/classroom/framing';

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

const go = (view: ClassView) => {
  sfx.unlock();
  sfx.tagged();
  classView.set(view);
};

/**
 * The classroom's HUD (core/classroom). At the door: the Digital Board, the Back Bench and Leave as buttons (a tap on the board or the bench
 * in the room does the same), in a row along the bottom on every screen. On the board: its Concept card, over the screen on a wide picture
 * and under the board upright, where `framing.ts` put the board. At the bench: Last Bench Dodge. Keys: 1 the board, 2 the bench, Esc back
 * (and out from the door)
 */
export const ClassroomOverlay: React.FC<ActivityOverlayProps> = ({ isTouchDevice }) => {
  const copy = useCopy().classroom;
  const view = useStore(classView);
  const { w, h } = useViewport();
  const aspect = w / Math.max(1, h);
  const kind = screenKind(aspect, isTouchDevice);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement | null)?.closest?.('input, textarea, select');
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing) return;
      const now = classView.get();
      if (e.key === 'Escape' || e.code === 'Backspace') {
        if (now === 'door') classActs.leave();
        else go('door');
      } else if (now === 'door' && (e.code === 'Digit1' || e.code === 'Numpad1')) go('board');
      else if (now === 'door' && (e.code === 'Digit2' || e.code === 'Numpad2')) go('bench');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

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

  return (
    <div className={`class-ui class-${kind} pointer-events-none fixed inset-0 z-20`}>
      {view === 'door' ? (
        <>
          <div className="class-title hud-chip">
            <span className="font-display text-[14px] font-extrabold text-white">{copy.door.title}</span>
            <span className="class-hint">{copy.door.hint(isTouchDevice)}</span>
          </div>
          <nav className="class-choices pointer-events-auto" aria-label={copy.door.title}>
            <button type="button" data-ui-control="true" className="class-choice class-choice-board" onClick={() => go('board')}>
              <span aria-hidden="true">📺</span>
              {copy.door.board}
            </button>
            <button type="button" data-ui-control="true" className="class-choice class-choice-bench" onClick={() => go('bench')}>
              <span aria-hidden="true">🪑</span>
              {copy.door.bench}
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
              <span aria-hidden="true">🚪</span>
              {copy.door.leave}
            </button>
          </nav>
        </>
      ) : (
        <button type="button" data-ui-control="true" className="class-back hud-chip pointer-events-auto px-3" onClick={() => go('door')}>
          ← {copy.back}
        </button>
      )}
      {view === 'board' && card && (
        <section className={`class-card class-board-card ${kind === 'portrait' ? 'class-card-below' : ''}`} style={card} aria-live="polite">
          <h2 className="font-display text-[clamp(15px,2.4vw,22px)] leading-tight font-extrabold">{copy.board.title}</h2>
          <p className="class-card-body">{copy.board.soon}</p>
        </section>
      )}
      {view === 'bench' && (
        <section className="class-card class-bench-card" aria-live="polite">
          <h2 className="font-display text-[16px] leading-tight font-extrabold">{copy.bench.title}</h2>
          <p className="class-card-body">{copy.bench.soon}</p>
        </section>
      )}
    </div>
  );
};

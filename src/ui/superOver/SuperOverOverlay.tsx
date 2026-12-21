import React, { useEffect, useRef } from 'react';
import type { ActivityOverlayProps } from '../../core/activities/types';
import { useStore } from '../../core/activities/store';
import { useCopy } from '../../core/copy/VibeContext';
import { OVER } from '../../core/activities/superOver/rules';
import { ballScreen, overActs, overHud } from '../../core/activities/superOver/state';

/** The ball, drawn where the scene projected it, with a soft shadow on the pitch. Its own small loop, nothing in React state per frame */
const BallLayer: React.FC = () => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      const [w, h] = [Math.round(window.innerWidth * dpr), Math.round(window.innerHeight * dpr)];
      if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
      ctx.clearRect(0, 0, w, h);
      if (!ballScreen.on) return;
      const [x, y, r, sy] = [ballScreen.x * dpr, ballScreen.y * dpr, ballScreen.r * dpr, ballScreen.shadowY * dpr];
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.beginPath();
      ctx.ellipse(x, sy, r * 1.1, r * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
      const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(1, '#d8d2c4');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      // the tennis-ball seam of a gully game
      ctx.strokeStyle = 'rgba(200, 40, 50, 0.75)';
      ctx.lineWidth = Math.max(1, r * 0.18);
      ctx.beginPath();
      ctx.arc(x, y, r * 0.62, -0.9, 0.9);
      ctx.stroke();
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} className="over-ball" aria-hidden="true" />;
};

const pick = (lines: string[], n: number) => lines[n % lines.length];

/**
 * Gully Cricket: Super Over's HUD. The scoreboard at the top (target, runs, wickets, the six balls), the call of the last ball with a line of
 * commentary, and the two shots: a ground shot and a loft, big buttons for two thumbs on a phone, J and K on a keyboard. The card at the end:
 * Bat again or Leave (leaving after a won over pays the reward once)
 */
export const SuperOverOverlay: React.FC<ActivityOverlayProps> = ({ isTouchDevice, onFinish }) => {
  const t = useCopy().superOver;
  const hud = useStore(overHud);
  const last = hud.results[hud.results.length - 1];
  const leave = () => onFinish(overHud.get().wonAny ? { outcome: 'won', seconds: OVER.balls } : { outcome: 'left' });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement | null)?.closest?.('input, textarea, select');
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing) return;
      const h = overHud.get();
      if (h.phase === 'done') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          overActs.again();
        } else if (e.key === 'Escape') leave();
        return;
      }
      if (e.code === 'KeyJ' || e.code === 'Space' || e.code === 'ArrowLeft') {
        e.preventDefault();
        overActs.swing('ground');
      } else if (e.code === 'KeyK' || e.code === 'ArrowUp' || e.code === 'ArrowRight') {
        e.preventDefault();
        overActs.swing('loft');
      } else if (e.key === 'Escape') leave();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const balls = Array.from({ length: OVER.balls }, (_, i) => hud.results[i]);
  const need = Math.max(0, hud.target - hud.runs);
  const lineFor = () => {
    if (!last) return '';
    const n = hud.results.length + hud.try;
    return last.out ? pick(t.lines.out, n) : last.runs >= 4 ? pick(t.lines.big, n) : pick(t.lines.quiet, n);
  };
  const won = hud.runs >= hud.target && hud.target > 0;

  return (
    <div className="over-ui pointer-events-none fixed inset-0 z-20">
      <BallLayer />
      {hud.phase !== 'done' && (
        <button type="button" data-ui-control="true" className="class-back hud-chip pointer-events-auto over-leave" onClick={leave}>
          <span className="font-display font-extrabold uppercase">{t.card.leave}</span>
          {!isTouchDevice && <span className="hud-keytag">[Esc]</span>}
        </button>
      )}
      <div className="over-board">
        <div className="over-board-main">
          <span className="over-runs">{hud.runs}</span>
          <span className="over-wkts">{t.wickets(hud.wickets, OVER.wickets)}</span>
        </div>
        <div className="over-board-sub">
          {t.target(hud.target)}
          {hud.phase !== 'done' && need > 0 && <b>{` · ${t.need(need, OVER.balls - hud.results.length)}`}</b>}
        </div>
        <div className="over-balls" aria-hidden="true">
          {balls.map((b, i) => (
            <span key={i} className={`over-ball-dot ${b ? (b.out ? 'over-ball-out' : b.runs >= 4 ? 'over-ball-big' : 'over-ball-run') : ''}`}>
              {b ? (b.out ? 'W' : b.runs) : ''}
            </span>
          ))}
        </div>
      </div>
      {hud.phase === 'ready' && <div className="over-call over-call-ready">{t.ready}</div>}
      {hud.phase === 'result' && last && (
        <div key={hud.results.length} className={`over-call over-call-${last.label}`}>
          <div>{t.calls[last.label]}</div>
          <div className="over-line">{lineFor()}</div>
        </div>
      )}
      {hud.phase !== 'done' ? (
        <>
          <div className="over-shots pointer-events-auto">
            <button type="button" data-ui-control="true" className="over-shot" onPointerDown={(e) => { e.preventDefault(); overActs.swing('ground'); }}>
              <span className="over-shot-name">{t.ground}</span>
              <span className="over-shot-hint">{t.groundHint}</span>
            </button>
            <button type="button" data-ui-control="true" className="over-shot over-shot-loft" onPointerDown={(e) => { e.preventDefault(); overActs.swing('loft'); }}>
              <span className="over-shot-name">{t.loft}</span>
              <span className="over-shot-hint">{t.loftHint}</span>
            </button>
          </div>
          {!isTouchDevice && <div className="over-keys">{t.keys}</div>}
        </>
      ) : (
        <section className="class-card class-card-in over-card pointer-events-auto" aria-live="polite">
          <h2 className="class-card-title">{won ? t.card.won : t.card.lost}</h2>
          <p className="class-card-body">{t.card.score(hud.runs, hud.target, hud.wickets)}</p>
          {hud.wonAny && <p className="class-card-body over-paid">{t.card.paid}</p>}
          <div className="over-card-actions">
            <button type="button" data-ui-control="true" className="class-choice class-choice-main" onClick={() => overActs.again()}>
              <span className="class-choice-label">{t.card.again}</span>
            </button>
            <button type="button" data-ui-control="true" className="class-choice class-choice-leave" onClick={leave}>
              <span className="class-choice-label">{t.card.leave}</span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
};

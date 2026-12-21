import React, { useEffect, useRef } from 'react';
import type { ActivityOverlayProps } from '../../core/activities/types';
import { useStore } from '../../core/activities/store';
import { useCopy, useVibe } from '../../core/copy/VibeContext';
import { sfx } from '../../core/audio/sfx';
import { DOOR_IDS, ROCK_BEACH_CARD, doorCard, hype, rankHype } from '../../core/data/hype';
import { setHallScreen } from '../../core/world/textures';
import { hallActs, hallClock, hallHud, hallPulse, hallView } from '../../core/auditorium/hallState';
import { ACTS, ACT_IDS, HYPE, type ActId, type HypeRun } from '../../core/auditorium/hypeRules';

const ICONS = {
  stage: 'M11 3.5a3 3 0 0 1 3 3v3.5a3 3 0 0 1-6 0V6.5a3 3 0 0 1 3-3zM6 10a5 5 0 0 0 10 0M11 15v3.5M8 18.5h6',
  seat: 'M6 4.5h10v7H6zM4.5 11.5h13v3h-13zM6 14.5v4M16 14.5v4',
  leave: 'M12 4H5v14h7M9.5 11H19M16 8l3 3-3 3',
  back: 'M13.5 5l-6 6 6 6',
} as const;
const ChoiceIcon: React.FC<{ d: string }> = ({ d }) => (
  <svg width="18" height="18" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

const toPick = () => {
  sfx.unlock();
  sfx.tagged();
  hallHud.set({ ...hallHud.get(), phase: 'pick' });
};
const toMenu = () => {
  sfx.unlock();
  sfx.tick();
  hallHud.set({ ...hallHud.get(), phase: 'menu' });
  hallView.set('door');
};

/** The run's time now, between the scene's frames */
const nowOf = (run: HypeRun) => (hallClock.running ? Math.min(run.t + 0.1, hallClock.t + (performance.now() - hallClock.stamp) / 1000) : run.t);

/**
 * The lane: beats slide in from the right to the ring on the left, in the act's colour (big ones gold and larger). Drawn on its own small
 * canvas every animation frame while a run is on, from the session's run and the scene's clock; nothing in React state per frame
 */
const HypeLane: React.FC<{ memory: Record<string, unknown> }> = ({ memory }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      const w = Math.round(canvas.clientWidth * dpr);
      const h = Math.round(canvas.clientHeight * dpr);
      if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
      ctx.clearRect(0, 0, w, h);
      const run = memory.run as HypeRun | null | undefined;
      if (!run) return;
      const now = nowOf(run);
      const ring = h * 0.62;
      const mid = h / 2;
      const span = w - ring - h * 0.4;
      const tint = ACTS[run.act].tint;
      // the track
      ctx.fillStyle = 'rgba(12, 10, 20, 0.62)';
      ctx.fillRect(0, mid - h * 0.3, w, h * 0.6);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
      for (let k = 1; k <= 4; k++) ctx.fillRect(ring + (span * k) / 4, mid - h * 0.3, 2 * dpr, h * 0.6);
      // the ring
      ctx.lineWidth = 3 * dpr;
      ctx.strokeStyle = '#ffd36a';
      ctx.beginPath();
      ctx.arc(ring, mid, h * 0.3, 0, Math.PI * 2);
      ctx.stroke();
      // the beats, latest first so the next one is on top
      for (let i = run.cues.length - 1; i >= 0; i--) {
        const c = run.cues[i];
        const ahead = c.t - now;
        if (ahead > HYPE.travel || ahead < -0.35) continue;
        const judged = run.judged[i];
        if (judged === 'perfect' || judged === 'good') continue;
        const x = ring + (ahead / HYPE.travel) * span;
        const r = h * (c.big ? 0.26 : 0.19);
        ctx.globalAlpha = judged === 'miss' ? Math.max(0, 0.5 + ahead) : 1;
        ctx.fillStyle = judged === 'miss' ? '#6b6475' : c.big ? '#ffd36a' : tint;
        ctx.beginPath();
        ctx.arc(x, mid, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 2 * dpr;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // the time left, a thin line along the bottom
      ctx.fillStyle = tint;
      ctx.fillRect(0, h - 3 * dpr, w * Math.max(0, 1 - now / HYPE.seconds), 3 * dpr);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [memory]);
  return <canvas ref={ref} className="hall-lane" aria-hidden="true" />;
};

/**
 * The auditorium's HUD (core/auditorium), in the classroom's language (dark glass, crimson and gold). At the door: the place badge, then
 * Perform (the crimson action), Find a seat and Leave. Pick: the four acts. Play: the act, score, combo and Hype meter at the top, the lane,
 * and on a phone a big HYPE button; anywhere on the screen counts as a press. Card: the letter, the result, Encore, Another act, Leave.
 * Keys: 1 perform, 2 a seat, Space / Enter / J press, Esc back (and out from the door)
 */
export const HallOverlay: React.FC<ActivityOverlayProps> = ({ isTouchDevice, session }) => {
  const copy = useCopy();
  const t = copy.hall;
  const { vibe } = useVibe();
  const hud = useStore(hallHud);
  const view = useStore(hallView);
  const pulse = useStore(hallPulse);
  const votes = useStore(hype);
  const keys = !isTouchDevice;

  // the LED screen: the act and its hype while one is on, else what the campus votes for (real counts this device has heard of)
  const act = hud.phase === 'play' || hud.phase === 'card' ? hud.act : null;
  const hypeStep = Math.round(hud.hype / 5) * 5;
  useEffect(() => {
    const cards = [...DOOR_IDS.map(doorCard), ROCK_BEACH_CARD];
    const label = (card: string) => {
      const door = DOOR_IDS.find((id) => doorCard(id) === card);
      return door ? copy.teases.doors[door].title : copy.teases.beach.title;
    };
    const top = rankHype(votes.book, cards).top.slice(0, 3);
    setHallScreen({
      banner: t.screen.banner,
      sub: t.screen.sub,
      act: act ? { name: t.pick.acts[act].name, tint: ACTS[act].tint, hype: hypeStep } : null,
      votes: top.length ? { title: t.screen.votes, rows: top.map((r) => ({ label: label(r.card), votes: r.votes })) } : null,
    });
  }, [act, hypeStep, votes.book, vibe, copy, t]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement | null)?.closest?.('input, textarea, select');
      if (e.ctrlKey || e.metaKey || e.altKey || typing) return;
      const h = hallHud.get();
      if (h.phase === 'play') {
        if (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'KeyJ' || e.code === 'KeyK' || e.code === 'KeyF') {
          e.preventDefault();
          if (!e.repeat) hallActs.press();
        }
        return;
      }
      if (e.repeat) return;
      if (e.key === 'Escape' || e.code === 'Backspace') {
        if (h.phase === 'pick' || h.phase === 'card') toMenu();
        else if (hallView.get() !== 'door') hallActs.view('door');
        else hallActs.leave();
      } else if (h.phase === 'menu' && (e.code === 'Digit1' || e.code === 'Numpad1')) toPick();
      else if (h.phase === 'menu' && (e.code === 'Digit2' || e.code === 'Numpad2')) hallActs.view('seat');
      else if (h.phase === 'pick') {
        const n = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code);
        if (n >= 0) hallActs.pick(ACT_IDS[n]);
      } else if (h.phase === 'card' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        hallActs.encore();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const leave = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    hallActs.leave();
  };

  if (hud.phase === 'play' && hud.act) {
    const grade = pulse.grade;
    return (
      <div
        className="hall-ui hall-play pointer-events-auto fixed inset-0 z-20"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          hallActs.press();
        }}
      >
        <div className="hall-top">
          <div className="hall-act" style={{ borderColor: ACTS[hud.act].tint }}>
            <div className="hall-act-name">{t.pick.acts[hud.act].name}</div>
            <div className="hall-act-score">
              {t.play.score} <b>{hud.score}</b>
              {hud.combo >= 3 && <span className="hall-combo">{t.play.combo(hud.combo)}</span>}
            </div>
          </div>
          <div className="hall-meter" aria-label={`${t.play.hype} ${Math.round(hud.hype)}`}>
            <span className="hall-meter-label">{t.play.hype}</span>
            <span className="hall-meter-track">
              <span className="hall-meter-fill" style={{ width: `${hud.hype}%` }} />
              <span className="hall-meter-pass" style={{ left: `${HYPE.pass}%` }} />
            </span>
          </div>
        </div>
        <div className="hall-lane-wrap">
          <HypeLane memory={session.memory} />
          {pulse.n > 0 && (
            <div key={pulse.n} className={`hall-pop hall-pop-${grade}`}>
              {t.play.grade[grade]}
            </div>
          )}
          {hud.hits === 0 && <div key={hud.run} className="hall-ready">{t.play.ready}</div>}
        </div>
        {isTouchDevice ? <div className="hall-tap" aria-hidden="true">{t.play.tap}</div> : <div className="hall-keys">{t.play.keys}</div>}
      </div>
    );
  }

  return (
    <div className="class-ui hall-ui pointer-events-none fixed inset-0 z-20">
      {hud.phase === 'menu' && view === 'door' && (
        <>
          <div className="class-title hud-loc">
            <div className="min-w-0 leading-tight">
              <div className="hud-loc-title">{t.door.title}</div>
              <div className="hud-loc-sub">{t.door.hint(isTouchDevice)}</div>
            </div>
          </div>
          <nav className="class-choices pointer-events-auto" aria-label={t.door.title}>
            <button type="button" data-ui-control="true" className="class-choice class-choice-main" onClick={toPick}>
              <ChoiceIcon d={ICONS.stage} />
              <span className="class-choice-label">{t.door.perform}</span>
              {keys && <span className="hud-keytag">[1]</span>}
            </button>
            <button type="button" data-ui-control="true" className="class-choice" onClick={() => hallActs.view('seat')}>
              <ChoiceIcon d={ICONS.seat} />
              <span className="class-choice-label">{t.door.watch}</span>
              {keys && <span className="hud-keytag">[2]</span>}
            </button>
            <button type="button" data-ui-control="true" className="class-choice class-choice-leave" onClick={leave}>
              <ChoiceIcon d={ICONS.leave} />
              <span className="class-choice-label">{t.door.leave}</span>
              {keys && <span className="hud-keytag">[Esc]</span>}
            </button>
          </nav>
        </>
      )}
      {hud.phase === 'menu' && view !== 'door' && (
        <>
          <button type="button" data-ui-control="true" className="class-back hud-chip pointer-events-auto" onClick={() => hallActs.view('door')}>
            <ChoiceIcon d={ICONS.back} />
            <span className="font-display font-extrabold uppercase">{t.back}</span>
            {keys && <span className="hud-keytag">[Esc]</span>}
          </button>
          <section className="class-card class-card-in hall-watch pointer-events-auto">
            <p className="class-card-tag">{t.screen.sub}</p>
            <h2 className="class-card-title">{t.watch.title}</h2>
            <p className="class-card-body">{t.watch.body}</p>
            <button type="button" data-ui-control="true" className="class-choice class-choice-main hall-watch-go" onClick={toPick}>
              <ChoiceIcon d={ICONS.stage} />
              <span className="class-choice-label">{t.watch.perform}</span>
            </button>
          </section>
        </>
      )}
      {hud.phase === 'pick' && (
        <>
          <button type="button" data-ui-control="true" className="class-back hud-chip pointer-events-auto" onClick={toMenu}>
            <ChoiceIcon d={ICONS.back} />
            <span className="font-display font-extrabold uppercase">{t.back}</span>
            {keys && <span className="hud-keytag">[Esc]</span>}
          </button>
          <section className="class-card class-card-in hall-pick pointer-events-auto" aria-label={t.pick.title}>
            <p className="class-card-tag">{t.screen.sub}</p>
            <h2 className="class-card-title">{t.pick.title}</h2>
            <p className="class-card-body">{t.pick.sub}</p>
            <div className="hall-acts">
              {ACT_IDS.map((id: ActId, i) => (
                <button key={id} type="button" data-ui-control="true" className="hall-act-btn" style={{ borderColor: ACTS[id].tint }} onClick={() => hallActs.pick(id)}>
                  <span className="hall-act-btn-name">
                    {t.pick.acts[id].name}
                    {keys && <span className="hud-keytag">[{i + 1}]</span>}
                  </span>
                  <span className="hall-act-btn-line">{t.pick.acts[id].line}</span>
                </button>
              ))}
            </div>
          </section>
        </>
      )}
      {hud.phase === 'card' && hud.act && (
        <section className="class-card class-card-in hall-card pointer-events-auto" aria-live="polite">
          <div className={`hall-letter hall-letter-${hud.letter ?? 'C'}`}>{hud.letter}</div>
          <div className="min-w-0">
            <p className="class-card-tag">{t.pick.acts[hud.act].name}</p>
            <h2 className="class-card-title">{hud.won ? t.card.pass : t.card.fail}</h2>
            <p className="class-card-body">
              {t.card.score(hud.score)} · {t.card.hits(hud.hits, hud.cues)}
            </p>
            {hud.passed && <p className="class-card-body hall-paid">{t.card.paid}</p>}
            <div className="hall-card-actions">
              <button type="button" data-ui-control="true" className="class-choice class-choice-main" onClick={() => hallActs.encore()}>
                <span className="class-choice-label">{t.card.encore}</span>
              </button>
              <button type="button" data-ui-control="true" className="class-choice" onClick={toPick}>
                <span className="class-choice-label">{t.card.acts}</span>
              </button>
              <button type="button" data-ui-control="true" className="class-choice class-choice-leave" onClick={leave}>
                <span className="class-choice-label">{t.card.leave}</span>
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};

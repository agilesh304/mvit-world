import React, { useEffect, useRef, useState } from 'react';
import { useStore } from '../../core/activities/store';
import { sfx } from '../../core/audio/sfx';
import { lanterns, loadLanterns } from '../../core/data/lanterns';
import { useCopy } from '../../core/copy/VibeContext';
import { nyMoment } from '../../seasons/newYear/bridge';
import { NY, nextShow, type NyMoment } from '../../seasons/newYear/schedule';

const pad = (n: number) => String(n).padStart(2, '0');
/** "42:07", or "1:02:07" an hour or more out */
export function countdownText(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

/** What the chip says, or null: the countdown from 23:00 on the eve, else the next show within a quarter hour */
export function chipFor(m: NyMoment): { kind: 'count'; left: string } | { kind: 'show'; minutes: number } | null {
  if (!m.live) return null;
  if ((m.phase === 'eve' || m.phase === 'countdown') && m.secondsLeft <= NY.chipFrom / 1000 && !m.preview) return { kind: 'count', left: countdownText(m.secondsLeft) };
  if (m.show) return null;
  const next = nextShow(m.now, m.preview);
  if (next === null || next - m.now > NY.every * 60e3) return null;
  return { kind: 'show', minutes: Math.max(1, Math.ceil((next - m.now) / 60e3)) };
}

/**
 * New Year's HTML on screen (no draw call): the chip (the countdown from 23:00 on the eve, else the next fireworks), the big 10-to-1 of the
 * last ten seconds, and the HAPPY NEW YEAR card at midnight (once a visit). `hidden`: the HUD is away (a selfie, a match), the chip goes too;
 * the last ten seconds and the card still show
 */
export const NewYearCountdown: React.FC<{ hidden: boolean }> = ({ hidden }) => {
  const c = useCopy();
  const t = c.newYear;
  const [m, setM] = useState<NyMoment>(() => nyMoment());
  const [card, setCard] = useState(false);
  const released = useStore(lanterns);
  const carded = useRef(false);
  const lastTick = useRef(-1);
  useEffect(() => {
    let timer = 0;
    const step = () => {
      const now = nyMoment();
      setM(now);
      if (now.phase === 'midnight' && now.secondsLeft === 0 && !carded.current) {
        carded.current = true;
        setCard(true);
        sfx.chime(6);
        loadLanterns();
      }
      // the last ten seconds tick
      const ten = now.phase === 'countdown' ? Math.ceil(now.secondsLeft) : -1;
      if (ten >= 1 && ten <= NY.ten && ten !== lastTick.current) sfx.tick();
      lastTick.current = ten;
      timer = window.setTimeout(step, now.phase === 'countdown' || now.phase === 'midnight' ? 200 : 1000);
    };
    step();
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!card) return;
    const timer = window.setTimeout(() => setCard(false), NY.card * 1000 + 4000);
    return () => window.clearTimeout(timer);
  }, [card]);

  const chip = hidden ? null : chipFor(m);
  const ten = m.phase === 'countdown' && m.secondsLeft <= NY.ten ? Math.max(1, Math.ceil(m.secondsLeft)) : 0;
  return (
    <>
      {chip && (
        <div className="ny-chip" role="status">
          {chip.kind === 'count' ? t.chip(chip.left, m.year) : t.nextShow(chip.minutes)}
        </div>
      )}
      {ten > 0 && (
        <div className="ny-ten" aria-live="assertive" key={ten}>
          {ten}
        </div>
      )}
      {card && (
        <section className="ny-card pointer-events-auto" data-ui-control="true" role="dialog" aria-label={t.card.title(m.year)}>
          <p className="ny-card-title">{t.card.title(m.year)}</p>
          <p className="ny-card-body">{t.card.body}</p>
          {released !== null && released > 0 && <p className="ny-card-lanterns">{t.lanterns(released)}</p>}
          <button type="button" className="ny-card-close" onClick={() => setCard(false)}>
            {t.card.close}
          </button>
        </section>
      )}
    </>
  );
};

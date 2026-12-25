import React, { useEffect, useRef, useState } from 'react';
import { useStore } from '../../core/activities/store';
import { sfx } from '../../core/audio/sfx';
import { lanterns, loadLanterns } from '../../core/data/lanterns';
import { useCopy } from '../../core/copy/VibeContext';
import { nyMoment } from '../../seasons/newYear/bridge';
import { NY, nextShow, nextWorld, type NyMoment } from '../../seasons/newYear/schedule';
import { WORLD, type WorldPlaceId } from '../../seasons/newYear/world';

const pad = (n: number) => String(n).padStart(2, '0');
/** "42:07", or "1:02:07" an hour or more out */
export function countdownText(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

/** "8 h 30 min", "2 h", "30 min" */
export function hoursText(seconds: number): string {
  const min = Math.max(0, Math.round(seconds / 60));
  const [h, m] = [Math.floor(min / 60), min % 60];
  return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
}

export type NyChip = { kind: 'count'; left: string } | { kind: 'show'; minutes: number } | { kind: 'world'; place: WorldPlaceId; echo: boolean; minutes: number } | { kind: 'stamp'; left: string };
/**
 * What the chip says, or null: the countdown from 23:00 on the eve; the midnight stamp while it is given; else, within a quarter hour, the next
 * clock on Earth to turn or the next show, whichever comes first
 */
export function chipFor(m: NyMoment): NyChip | null {
  if (!m.live) return null;
  if ((m.phase === 'eve' || m.phase === 'countdown') && m.secondsLeft <= NY.chipFrom / 1000 && !m.preview) return { kind: 'count', left: countdownText(m.secondsLeft) };
  if (m.world) return null;
  if (m.stamp > 0 && (m.preview || m.phase === 'day1')) return { kind: 'stamp', left: countdownText(m.stamp) };
  if (m.show) return null;
  const near = (at: number | null | undefined) => (at && at - m.now <= NY.every * 60e3 ? at : Infinity);
  const world = nextWorld(m);
  const [w, s] = [near(world?.zero), near(nextShow(m.now, m.preview))];
  const minutes = Math.max(1, Math.ceil((Math.min(w, s) - m.now) / 60e3));
  if (world && w <= s && w < Infinity) return { kind: 'world', place: world.place, echo: world.kind === 'echo', minutes };
  return s < Infinity ? { kind: 'show', minutes } : null;
}
/** Whether whoever is in the main block's lobby is asked out to the courtyard: from 23:55 until the grand show is over */
export const lobbyNudge = (m: NyMoment): boolean => m.live && !m.preview && (m.phase === 'midnight' || ((m.phase === 'eve' || m.phase === 'countdown') && m.secondsLeft <= NY.lobby));

/**
 * New Year's HTML on screen (no draw call): the chip, the big 10-to-1 of the last ten seconds, the HAPPY NEW YEAR card at midnight (once a
 * visit), and the World Countdown's own ten and city card. `hidden`: the HUD is away (a selfie), the chip goes too; the ten and the card still
 * show. `full` false: a classroom, a match or a window has the screen. Midnight still comes there, small, at the top and never in the way of a
 * tap; the world's countdowns do not. `indoors`: in the main block's lobby, whose roof hides the fireworks: from 23:55 it offers the way out
 */
export const NewYearCountdown: React.FC<{ hidden: boolean; full?: boolean; indoors?: boolean; onOutside?: () => void }> = ({ hidden, full = true, indoors = false, onOutside }) => {
  const c = useCopy();
  const t = c.newYear;
  const w = c.world;
  const [m, setM] = useState<NyMoment>(() => nyMoment());
  const [card, setCard] = useState(false);
  const [staying, setStaying] = useState(false);
  const released = useStore(lanterns);
  const carded = useRef(false);
  const lastTick = useRef(-1);
  const fullRef = useRef(full);
  fullRef.current = full;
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
      // the last ten seconds tick, the world's too
      const ten = now.phase === 'countdown' ? Math.ceil(now.secondsLeft) : now.world && fullRef.current ? Math.ceil(-now.world.t) : -1;
      if (ten >= 1 && ten <= NY.ten && ten !== lastTick.current) sfx.tick();
      if (now.world && fullRef.current && lastTick.current === 1 && now.world.t >= 0) sfx.chime(4);
      lastTick.current = ten;
      timer = window.setTimeout(step, now.phase === 'countdown' || now.phase === 'midnight' || now.world ? 200 : 1000);
    };
    step();
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!card) return;
    const timer = window.setTimeout(() => setCard(false), NY.card * 1000 + 4000);
    return () => window.clearTimeout(timer);
  }, [card]);

  const ten = m.phase === 'countdown' && m.secondsLeft <= NY.ten ? Math.max(1, Math.ceil(m.secondsLeft)) : 0;
  if (!full)
    return (
      <>
        {ten > 0 ? (
          <div className="ny-mini ny-mini-ten" aria-live="assertive" key={ten}>
            {ten}
          </div>
        ) : m.phase === 'countdown' ? (
          <div className="ny-mini" role="status">
            {w.mini(countdownText(m.secondsLeft), m.year)}
          </div>
        ) : (
          card && (
            <div className="ny-mini ny-mini-card" role="status">
              {t.card.title(m.year)}
            </div>
          )
        )}
      </>
    );

  const nudge = indoors && onOutside && !staying && !hidden && lobbyNudge(m);
  const chip = hidden || nudge || ten > 0 ? null : chipFor(m);
  const world = m.world;
  const place = world?.place ? w.places[world.place] : '';
  const echo = world?.kind === 'echo';
  const worldTen = world && world.t >= -WORLD.ten && world.t < 0 ? Math.max(1, Math.ceil(-world.t)) : 0;
  return (
    <>
      {chip && (
        <div className="ny-chip" role="status">
          {chip.kind === 'count' ? t.chip(chip.left, m.year) : chip.kind === 'stamp' ? w.stampChip(chip.left) : chip.kind === 'world' ? w.chip(w.places[chip.place], chip.minutes, m.year, chip.echo) : t.nextShow(chip.minutes)}
        </div>
      )}
      {world && world.t < -WORLD.ten && !hidden && (
        <div className="ny-chip" role="status">
          {world.place ? w.soon(place, Math.ceil(-world.t), m.year, echo) : w.rehearsal.soon(Math.ceil(-world.t))}
        </div>
      )}
      {ten > 0 && (
        <>
          <div className="ny-ten ny-world-ten" aria-live="assertive" key={ten}>
            {ten}
          </div>
          <div className="ny-world-place">{t.home}</div>
        </>
      )}
      {worldTen > 0 && (
        <>
          <div className="ny-ten ny-world-ten" aria-live="assertive" key={worldTen}>
            {worldTen}
          </div>
          <div className="ny-world-place">{world?.place ? w.ten(place, echo) : w.rehearsal.ten}</div>
        </>
      )}
      {world && world.t >= 0 && world.t < WORLD.card && !hidden && (
        <div className="ny-city" role="status" key={world.zero}>
          <b>{world.place ? w.title(place, echo) : w.rehearsal.title}</b>
          <span>{world.place ? (!echo && w.lines[world.place]) || (m.secondsLeft > 0 ? w.home(hoursText(m.secondsLeft)) : w.here) : w.rehearsal.body}</span>
          {world.place && !echo && w.lines[world.place] && m.secondsLeft > 0 && !m.preview && <em>{w.home(hoursText(m.secondsLeft))}</em>}
        </div>
      )}
      {nudge && !card && (
        <section className="ny-lobby pointer-events-auto" data-ui-control="true" aria-label={w.lobby.go}>
          <p>
            <b>{m.secondsLeft > 0 ? w.lobby.title(countdownText(m.secondsLeft)) : w.lobby.now}</b>
            <span>{w.lobby.body}</span>
          </p>
          <div>
            <button type="button" className="is-go" onClick={onOutside}>
              {w.lobby.go}
            </button>
            <button type="button" onClick={() => setStaying(true)}>
              {w.lobby.stay}
            </button>
          </div>
        </section>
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

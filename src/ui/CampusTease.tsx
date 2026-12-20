import React, { useEffect, useState } from 'react';
import { useStore } from '../core/activities/store';
import { useCopy } from '../core/copy/VibeContext';
import { hype, hypeCount } from '../core/data/hype';
import { BUS_TRIPS, busLink, type Tease, type TripId } from '../core/world/teases';
import { shareBase } from '../core/siteUrl';
import { tripCard } from '../core/data/hypeBook';
import { HypeCount, HypeVote } from './HypeVote';

/** Where this trip stands among the yard's trips by votes: 1 is the most hyped (ties share a place), null before anyone voted for any */
export function racePlace(book: Record<string, string[]>, card: string): number | null {
  const counts = BUS_TRIPS.map((id) => hypeCount(book, tripCard(id)));
  if (counts.every((n) => n === 0)) return null;
  const mine = hypeCount(book, card);
  return 1 + counts.filter((n) => n > mine).length;
}

/** The race line under a bus's card: live, as votes arrive from the campus channel and the vote server */
const Race: React.FC<{ card: string }> = ({ card }) => {
  const t = useCopy().teases;
  const place = racePlace(useStore(hype).book, card);
  return <p className="mb-tease-race">{place === null ? t.raceNone : t.race(place, BUS_TRIPS.length)}</p>;
};

/**
 * "Get your friends to vote for SMVEC": a link that stands a friend at this bus (`?bus=`). The phone's share sheet where there is one; else
 * (a laptop, WhatsApp's or Instagram's own browser) the link goes on the clipboard with "Copied!", or into a box to copy by hand
 */
const ShareTrip: React.FC<{ id: TripId; name: string }> = ({ id, name }) => {
  const t = useCopy().teases.share;
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2200);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const share = async () => {
    const url = busLink(shareBase(), id);
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    if (nav.share && window.matchMedia?.('(pointer: coarse)').matches)
      try {
        await nav.share({ title: 'MVIT World', text: t.text(name), url });
        return;
      } catch (e) {
        if ((e as Error)?.name === 'AbortError') return; // closed the sheet: nothing more
      }
    try {
      await navigator.clipboard.writeText(`${t.text(name)} ${url}`);
      setCopied(true);
    } catch {
      window.prompt(t.copyPrompt, url);
    }
  };
  return (
    <button
      type="button"
      className="mb-tease-share"
      onClick={(e) => {
        e.currentTarget.blur();
        void share();
      }}
    >
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M7 9V1.5M4 4.2 7 1.5l3 2.7M2.5 7.5v4h9v-4" />
      </svg>
      <span aria-live="polite">{copied ? t.copied : t.button(name)}</span>
    </button>
  );
};

/**
 * A closed door ("Opening soon"), a bus in the yard (a trip to another campus) or West Parking's motorbikes and cars ("Coming soon"): the Main Block tease's card (MainBlockTease.tsx), the same
 * dark glass and crimson edge, with a vote. HTML only
 */
export const CampusTease: React.FC<{ tease: Tease }> = ({ tease }) => {
  const t = useCopy().teases;
  const bus = tease.kind === 'bus';
  const { title, body } =
    tease.kind === 'bus'
      ? { title: t.busTitle(t.buses[tease.id].name), body: t.buses[tease.id].line }
      : tease.kind === 'ride'
        ? t.rides[tease.id]
        : tease.kind === 'beach'
          ? t.beach
          : t.doors[tease.id];
  // the Rock Beach bus turns through its hype lines while the card is up
  const [line, setLine] = useState(0);
  useEffect(() => {
    if (tease.kind !== 'beach') return;
    const timer = window.setInterval(() => setLine((n) => n + 1), 3200);
    return () => window.clearInterval(timer);
  }, [tease.kind]);
  return (
    <section data-ui-control="true" aria-label={title} className="mb-tease toast-in pointer-events-auto">
      <div className="mb-tease-card" key={tease.card}>
        <p className="mb-tease-tag">{bus ? t.busTag : tease.kind === 'ride' ? t.rideTag : tease.kind === 'beach' ? t.beach.tag : t.doorTag}</p>
        <h2 className="mb-tease-title">
          {title}
          <HypeCount card={tease.card} />
        </h2>
        <p className="mb-tease-body">{body}</p>
        {tease.kind === 'beach' && (
          <p className="mb-tease-race" aria-live="polite">
            🌊 {t.beach.lines[line % t.beach.lines.length]}
          </p>
        )}
        {tease.kind === 'bus' && (
          <>
            <Race card={tease.card} />
            <ShareTrip id={tease.id} name={t.buses[tease.id].name} />
          </>
        )}
        <HypeVote card={tease.card} />
      </div>
    </section>
  );
};

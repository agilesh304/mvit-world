import React from 'react';
import { useCopy } from '../../core/copy/VibeContext';
import type { LiveNotice, TodayConcept, TodayEdition } from '../../core/data/daily';

/**
 * Today's edition in The MVIT Daily (core/data/daily.ts): its front page, the three tech bytes and the Concept of the Day, one card each. The
 * texts come from Supabase or the bank, in one voice; the labels are the dictionary's
 */
const Label: React.FC<{ children: React.ReactNode }> = ({ children }) => <p className="today-label">{children}</p>;

/** Announcements, newest first: on the front page, the back page and the campus board */
export const NoticeList: React.FC<{ notices: readonly LiveNotice[]; className?: string }> = ({ notices, className = '' }) => {
  const t = useCopy().daily.today;
  if (!notices.length) return null;
  return (
    <section className={`today-notices ${className}`} aria-label={t.notices}>
      <Label>📌 {t.notices}</Label>
      <ul>
        {notices.map((n) => (
          <li key={n.id}>{n.text}</li>
        ))}
      </ul>
    </section>
  );
};

export const FrontCard: React.FC<{ edition: TodayEdition; notices: readonly LiveNotice[] }> = ({ edition, notices }) => {
  const t = useCopy().daily.today;
  return (
    <article className="today-card">
      {edition.mood && <p className="today-mood">{edition.mood}</p>}
      <h3 className="today-headline">{edition.headline}</h3>
      {edition.subhead && <p className="today-subhead">{edition.subhead}</p>}
      {edition.note && (
        <section className="today-note">
          <Label>{t.note}</Label>
          <p>{edition.note}</p>
        </section>
      )}
      <NoticeList notices={notices} />
    </article>
  );
};

export const BytesCard: React.FC<{ edition: TodayEdition }> = ({ edition }) => {
  const t = useCopy().daily.today;
  return (
    <article className="today-card">
      <h3 className="today-title">{t.bytes}</h3>
      <p className="today-intro">{t.bytesIntro}</p>
      <ol className="today-bytes">
        {edition.bytes.map((b, i) => (
          <li key={i}>
            <span className="today-byte-no" aria-hidden="true">
              {i + 1}
            </span>
            <div>
              <p className="today-byte">{b.text}</p>
              {b.url ? (
                <a href={b.url} target="_blank" rel="noopener noreferrer" draggable={false} className="today-byte-source">
                  {t.read(b.source)}
                </a>
              ) : (
                <span className="today-byte-source">{b.source}</span>
              )}
            </div>
          </li>
        ))}
      </ol>
    </article>
  );
};

/** What the board's card and the paper's card both say of a concept */
export const ConceptBody: React.FC<{ concept: TodayConcept }> = ({ concept }) => {
  const t = useCopy().daily.today;
  return (
    <>
      <p className="today-summary">{concept.summary}</p>
      {concept.code && (
        <p className="today-code">
          <span className="sr-only">{t.code}: </span>
          <code>{concept.code}</code>
        </p>
      )}
      {concept.tip && (
        <p className="today-tip">
          <span>{t.tip}</span> {concept.tip}
        </p>
      )}
    </>
  );
};

export const ConceptCard: React.FC<{ concept: TodayConcept }> = ({ concept }) => {
  const t = useCopy().daily.today;
  return (
    <article className="today-card">
      <div className="today-tag">
        <p className="today-mood">{concept.subject}</p>
        <Label>{t.concept}</Label>
      </div>
      <h3 className="today-title">{concept.title}</h3>
      <ConceptBody concept={concept} />
      <p className="today-wall">{t.wall}</p>
    </article>
  );
};

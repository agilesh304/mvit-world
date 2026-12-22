import React from 'react';
import { useStore } from '../../core/activities/store';
import { voice } from '../../core/copy/dictionary';
import { useVibe } from '../../core/copy/VibeContext';
import type { LiveNotice } from '../../core/data/daily';
import { dayNumber } from '../../core/data/pressDay';
import { currentAttendance, currentStreak, tasksOn } from '../../core/data/progressRules';
import type { CampusNotice, DailyPaper, PlayerProgress, PressDay } from '../../core/data/types';
import { formatVisits, visits } from '../../core/data/visits';
import { Label, NoticeList } from './TodayCards';

const Event: React.FC<{ event: CampusNotice }> = ({ event }) => {
  const { vibe, copy } = useVibe();
  const title = voice(event.title, vibe);
  return (
    <li className="back-event">
      <div>
        <h4>{title}</h4>
        <a href={event.url} target="_blank" rel="noopener noreferrer" draggable={false} aria-label={`${copy.daily.open}: ${title}`}>
          {copy.daily.open}
        </a>
      </div>
      <p>{voice(event.body, vibe)}</p>
    </li>
  );
};

interface BackPageProps {
  /** the poll of the day and the events still to come; null while they load */
  paper: DailyPaper | null;
  /** the announcements that are on (Supabase campus_notices) */
  notices: readonly LiveNotice[];
  progress: PlayerProgress;
  day: PressDay;
  onVote: (pollId: string, optionId: string) => void;
}

/**
 * The paper's last page: what is pinned today, the campus in numbers (real ones only: the visit counter once it has answered, and this
 * player's own day), a campus tip that turns with the date, and the poll of the day
 */
export const BackPage: React.FC<BackPageProps> = ({ paper, notices, progress, day, onVote }) => {
  const { vibe, copy } = useVibe();
  const t = copy.daily;
  const seen = useStore(visits);
  const { tasks, done } = tasksOn(progress, day);
  const events = paper?.events ?? [];
  const poll = paper?.poll;
  const votedFor = poll && progress.pollVotes[poll.id];
  const numbers: Array<[value: string, label: string]> = [
    ...(seen === null ? [] : [[formatVisits(seen), t.stats.visits] as [string, string]]),
    ...(tasks.length ? [[`${done.length}/${tasks.length}`, t.stats.tasks] as [string, string]] : []),
    [t.stats.days(currentStreak(progress, day)), t.stats.streak],
    [`${currentAttendance(progress, day)}%`, t.stats.attendance],
  ];
  const tips = copy.boot.tips;
  return (
    <article className="today-card back-page">
      <h3 className="today-title">{t.backPage}</h3>
      <NoticeList notices={notices} />
      {events.length > 0 && (
        <ul className="back-events">
          {events.map((e) => (
            <Event key={e.id} event={e} />
          ))}
        </ul>
      )}
      {!notices.length && !events.length && <p className="back-quiet">{t.noNotices}</p>}

      <section className="back-stats" aria-label={t.stats.title}>
        <Label>{t.stats.title}</Label>
        <dl>
          {numbers.map(([value, label]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <p className="today-tip">
        <span>{t.campusTip}</span> {tips[dayNumber(day) % tips.length]}
      </p>

      {poll && (
        <section className="back-poll">
          <Label>{t.poll}</Label>
          <h4>{voice(poll.question, vibe)}</h4>
          <div>
            {poll.options.map((o) => {
              const mine = votedFor === o.id;
              return (
                <button key={o.id} type="button" disabled={Boolean(votedFor)} aria-pressed={mine} onClick={() => onVote(poll.id, o.id)} className={mine ? 'is-mine' : ''}>
                  {mine ? `✓ ${o.label}` : o.label}
                </button>
              );
            })}
          </div>
          {votedFor && <p>{t.voted}</p>}
        </section>
      )}
    </article>
  );
};

import React from 'react';
import { voice } from '../../core/copy/dictionary';
import { useVibe } from '../../core/copy/VibeContext';
import type { LiveNotice } from '../../core/data/daily';
import type { CampusNotice, DailyPaper } from '../../core/data/types';
import { NoticeList } from './TodayCards';

const RIM = Array.from({ length: 10 }, (_, i) => {
  const a = -Math.PI / 2 + (i * Math.PI) / 5;
  const d = i % 2 ? 9 : 21;
  return [24 + Math.cos(a) * d, 25 + Math.sin(a) * d].map((n) => n.toFixed(1)).join(' ');
});
const corners = (ids: number[]) => ids.map((i) => RIM[i]).join(' ');

/** Half-papered star, drawn like the one standing in the courtyard */
const StarSketch: React.FC = () => (
  <svg width="48" height="48" viewBox="0 0 48 48" className="shrink-0" aria-hidden="true" strokeLinejoin="round" strokeLinecap="round">
    <polygon points={`24 25 ${corners([9, 0, 1])}`} fill="#c22349" />
    <polygon points={`24 25 ${corners([1, 2, 3])}`} fill="#f0c51c" />
    <polygon points={corners([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])} fill="none" stroke="#f7f5ee" strokeWidth="1.6" strokeDasharray="3 2.4" />
    {[0, 2, 4, 6, 8].map((i) => (
      <path key={i} d={`M24 25L${RIM[i]}`} stroke="#f7f5ee" strokeWidth="1" />
    ))}
  </svg>
);

const Notice: React.FC<{ notice: CampusNotice }> = ({ notice }) => {
  const { vibe, copy } = useVibe();
  const title = voice(notice.title, vibe);
  if (notice.kind === 'teaser') {
    return (
      <li className="my-1 flex items-center gap-3 rounded-[8px] bg-[#17372d] px-3 py-2.5 text-[#f7f5ee]">
        <StarSketch />
        <div>
          <h4 className="font-display text-[15px] leading-tight font-bold">{title}</h4>
          <p className="mt-0.5 text-[13px] leading-snug">{voice(notice.body, vibe)}</p>
        </div>
      </li>
    );
  }
  return (
    <li className="border-t border-[#1b1d1f]/25 py-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <h4 className="font-display text-[15px] leading-tight font-bold">{title}</h4>
        {notice.url && (
          <a
            href={notice.url}
            target="_blank"
            rel="noopener noreferrer"
            draggable={false}
            aria-label={`${copy.daily.open}: ${title}`}
            className="-my-2.5 shrink-0 py-2.5 text-[13px] font-semibold text-[#a3173a] underline underline-offset-4"
          >
            {copy.daily.open}
          </a>
        )}
      </div>
      <p className="mt-0.5 text-[13px] leading-snug text-[#33373a]">{voice(notice.body, vibe)}</p>
    </li>
  );
};

interface BackPageProps {
  paper: DailyPaper;
  /** the announcements that are on (Supabase campus_notices) */
  notices: readonly LiveNotice[];
  votedFor: string | undefined;
  onVote: (optionId: string) => void;
}

export const BackPage: React.FC<BackPageProps> = ({ paper, notices, votedFor, onVote }) => {
  const { vibe, copy } = useVibe();
  const { poll } = paper;
  const optionStyle = (mine: boolean) => {
    if (mine) return 'bg-canary border-[#1b1d1f] text-[#231d05]';
    return votedFor ? 'border-[#1b1d1f]/20 text-[#1b1d1f]/60' : 'border-[#1b1d1f]/45 hover:bg-white active:scale-[0.98]';
  };
  return (
    <article>
      <h3 className="text-[25px] leading-none font-extrabold tracking-[-0.015em]">{copy.daily.backPage}</h3>
      <p className="mt-1 mb-3 text-[13px] text-[#4a4f52]">{copy.daily.backPageIntro}</p>

      <section className="rounded-[10px] border-2 border-[#1b1d1f] p-3">
        <p className="text-[12px] font-bold text-[#a3173a]">{copy.daily.poll}</p>
        <h4 className="font-display mt-0.5 text-[17px] leading-tight font-bold">{voice(poll.question, vibe)}</h4>
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          {poll.options.map((o) => {
            const mine = votedFor === o.id;
            return (
              <button
                key={o.id}
                type="button"
                disabled={Boolean(votedFor)}
                aria-pressed={mine}
                onClick={() => onVote(o.id)}
                className={`min-h-[44px] rounded-[8px] border px-2 text-[14px] font-semibold transition ${optionStyle(mine)}`}
              >
                {mine ? `✓ ${o.label}` : o.label}
              </button>
            );
          })}
        </div>
        {votedFor && <p className="mt-2 text-[12px] leading-snug text-[#4a4f52]">{copy.daily.voted}</p>}
      </section>

      <NoticeList notices={notices} className="mt-3" />
      <ul className="mt-3">
        {paper.edition.notices.map((n) => (
          <Notice key={n.id} notice={n} />
        ))}
      </ul>
    </article>
  );
};

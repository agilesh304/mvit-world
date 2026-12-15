import React, { useEffect } from 'react';
import { useStore } from '../core/activities/store';
import { useCopy } from '../core/copy/VibeContext';
import { campusNet, crowd } from '../core/presence/campusNet';
import { BUMP } from '../core/presence/crowd';
import { playerSay } from '../core/presence/flair';

interface LiveCardProps {
  /** who, on the campus channel (presence/campusNet.ts) */
  id: string;
  onAct: (id: string, act: number) => void;
  onWave: (id: string) => void;
  onClose: () => void;
}

/** Another live player, up close: who they are, a fist bump, and four ready-made lines that pop up over your head. Nothing is typed */
export const LiveCard: React.FC<LiveCardProps> = ({ id, onAct, onWave, onClose }) => {
  const copy = useCopy();
  const t = copy.person;
  useStore(campusNet); // drawn again when somebody comes or goes
  const said = useStore(playerSay);
  const person = crowd.people.get(id);
  const gone = !person || person.away;
  useEffect(() => {
    if (gone) onClose();
  }, [gone, onClose]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  if (!person || gone) return null;
  const { name, dept, colour } = person.card;
  /** lets go of the button too, or Space would press it again instead of jumping */
  const press = (f: () => void) => (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    f();
  };
  return (
    <section data-ui-control="true" aria-label={copy.hud.chatWith(name)} className="person-card live-card panel pointer-events-auto">
      <div className="person-head">
        <div className="flex min-w-0 items-center gap-3">
          <div className="person-badge" style={{ backgroundColor: colour, boxShadow: 'inset 0 5px 0 rgb(255 255 255 / 0.28)' }}>
            {[...name][0]?.toUpperCase()}
          </div>
          <div className="min-w-0">
            <h2 className="person-name">
              {name} · {dept}
            </h2>
            <p className="live-now">{t.live}</p>
          </div>
        </div>
        <button type="button" onClick={onClose} aria-label={t.close} className="person-close hover:bg-slate-line">
          ✕
        </button>
      </div>
      <div className="person-body">
        <div className="flex gap-2">
          <button type="button" onClick={press(() => onAct(id, BUMP))} className="tac-cta live-bump">
            {t.bump}
          </button>
          <button type="button" onClick={press(() => onWave(id))} aria-label={t.wave} title={t.wave} className="live-line live-wave">
            👋
          </button>
        </div>
        <p className="text-steel-dim mt-2 mb-1.5 text-[12px]">{t.says}</p>
        <div className="grid grid-cols-2 gap-1.5">
          {t.lines.map((line, act) => (
            <button key={act} type="button" onClick={press(() => onAct(id, act))} className={`live-line ${said?.act === act ? 'live-line-on' : ''}`}>
              {line}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};

import React from 'react';
import { useCopy } from '../core/copy/VibeContext';

/** The maker's tip jar. A plain link in a new tab: nothing is sent from the game, and nothing in the game changes for anyone who uses it */
export const CHAI_URL = 'https://buymeachai.in/bytebreakers04';

/**
 * "Made by a student": a quiet card with one link, at the foot of the Campus Board (under the sneak peeks' votes) and in the ⚙ drawer (under
 * the game's upvotes). Never a popup, never a nag
 */
export const ChaiJar: React.FC<{ className?: string }> = ({ className = '' }) => {
  const t = useCopy().chai;
  return (
    <section className={`chai-jar ${className}`} aria-label={t.title}>
      <div className="min-w-0 flex-1">
        <h3 className="chai-jar-title">{t.title}</h3>
        <p className="chai-jar-body">{t.body}</p>
      </div>
      <a href={CHAI_URL} target="_blank" rel="noopener noreferrer" className="chai-jar-cta">
        {t.cta}
      </a>
    </section>
  );
};

import React, { useEffect } from 'react';
import { useStore } from '../core/activities/store';
import { useCopy } from '../core/copy/VibeContext';
import { formatVisits, loadVisits, visits } from '../core/data/visits';

/**
 * The campus visit counter as a small two-part badge (👀 | 101 visits), plain HTML (no draw call). Hidden until a real total arrives, and for
 * good where there is none (no /api/visits, Supabase not set up, 003_visits.sql not run): never a placeholder number
 */
export const VisitPill: React.FC<{ className?: string }> = ({ className = '' }) => {
  const t = useCopy().title.visits;
  const n = useStore(visits);
  useEffect(() => {
    loadVisits();
  }, []);
  if (n === null) return null;
  const label = t(formatVisits(n));
  return (
    <span className={`visit-pill ${className}`} role="status" aria-label={label} title={label}>
      <span className="visit-pill-eye" aria-hidden="true">
        👀
      </span>
      <span className="visit-pill-count tabular-nums" aria-hidden="true">
        {label}
      </span>
    </span>
  );
};

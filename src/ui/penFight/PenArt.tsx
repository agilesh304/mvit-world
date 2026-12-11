import React from 'react';
import type { PenSpec } from '../../core/data/pens';

/** The pen lying on the card, drawn from the same proportions as the model on the bench */
export const PenArt: React.FC<{ pen: PenSpec; className?: string }> = ({ pen, className }) => {
  const ink = pen.ink[0];
  const L = (pen.half / 0.168) * 46;
  const r = pen.radius * 310;
  const x = (share: number) => 50 + share * L;
  const bar = (from: number, to: number, fill: string, k = 1) => <rect x={x(from)} y={12 - r * k} width={(to - from) * L} height={r * 2 * k} rx={0.8} fill={fill} />;
  const solid = pen.id === 'metal' || pen.id === 'gel';
  return (
    <svg viewBox="0 0 100 24" className={className} aria-hidden="true">
      {bar(-1, -0.88, '#5c666c', 0.6)}
      {bar(-0.9, 0.94, solid ? ink : '#f1efe8')}
      {!solid && bar(0.14, 0.94, ink, 1.1)}
      {pen.id === 'marker' && bar(-0.66, -0.06, ink)}
      {pen.id === 'gel' && bar(0.3, 0.76, '#3a4147', 1.1)}
      {pen.id === 'metal' && bar(-0.1, 0, '#3a4147', 1.08)}
      {bar(0.94, 1, solid ? '#dfe4e6' : ink, 0.5)}
      <rect x={x(solid ? -0.82 : 0.22)} y={12 - r * 0.3} width={L * 0.6} height={r * 0.5} rx={0.6} fill={solid ? '#eef1f0' : '#000'} opacity={solid ? 0.85 : 0.28} />
    </svg>
  );
};

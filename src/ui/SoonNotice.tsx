import React, { useState } from 'react';
import { useCopy } from '../core/copy/VibeContext';
import type { SoonId } from '../core/world/south/soonSpots';

/** Which hype line the next notice brings: they take turns, whatever the place */
let turn = 0;

/**
 * "Building in progress": the notice at a shut door, a boom or the barricades (world/south/soonSpots.ts). The teases' card in hazard stripes, without a
 * button: touches go through it to the camera, and it lifts away by itself after a few seconds (index.css `soon-out`; no timer, no re-render).
 * Go away and come back and it is there again. The temple's stays plain: no cheering there
 */
export const SoonNotice: React.FC<{ id: SoonId }> = ({ id }) => {
  const t = useCopy().soon;
  const [line] = useState(() => turn++);
  const { title, body } = t.places[id];
  return (
    <section role="status" aria-label={title} className="mb-tease soon-notice">
      <div className="mb-tease-card soon-card">
        <p className="mb-tease-tag">🚧 {t.tag}</p>
        <h2 className="mb-tease-title">{title}</h2>
        <p className="mb-tease-body mb-tease-say">{body}</p>
        {id !== 'temple' && <p className="mb-tease-race">🔥 {t.hype[line % t.hype.length]}</p>}
      </div>
    </section>
  );
};

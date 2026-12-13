import { COPY } from '../copy/dictionary';
import { sfx } from '../audio/sfx';
import { LAP, LAP_GATES } from '../world/ptSir';
import { createMission } from './MissionScene';
import type { MissionSpec, MissionStep } from './mission';

export const PT_LAP_ID = 'pt-lap';

const [G, L] = [COPY.general.pt, COPY.local.pt];
/** Sideline shouts from PT Sir at these gates (1-based) */
const SHOUT_AT = [2, 4, 6] as const;

/**
 * PT Sir's redemption lap: eight glowing gates round the Sports Ground, in order, the last on the start line, against a limit about 2.3 times
 * a lap at a run (a stroll runs out of time). The beacon and the activity card are the errand's own. It is not on the board: only PT Sir starts
 * it, after the cut-scene. App books the result (conduct, cooldown, his reaction), not the reward path of errands
 */
export const PT_LAP_SPEC: MissionSpec = {
  seconds: LAP.seconds,
  steps: LAP_GATES.map(([x, z], i): MissionStep => {
    const n = i + 1;
    const shout = SHOUT_AT.indexOf(n as (typeof SHOUT_AT)[number]);
    return {
      id: `gate-${n}`,
      target: { at: [x, z] },
      reach: LAP.reach,
      objective: { general: G.gate(n, LAP.gates), local: L.gate(n, LAP.gates) },
      ...(shout >= 0 && {
        arrived: {
          title: { general: G.shouts[shout].title, local: L.shouts[shout].title },
          body: { general: G.shouts[shout].body, local: L.shouts[shout].body },
        },
      }),
    };
  }),
};

export const ptLap = createMission({
  id: PT_LAP_ID,
  title: { general: G.lapTitle, local: L.lapTitle },
  pitch: { general: G.lapPitch, local: L.lapPitch },
  spec: PT_LAP_SPEC,
  sprintHint: true,
  // a tick at every gate, the start line gets the result's own sound
  onStep: (step) => {
    if (step.id !== `gate-${LAP.gates}`) sfx.tick();
  },
});

import { createMission } from './MissionScene';
import type { MissionSpec } from './mission';

/** Three teas from the canteen, past the pond and the ground, to the main gate. `npm run verify` walks the route and checks the limit */
export const TEA_RUN_SPEC: MissionSpec = {
  seconds: 45,
  steps: [
    {
      id: 'ground',
      target: { npcId: 'npc-sanjay' },
      reach: 3.4,
      objective: { general: 'Tea for Sanjay, Sports Ground', local: 'Sanjay ku tea, Ground la' },
      arrived: {
        title: { general: 'Sanjay has his tea', local: 'Sanjay happy' },
        body: { general: '“Perfect timing. We were about to start the second half.”', local: '“Semma timing! Second half ippo namakku thaan.”' },
      },
    },
    {
      id: 'pond',
      target: { npcId: 'npc-imran' },
      objective: { general: 'Tea for Imran, Campus Pond', local: 'Imran ku tea, Pond kitta' },
      arrived: {
        title: { general: 'Imran has his tea', local: 'Imran ku tea kuduthaachu' },
        body: { general: '“Thank you. Quietly now, there is a kingfisher behind you.”', local: '“Nandri! Aana mella nada, anga oru kingfisher irukku.”' },
      },
    },
    {
      id: 'gate',
      target: { npcId: 'npc-harish' },
      objective: { general: 'Last tea for Harish, Main Gate', local: 'Kadaisi tea Harish ku, Main Gate' },
    },
  ],
};

export const teaRun = createMission({
  id: 'tea-run',
  title: { general: 'Tea Run', local: 'Tea Delivery' },
  pitch: {
    general: 'Anna has three teas to send out. Take them to the ground, the pond and the main gate while they are still hot.',
    local: 'Anna kitta moonu tea irukku. Ground, Pond, Main Gate. Aaradhukku munnaadi kudukkanum, sindhaama po!',
  },
  reward: { coins: 25, paidPerDay: 3 },
  spec: TEA_RUN_SPEC,
});

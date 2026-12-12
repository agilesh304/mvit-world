import { createMission } from './MissionScene';
import type { MissionSpec } from './mission';

/**
 * Three teas from the canteen, to the bus yard, past the pond, to the main gate. `npm run verify` walks the route and checks the limit.
 * Sanjay waits by the team bus in the bus yard: the real sports ground across the east road would double the walk and break the 45 s errand
 */
export const TEA_RUN_SPEC: MissionSpec = {
  seconds: 45,
  steps: [
    {
      id: 'ground',
      target: { npcId: 'npc-sanjay' },
      reach: 3.4,
      objective: { general: 'Tea for Sanjay, Bus Yard', local: 'Sanjay ku tea, Bus Yard la' },
      arrived: {
        title: { general: 'Sanjay has his tea', local: 'Sanjay happy' },
        body: { general: '“Perfect timing. The team bus leaves for the match in five minutes.”', local: '“Semma timing! Match ku team bus anju nimishathula kelambum.”' },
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
    general: 'Anna has three teas to send out. Take them to the bus yard, the pond and the main gate while they are still hot.',
    local: 'Anna kitta moonu tea irukku. Bus Yard, Pond, Main Gate. Aaradhukku munnaadi kudukkanum, sindhaama po!',
  },
  reward: { coins: 25, paidPerDay: 3 },
  spec: TEA_RUN_SPEC,
});

import { createMission } from './MissionScene';
import type { MissionSpec, MissionStep } from './mission';

/**
 * Three teas from the canteen, the last always to Harish at the main gate. Each run takes one of four routes, never the same one twice in a
 * row (`pickRoute`), and each route has its own limit. `npm run verify` walks every route on the real campus and checks that its limit can be
 * met at a run and by thumb, and not by strolling. The real sports ground across the east road is too far for a hot tea: Sanjay waits by the
 * team bus in the bus yard instead
 */
const stop = {
  sanjay: {
    id: 'bus-yard',
    target: { npcId: 'npc-sanjay' },
    reach: 3.4,
    objective: { general: 'Tea for Sanjay, Bus Yard', local: 'Sanjay ku tea, Bus Yard la' },
    arrived: {
      title: { general: 'Sanjay has his tea', local: 'Sanjay happy' },
      body: { general: '“Perfect timing. The team bus leaves for the match in five minutes.”', local: '“Semma timing! Match ku team bus anju nimishathula kelambum.”' },
    },
  },
  imran: {
    id: 'pond',
    target: { npcId: 'npc-imran' },
    objective: { general: 'Tea for Imran, Campus Pond', local: 'Imran ku tea, Pond kitta' },
    arrived: {
      title: { general: 'Imran has his tea', local: 'Imran ku tea kuduthaachu' },
      body: { general: '“Thank you. Quietly now, there is a kingfisher behind you.”', local: '“Nandri! Aana mella nada, anga oru kingfisher irukku.”' },
    },
  },
  rohit: {
    id: 'avenue',
    target: { npcId: 'npc-rohit' },
    objective: { general: 'Tea for Rohit, the Avenue', local: 'Rohit ku tea, Avenue la' },
    arrived: {
      title: { general: 'Rohit has his tea', local: 'Rohit ku tea reached' },
      body: { general: '“Testing, testing... and tasting. Sound check can wait.”', local: '“Mic testing apram. Modhalla tea testing!”' },
    },
  },
  vignesh: {
    id: 'apj',
    target: { npcId: 'npc-vignesh' },
    objective: { general: 'Tea for Vignesh, APJ Space', local: 'Vignesh ku tea, APJ Space la' },
    arrived: {
      title: { general: 'Vignesh has his tea', local: 'Vignesh ku tea kuduthaachu' },
      body: { general: '“Delivered under the deadline. Put that on your resume.”', local: '“Deadline ku munnaadi delivery. Idha resume la podu!”' },
    },
  },
  karthik: {
    id: 'courtyard',
    target: { npcId: 'npc-karthik' },
    objective: { general: 'Tea for Karthik, Buddha Courtyard', local: 'Karthik ku tea, Buddha kitta' },
    arrived: {
      title: { general: 'Karthik has his tea', local: 'Karthik ku tea reached' },
      body: { general: '“Fully charged now. Better than any solar panel.”', local: '“Ippo full charge. Solar panel kooda indha speed illa.”' },
    },
  },
  meera: {
    id: 'courtyard-steps',
    target: { npcId: 'npc-meera' },
    objective: { general: 'Tea for Meera, Buddha Courtyard', local: 'Meera ku tea, Buddha kitta' },
    arrived: {
      title: { general: 'Meera has her tea', local: 'Meera ku tea kuduthaachu' },
      body: { general: '“Quiz question: who brings tea this fast? Correct answer.”', local: '“Quiz question: ivlo fast ah tea yaaru kondu varuvaanga? Correct answer, nee thaan.”' },
    },
  },
  kavya: {
    id: 'frames',
    target: { npcId: 'npc-kavya' },
    objective: { general: 'Tea for Kavya, APJ Space', local: 'Kavya ku tea, APJ Space la' },
    arrived: {
      title: { general: 'Kavya has her tea', local: 'Kavya ku tea reached' },
      body: { general: '“Hold still, tea and frames in one shot. That is a keeper.”', local: '“Asaiyaadha, tea um frame um ore shot la. Idhu thaan perfect.”' },
    },
  },
  harish: {
    id: 'gate',
    target: { npcId: 'npc-harish' },
    objective: { general: 'Last tea for Harish, Main Gate', local: 'Kadaisi tea Harish ku, Main Gate' },
  },
} satisfies Record<string, MissionStep>;

/** Each with its own limit, measured by `npm run verify` */
export const TEA_RUN_ROUTES: readonly MissionSpec[] = [
  { seconds: 45, steps: [stop.sanjay, stop.imran, stop.harish] },
  // 40, not 45: APJ Space's east gateway (overnight realism pass) made this route shorter, and a stroll must still run out of time
  { seconds: 40, steps: [stop.rohit, stop.vignesh, stop.harish] },
  { seconds: 41, steps: [stop.imran, stop.karthik, stop.harish] },
  { seconds: 42, steps: [stop.meera, stop.kavya, stop.harish] },
];
/** The first route, the one the errand had before it took turns */
export const TEA_RUN_SPEC: MissionSpec = TEA_RUN_ROUTES[0];

export const teaRun = createMission({
  id: 'tea-run',
  title: { general: 'Tea Run', local: 'Tea Delivery' },
  pitch: {
    general: 'Anna has three teas to send out, to different people every time. The last one is always for the main gate. Go before they get cold.',
    local: 'Anna kitta moonu tea irukku, ovvoru thadavaiyum vera vera aalu ku. Kadaisi tea eppavume Main Gate ku. Aaradhukku munnaadi kudu, sindhaama po!',
  },
  reward: { coins: 25, paidPerDay: 3 },
  spec: TEA_RUN_ROUTES,
});

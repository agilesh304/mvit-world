import type { TrafficKind } from '../ride/rideRules';

/**
 * The road out of the campus is long, and working out where everything along it stands takes a phone a good while. Done in one go it was a stop of half a
 * second (at the Main Gate, the moment the scooter or the auto came within reach). So it is fetched and set up piece by piece, each in a moment the picture
 * can spare, and only for somebody who rides, or walks on towards the arch
 */
const spare = (): Promise<void> => new Promise((done) => {
  if (window.requestIdleCallback) window.requestIdleCallback(() => done(), { timeout: 300 });
  else window.setTimeout(done, 50);
});
type Step = () => unknown;
const KINDS: readonly TrafficKind[] = ['scooter', 'auto', 'car', 'bus', 'bike', 'cycle', 'lorry'];

let ready: Promise<typeof import('./HighwayLayer')> | null = null;
/** `rich`: Full detail's, as the layer itself is asked for */
export function loadHighway(rich = true): Promise<typeof import('./HighwayLayer')> {
  ready ??= (async () => {
    const steps: Step[] = [
      () => import('./route'),
      () => import('./town'),
      () => import('./roadside'),
      () => import('./prints'),
      () => import('../ride/trafficMesh').then((m) => {
        for (const kind of KINDS) steps.push(() => m.trafficGeometry(kind));
      }),
      () => import('./roadMesh').then((m) => {
        steps.push(() => m.readyLink(rich));
      }),
    ];
    for (let i = 0; i < steps.length; i++) {
      await steps[i]();
      await spare();
    }
    return import('./HighwayLayer');
  })().catch((e: unknown) => {
    ready = null;
    throw e;
  });
  return ready;
}

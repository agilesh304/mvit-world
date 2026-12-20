import { PLAYER_REST_HEIGHT } from '../core/characters/AvatarKit';
import { livePlayer } from '../core/controller/livePlayer';
import { campusEvents, crowd } from '../core/presence/campusNet';
import { OFFER, YES, packPose, readCard, type PoseRow } from '../core/presence/crowd';
import { liveBody, playerAct } from '../core/presence/flair';

/**
 * `?mate=<name>` (films and shots, with `solo=1`): a friend on the campus channel, played on this page alone, with no network. The friend is a
 * live player in the crowd like any other, so the moves made together run through the real code (presence/greet.ts, LiveLayer): only the
 * other device is made up. Cues, for `?cine=1` films to fire at exact frames:
 * - `mate-in`: walks up from ahead of the player and stops facing them, a handshake's distance off;
 * - `mate-wave`: waves;
 * - `mate-shake`: holds a handshake out (the film presses Y to meet it);
 * - `mate-selfie`: asks for a selfie together (Y again): once met, the phone comes up on its stick, and it clicks a moment later;
 * - `mate-race`: runs at the player's far shoulder (to the body's left), from a little behind to a little ahead over five seconds.
 * The friend comes from where the player's body faces when `mate-in` fires.
 */
export const MATE_ID = 'film-mate';
const WALK = 1.35;
const START = 6.5;
const STOP = 1.5;

export function stageMate(name: string, cues: Record<string, () => void>): void {
  const card = readCard({ name, dept: 'CSE', colour: '#c0392b', style: 'boy', skin: 0, wear: 0 });
  const state = {
    on: false,
    x: 0,
    z: 0,
    goal: null as { x: number; z: number } | null,
    face: 0,
    snap: null as { pose: number; stick: boolean; shots: number } | null,
    selfieAsked: false,
    clickAt: 0,
    race: 0,
  };
  const row = (): PoseRow => packPose(state.x, livePlayer.y - PLAYER_REST_HEIGHT, state.z, state.face, false, false, state.snap);
  const faceThePlayer = () => {
    state.face = Math.atan2(livePlayer.x - state.x, livePlayer.z - state.z);
  };
  const tick = () => {
    if (!state.on) return;
    // the crowd is cleared when the channel is left (a change of profile or wear): the friend comes straight back
    if (!crowd.people.has(MATE_ID)) crowd.roster([{ id: MATE_ID, card }]);
    if (state.race) {
      const k = Math.min(1, (performance.now() - state.race) / 5000);
      const yaw = liveBody.yaw;
      const lead = -1.6 + 3.0 * k * k * (3 - 2 * k);
      state.x = livePlayer.x + Math.sin(yaw) * lead + Math.cos(yaw) * 1.5;
      state.z = livePlayer.z + Math.cos(yaw) * lead - Math.sin(yaw) * 1.5;
      state.face = yaw;
    } else if (state.goal) {
      const dx = state.goal.x - state.x;
      const dz = state.goal.z - state.z;
      const d = Math.hypot(dx, dz);
      const step = WALK * 0.1;
      if (d <= step) {
        state.x = state.goal.x;
        state.z = state.goal.z;
        state.goal = null;
        faceThePlayer();
      } else {
        state.x += (dx / d) * step;
        state.z += (dz / d) * step;
        state.face = Math.atan2(dx, dz);
      }
    }
    // the selfie: once this player has met the invite, the phone comes up on the stick; it clicks a moment later
    if (state.selfieAsked && !state.snap && playerAct.act === YES.selfie) {
      state.snap = { pose: 0, stick: true, shots: 0 };
      state.clickAt = performance.now() + 1800;
    }
    if (state.snap && state.clickAt && performance.now() > state.clickAt) {
      state.snap = { ...state.snap, shots: 1 };
      state.clickAt = 0;
    }
    crowd.place(MATE_ID, row());
  };
  window.setInterval(tick, 100);

  const say = (act: number) => {
    const p = crowd.act(MATE_ID, act);
    if (p) campusEvents.acted(p, act);
  };
  cues['mate-in'] = () => {
    const fx = Math.sin(liveBody.yaw);
    const fz = Math.cos(liveBody.yaw);
    const side = 0.9;
    state.x = livePlayer.x + fx * START - fz * side;
    state.z = livePlayer.z + fz * START + fx * side;
    state.goal = { x: livePlayer.x + fx * STOP, z: livePlayer.z + fz * STOP };
    state.face = Math.atan2(state.goal.x - state.x, state.goal.z - state.z);
    state.on = true;
    crowd.roster([{ id: MATE_ID, card }]);
    crowd.place(MATE_ID, row());
  };
  cues['mate-wave'] = () => {
    const p = crowd.wave(MATE_ID);
    if (p) campusEvents.wavedAt(p);
  };
  cues['mate-shake'] = () => say(OFFER.shake);
  cues['mate-race'] = () => {
    state.race = performance.now();
    state.on = true;
    crowd.roster([{ id: MATE_ID, card }]);
  };
  cues['mate-selfie'] = () => {
    state.selfieAsked = true;
    say(OFFER.selfie);
  };
}

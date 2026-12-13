import * as THREE from 'three';
import { PLAYER_SPAWN } from '../world/layout';

/**
 * Where the player's body is drawn, every frame (Player.tsx writes it). For things that ride along with the player, such as Kutty on the way
 * back to Prof. Bora; the 10 Hz playerPosRef would make them stutter. y is the middle of the body, about 0.9 above the feet
 */
export const livePlayer = new THREE.Vector3(...PLAYER_SPAWN.position);

/** The player's own view this frame (Player.tsx writes it): 1 = out of the eyes. The avatar shows a held snack in the corner then */
export const liveView = { eyes: 0 };

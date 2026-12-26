import * as THREE from 'three';

/** A fixed framing that borrows the camera from the player, such as a bench seen from above */
export interface CameraShot {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  fov: number;
  /** The player is part of the picture, such as someone on a bench. Otherwise they are out of sight while the shot is on */
  showsPlayer?: boolean;
  /** Jump to this framing instead of gliding to it (a cut in a cut-scene, best under a fade) */
  cut?: boolean;
  /** No glide at all, in or within the shot: fully on from its first frame (the trailer's cameras, `teaser/cine.ts`) */
  snap?: boolean;
}

/**
 * Set `current` to glide the camera into a shot, and to null to glide back into whichever view the player had. Player.tsx keeps working out
 * that view underneath, so there is always somewhere to return to. `shake` is in world units and dies away by itself. `cutOut`, set with
 * `current = null`, gives the view back at once instead (a scene of its own leaving behind its curtain: no glide through the walls).
 * `film`: the recorder's own lens (`?cine=1`, `teaser/cine.ts`), before whatever a bench or the classroom asks for
 */
export const cameraShot: { current: CameraShot | null; shake: number; cutOut: boolean; film: CameraShot | null } = { current: null, shake: 0, cutOut: false, film: null };

export const SHOT_SECONDS = 1.15;

export class ShotBlend {
  /** 0 = the player's own view, 1 = the shot */
  private t = 0;
  private readonly last: CameraShot = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), fov: 46 };
  private time = 0;

  /** Keeps its answer while the camera is on its way back from a shot */
  get showsPlayer(): boolean {
    return this.t > 0 && this.last.showsPlayer === true;
  }

  get amount(): number {
    return this.t * this.t * (3 - 2 * this.t);
  }

  /** Moves `camera` from the player's view towards the shot. Changes nothing when no shot is on */
  apply(camera: THREE.PerspectiveCamera, dt: number): void {
    const shot = cameraShot.film ?? cameraShot.current;
    if (!shot && cameraShot.cutOut) this.t = 0;
    cameraShot.cutOut = false;
    if (shot && shot.position.toArray().every(Number.isFinite) && Number.isFinite(shot.fov)) {
      // a shot that changes while it is on (a phone that turns) is followed, not jumped to
      const k = this.t === 0 || shot.cut ? 1 : 1 - Math.exp(-5.5 * dt);
      this.last.position.lerp(shot.position, k);
      this.last.quaternion.slerp(shot.quaternion, k);
      this.last.fov += (shot.fov - this.last.fov) * k;
      this.last.showsPlayer = shot.showsPlayer;
    }
    this.t = shot?.snap ? 1 : Math.min(1, Math.max(0, this.t + ((shot ? 1 : -1) * (Number.isFinite(dt) ? dt : 0)) / SHOT_SECONDS));
    if (this.t === 0) {
      cameraShot.shake = 0;
      return;
    }
    const k = this.amount;
    camera.position.lerp(this.last.position, k);
    camera.position.y += Math.sin(this.t * Math.PI) * 0.35; // a shallow arc reads as a glide, a straight line as a zoom
    camera.quaternion.slerp(this.last.quaternion, k);
    if (cameraShot.shake > 1e-4) {
      this.time += dt;
      camera.position.x += Math.sin(this.time * 71) * cameraShot.shake;
      camera.position.y += Math.sin(this.time * 93 + 1) * cameraShot.shake;
      cameraShot.shake *= Math.exp(-9 * dt);
    }
    camera.fov += (this.last.fov - camera.fov) * k;
    camera.near = 0.12;
    camera.updateProjectionMatrix();
  }
}

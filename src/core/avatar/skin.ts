import * as THREE from 'three';
import { sharedUniforms } from '../world/materials';
import { registerRepaint } from '../world/textures';
import { PHONE, RECT, bodyKey, buildBody, heroForearm, type BodyRequest } from './body';
import { CELL_GAP, EYE_BAND, MOUTH_PATCH, lumaOf, paintAvatar, paintKey, type PaintRequest } from './paint';
import { ATLAS } from './sculpt';

/** What the shader is told about one avatar, frame by frame */
export interface HeroUniforms {
  /** 1 solid .. 0 gone (screen-door: the camera is too close) */
  uFade: { value: number };
  /** a jersey over the shirt's own colour, and how much of it; `uShirtLuma` is the brightness of the cloth it was painted in */
  uShirt: { value: THREE.Color };
  uTint: { value: number };
  uShirtLuma: { value: number };
  /** which of the painted moods the face shows (paint.ts EYES, MOUTH) */
  uEyes: { value: number };
  uMouth: { value: number };
  /** a lamp's warmth after dark on top of the night's (the gazebo's lamp, vipCorner.ts `loungeWarmth`); 0 elsewhere */
  uWarm: { value: number };
  /** Selfie Mode's phone in the hand (1) or folded away (0), on the stick (1), and the shutter's flash (0..1, fading) */
  uPhone: { value: number };
  uStick: { value: number };
  uShutter: { value: number };
  uStickReach: { value: THREE.Vector3 };
  /** the customizer's own light: 1 lights the avatar like a portrait, whatever the hour on the campus */
  uStudio: { value: number };
}
export type HeroMaterial = THREE.MeshLambertMaterial & { userData: { hero: HeroUniforms } };

const px = (n: number) => (n / ATLAS).toFixed(6);
let stickReach: THREE.Vector3 | null = null;

/**
 * One material per avatar (its own texture, face, fade and jersey), one program for all of them: Lambert with the campus's rim and night
 * warmth. A blink or a grin moves the lookup of the eyes' band or the mouth's patch to another painted cell.
 */
export function createHeroMaterial(map: THREE.Texture | null): HeroMaterial {
  const u: HeroUniforms = {
    uFade: { value: 1 },
    uShirt: { value: new THREE.Color('#7fb9c6') },
    uTint: { value: 0 },
    uShirtLuma: { value: 0.3 },
    uEyes: { value: 0 },
    uMouth: { value: 0 },
    uWarm: { value: 0 },
    uPhone: { value: 0 },
    uStick: { value: 0 },
    uShutter: { value: 0 },
    uStickReach: { value: (stickReach ??= heroForearm().multiplyScalar(PHONE.stick)) },
    uStudio: { value: 0 },
  };
  const m = new THREE.MeshLambertMaterial({ map, vertexColors: true, side: THREE.DoubleSide });
  m.name = 'hero';
  m.userData.hero = u;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sharedUniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float partKind;\nuniform float uPhone;\nuniform float uStick;\nuniform vec3 uStickReach;\nvarying float vPartKind;`)
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = vec3(position);
        vPartKind = partKind;
        // the phone and its stick fold to one point inside the head unless a selfie is on; on the stick, the phone rides out to its end
        if (partKind > 8.5) {
          if (uPhone * (partKind > 10.5 && partKind < 11.5 ? uStick : 1.0) < 0.5) transformed = vec3(0.0, 1.38, 0.0);
          else if (partKind < 10.5 || partKind > 11.5) transformed += uStickReach * uStick;
        }`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying float vPartKind;\nuniform float uFade;\nuniform vec3 uShirt;\nuniform float uTint;\nuniform float uShirtLuma;\nuniform float uEyes;\nuniform float uMouth;\nuniform float uWarm;\nuniform float uShutter;\nuniform float uStudio;\nuniform float uNight;\nuniform vec3 uSkyLight;
        /** in atlas pixels, y down: the same place in the \`mood\`th cell when \`at\` is on the patch (paint.ts lays the cells out two by two).
         *  The patch's last pixels stay the head's own (they are the same picture): the filter would mix in the cell next door */
        vec2 moodCell(vec2 at, vec4 patchRect, vec2 cells, float mood) {
          vec2 q = at - patchRect.xy;
          if (mood < 0.5 || q.x < 6.0 || q.y < 4.0 || q.x > patchRect.z - 6.0 || q.y > patchRect.w - 4.0) return at;
          float i = floor(mood + 0.5) - 1.0;
          float row = floor(i * 0.5 + 0.01);
          return cells + q + vec2((i - row * 2.0) * patchRect.z, row * (patchRect.w + ${CELL_GAP.toFixed(1)}));
        }`
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        // screen-door fade, as the avatars: no sorting, no blending
        if (uFade < 0.99 && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) >= uFade) discard;`
      )
      .replace(
        '#include <map_fragment>',
        `{
          vec2 at = vec2(vMapUv.x, 1.0 - vMapUv.y) * ${ATLAS.toFixed(1)};
          vec2 shown = moodCell(at, vec4(${[EYE_BAND.x, EYE_BAND.y, EYE_BAND.w, EYE_BAND.h].map((n) => n.toFixed(1)).join(', ')}), vec2(${RECT.eyes.x.toFixed(1)}, ${RECT.eyes.y.toFixed(1)}), uEyes);
          shown = moodCell(shown, vec4(${[MOUTH_PATCH.x, MOUTH_PATCH.y, MOUTH_PATCH.w, MOUTH_PATCH.h].map((n) => n.toFixed(1)).join(', ')}), vec2(${RECT.mouth.x.toFixed(1)}, ${RECT.mouth.y.toFixed(1)}), uMouth);
          // the footprint is the head's own: a cell's edge is no seam
          vec4 painted = textureGrad(map, vec2(shown.x, ${ATLAS.toFixed(1)} - shown.y) * ${px(1)}, dFdx(vMapUv), dFdy(vMapUv));
          float cloth = step(0.5, vPartKind) * step(vPartKind, 1.5);
          float luma = dot(painted.rgb, vec3(0.2126, 0.7152, 0.0722));
          painted.rgb = mix(painted.rgb, uShirt * clamp(luma / uShirtLuma, 0.25, 1.35), cloth * uTint);
          diffuseColor *= painted;
        }`
      )
      .replace('#include <color_fragment>', `#include <color_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb *= 0.45;`)
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float rim = pow(1.0 - clamp(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0.0, 1.0), 3.0);
        totalEmissiveRadiance += diffuseColor.rgb * uSkyLight * (0.06 + 0.26 * rim);
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.7, 0.42) * uNight * (0.16 + uWarm);
        // the phone's screen glows; the shutter flashes it white, and the flash on its back
        if (vPartKind > 9.5 && vPartKind < 10.5) totalEmissiveRadiance += vec3(0.22, 0.4, 0.7) * 0.55 + vec3(1.0, 0.98, 0.94) * uShutter * 2.6;
        if (vPartKind > 11.5) totalEmissiveRadiance += vec3(1.0, 0.97, 0.9) * (0.08 + uShutter * 4.0);`
      )
      .replace(
        '#include <opaque_fragment>',
        `if (uStudio > 0.0) {
          // the customizer: a warm key from the upper left, a cool fill, light from the floor and a rim behind, all in the camera's own frame
          vec3 n = normalize(vNormal) * faceDirection;
          float key = max(0.0, dot(n, normalize(vec3(-0.45, 0.55, 0.72))) * 0.82 + 0.18);
          float fill = max(0.0, dot(n, normalize(vec3(0.75, 0.1, 0.5))));
          float back = pow(1.0 - clamp(dot(n, normalize(vViewPosition)), 0.0, 1.0), 2.6);
          vec3 light = vec3(0.35, 0.35, 0.4) + vec3(1.02, 0.95, 0.86) * key * 0.66 + vec3(0.55, 0.68, 0.95) * fill * 0.22 + vec3(0.32, 0.27, 0.22) * max(0.0, -n.y) * 0.35;
          outgoingLight = mix(outgoingLight, diffuseColor.rgb * (light + vec3(0.75, 0.85, 1.0) * back * 0.55), uStudio);
        }
        #include <opaque_fragment>`
      );
  };
  m.customProgramCacheKey = () => 'hero-rig-2';
  return m as HeroMaterial;
}

// ---- bodies: one buffer per look, shared by whoever wears it, a few unworn ones kept for the way back
interface Body {
  geometry: THREE.BufferGeometry;
  worn: number;
  used: number;
}
const bodies = new Map<string, Body>();
const KEEP = 10;
let tick = 0;
export function takeBody(q: BodyRequest): { key: string; geometry: THREE.BufferGeometry } {
  const key = bodyKey(q);
  let b = bodies.get(key);
  if (!b) {
    b = { geometry: buildBody(q), worn: 0, used: 0 };
    bodies.set(key, b);
  }
  b.worn++;
  b.used = ++tick;
  return { key, geometry: b.geometry };
}
export function dropBody(key: string): void {
  const b = bodies.get(key);
  if (!b) return;
  b.worn = Math.max(0, b.worn - 1);
  const idle = [...bodies].filter(([, x]) => x.worn === 0).sort((p, q) => p[1].used - q[1].used);
  for (const [k, x] of idle.slice(0, Math.max(0, idle.length - KEEP))) {
    x.geometry.dispose();
    bodies.delete(k);
  }
}
/** How many bodies are in memory (verify) */
export const bodyCount = (): number => bodies.size;

/** One avatar's own texture: painted when its look changes, and again when the tab comes back to a purged canvas */
export class AvatarPaint {
  readonly texture: THREE.CanvasTexture;
  private readonly canvas: HTMLCanvasElement;
  private key = '';
  private last: PaintRequest | null = null;
  private forget: (() => void) | null = null;

  constructor(private readonly size: number) {
    this.canvas = document.createElement('canvas');
    // a speck until there is somebody to paint: a pool's unused avatars cost no memory
    this.canvas.width = 2;
    this.canvas.height = 2;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.texture.name = 'avatar-paint';
  }

  /** True when it had to paint */
  wear(q: PaintRequest, u: HeroUniforms): boolean {
    const key = paintKey(q);
    if (key === this.key) return false;
    this.key = key;
    this.last = { ...q, look: { ...q.look } };
    u.uShirtLuma.value = Math.max(0.03, lumaOf(q.shirt));
    this.draw(q);
    return true;
  }

  private draw(q: PaintRequest): void {
    if (this.canvas.width !== this.size) {
      this.texture.dispose(); // its place on the GPU has the old size
      this.canvas.width = this.size;
      this.canvas.height = this.size;
    }
    this.forget ??= registerRepaint(() => this.last && this.draw(this.last));
    const g = this.canvas.getContext('2d');
    if (g) paintAvatar(g, q);
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.forget?.();
    this.forget = null;
    this.key = '';
    this.texture.dispose();
    this.canvas.width = 0;
    this.canvas.height = 0;
  }
}

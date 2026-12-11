import * as THREE from 'three';

type DrawFn = (ctx: CanvasRenderingContext2D) => void;

interface ProceduralTextureEntry {
  texture: THREE.CanvasTexture;
  canvas: HTMLCanvasElement;
  redraw: (canvas: HTMLCanvasElement) => void;
}

const textureRegistry = new Map<string, ProceduralTextureEntry>();
const dataTextures = new Set<THREE.Texture>();

/** Textures whose pixels live in a typed array (surfaces.ts). They only need a new upload after a GPU purge */
export function registerDataTexture(texture: THREE.Texture): void {
  dataTextures.add(texture);
}

/**
 * Create (once) and register a canvas texture. Every procedural texture must go through here so that
 * refreshAllProceduralTextures() can restore it after Android Chrome purges a background tab.
 */
function proceduralTexture(
  key: string,
  width: number,
  height: number,
  draw: DrawFn,
  repeatX = 1,
  repeatY = 1,
  isColor = true
): THREE.CanvasTexture {
  const cached = textureRegistry.get(key);
  if (cached) return cached.texture;

  const redraw = (target: HTMLCanvasElement) => {
    // Assigning the size clears the pixels and resets all 2D state, so a redraw matches the first draw
    target.width = width;
    target.height = height;
    // willReadFrequently keeps the canvas in CPU memory, where a GPU purge cannot blank it
    const ctx = target.getContext('2d', { willReadFrequently: true });
    if (ctx) draw(ctx);
  };

  const canvas = document.createElement('canvas');
  redraw(canvas);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.anisotropy = 4;
  texture.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  textureRegistry.set(key, { texture, canvas, redraw });
  return texture;
}

/** Redraw every canvas and queue a GPU re-upload of every procedural texture (tab resume / WebGL context restore) */
export function refreshAllProceduralTextures(): void {
  for (const { texture, canvas, redraw } of textureRegistry.values()) {
    redraw(canvas);
    texture.needsUpdate = true;
  }
  for (const texture of dataTextures) texture.needsUpdate = true;
}

/** Stacked-stone gate sign: brushed-steel lettering on a transparent plate, laid over the 3D slate wall */
export function getSignLetteringTexture(): THREE.CanvasTexture {
  const draw: DrawFn = (ctx) => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // System fonts only: a web font may still be loading when this first draws
    const lines: Array<[string, string, number]> = [
      ['600 84px "Segoe UI", Roboto, sans-serif', 'MANAKULA VINAYAGAR', 82],
      ['600 72px "Segoe UI", Roboto, sans-serif', 'INSTITUTE OF TECHNOLOGY', 180],
    ];
    for (const [font, text, y] of lines) {
      ctx.font = font;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
      ctx.fillText(text, 516, y + 5, 984);
      const grad = ctx.createLinearGradient(0, y - 40, 0, y + 40);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.5, '#cfd6de');
      grad.addColorStop(1, '#98a2ad');
      ctx.fillStyle = grad;
      ctx.fillText(text, 512, y, 984);
    }
  };
  return proceduralTexture('gate-sign-lettering', 1024, 256, draw);
}

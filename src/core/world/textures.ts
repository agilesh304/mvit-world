import * as THREE from 'three';

type DrawFn = (ctx: CanvasRenderingContext2D) => void;

interface ProceduralTextureEntry {
  texture: THREE.CanvasTexture;
  canvas: HTMLCanvasElement;
  redraw: (canvas: HTMLCanvasElement) => void;
}

const textureRegistry = new Map<string, ProceduralTextureEntry>();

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

/** Redraw every procedural canvas and queue its GPU re-upload (tab resume / WebGL context restore) */
export function refreshAllProceduralTextures(): void {
  for (const { texture, canvas, redraw } of textureRegistry.values()) {
    redraw(canvas);
    texture.needsUpdate = true;
  }
}

function hash2d(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

/** Soft tropical sage-meadow mottled grass texture */
export function getGrassNoiseTexture(): THREE.CanvasTexture {
  const key = 'grass-noise';
  const size = 512;
  const draw: DrawFn = (ctx) => {
    ctx.fillStyle = '#79a358';
    ctx.fillRect(0, 0, size, size);

    const cell = 16;
    for (let y = 0; y < size; y += cell) {
      for (let x = 0; x < size; x += cell) {
        const n = hash2d(x * 0.13, y * 0.13);
        const l = 47 + Math.floor(n * 8);
        const s = 32 + Math.floor(n * 6);
        ctx.fillStyle = `hsla(95, ${s}%, ${l}%, 0.24)`;
        ctx.fillRect(x, y, cell, cell);
      }
    }

    for (let i = 0; i < 420; i++) {
      const rx = hash2d(i, 1.3) * size;
      const ry = hash2d(i, 7.9) * size;
      const r = 6 + hash2d(i, 3.7) * 18;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(130, 174, 88, 0.12)' : 'rgba(84, 126, 62, 0.12)';
      ctx.beginPath();
      ctx.arc(rx, ry, r, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  return proceduralTexture(key, size, size, draw, 42, 42, true);
}

/** Sun-bleached warm tarmac texture with subtle aggregate grain */
export function getAsphaltTexture(): THREE.CanvasTexture {
  const key = 'asphalt-grain';
  const size = 512;
  const draw: DrawFn = (ctx) => {
    ctx.fillStyle = '#42474f';
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 3200; i++) {
      const x = hash2d(i, 2.1) * size;
      const y = hash2d(i, 5.4) * size;
      const bright = hash2d(i, 9.8) > 0.5;
      ctx.fillStyle = bright ? 'rgba(220, 218, 210, 0.09)' : 'rgba(34, 37, 42, 0.12)';
      ctx.fillRect(x, y, 2, 2);
    }
  };

  return proceduralTexture(key, size, size, draw, 3, 18, true);
}

/** High-density slim photovoltaic solar strip with 16x6 cells & crisp 6px anodized aluminum frame */
export function getSolarBankTexture(): THREE.CanvasTexture {
  const key = 'solar-strip-v2';
  const size = 512;
  const draw: DrawFn = (ctx) => {
    ctx.fillStyle = '#d0d7de';
    ctx.fillRect(0, 0, size, size);

    const pad = 6;
    ctx.fillStyle = '#1b3556';
    ctx.fillRect(pad, pad, size - pad * 2, size - pad * 2);

    const cols = 16;
    const rows = 6;
    const innerW = size - pad * 2;
    const innerH = size - pad * 2;
    const cw = innerW / cols;
    const ch = innerH / rows;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cx = pad + c * cw;
        const cy = pad + r * ch;
        ctx.fillStyle = hash2d(c, r) > 0.5 ? '#1e3c61' : '#172e4c';
        ctx.fillRect(cx + 1.5, cy + 1.5, cw - 3, ch - 3);
      }
    }

    ctx.strokeStyle = 'rgba(220, 236, 250, 0.55)';
    ctx.lineWidth = 2;
    for (let c = 1; c < cols; c++) {
      const x = pad + c * cw;
      ctx.beginPath();
      ctx.moveTo(x, pad);
      ctx.lineTo(x, size - pad);
      ctx.stroke();
    }
    for (let r = 1; r < rows; r++) {
      const y = pad + r * ch;
      ctx.beginPath();
      ctx.moveTo(pad, y);
      ctx.lineTo(size - pad, y);
      ctx.stroke();
    }

    ctx.strokeStyle = '#d0d7de';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, size - 6, size - 6);
  };

  return proceduralTexture(key, size, size, draw, 1, 1, true);
}

/** Warm sun-washed clay tile grid for Main Block recessed terracotta roof terraces */
export function getTerracottaRoofTexture(): THREE.CanvasTexture {
  const key = 'terracotta-roof-v1';
  const size = 512;
  const draw: DrawFn = (ctx) => {
    ctx.fillStyle = '#cb8e6c';
    ctx.fillRect(0, 0, size, size);

    const tiles = 8;
    const step = size / tiles;
    const tones = ['#cb8e6c', '#bf805e', '#d49a79', '#c68766'];

    for (let r = 0; r < tiles; r++) {
      for (let c = 0; c < tiles; c++) {
        const n = Math.floor(hash2d(c * 3.1 + r, r * 7.3) * tones.length);
        ctx.fillStyle = tones[n];
        ctx.fillRect(c * step + 1.5, r * step + 1.5, step - 3, step - 3);
        ctx.strokeStyle = 'rgba(168, 109, 79, 0.45)';
        ctx.lineWidth = 2;
        ctx.strokeRect(c * step + 1, r * step + 1, step - 2, step - 2);
      }
    }
  };

  return proceduralTexture(key, size, size, draw, 3, 2, true);
}

/** Warm sunlit sandstone-terracotta interlocking brick for APJ Space plaza */
export function getApjPlazaTexture(): THREE.CanvasTexture {
  const key = 'apj-plaza-sandstone';
  const size = 512;
  const draw: DrawFn = (ctx) => {
    ctx.fillStyle = '#d4a382';
    ctx.fillRect(0, 0, size, size);

    const rows = 10;
    const cols = 5;
    const rowH = size / rows;
    const colW = size / cols;

    for (let r = 0; r < rows; r++) {
      const offset = r % 2 === 0 ? 0 : colW * 0.5;
      for (let c = -1; c <= cols; c++) {
        const x = c * colW + offset;
        const y = r * rowH;
        const n = hash2d(c * 4.7 + r, r * 9.1);
        const red = 205 + Math.floor(n * 18);
        const green = 156 + Math.floor(n * 16);
        const blue = 122 + Math.floor(n * 14);
        ctx.fillStyle = `rgb(${red}, ${green}, ${blue})`;
        ctx.fillRect(x + 2, y + 2, colW - 4, rowH - 4);

        ctx.strokeStyle = 'rgba(232, 218, 200, 0.45)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, colW - 2, rowH - 2);
      }
    }
  };

  return proceduralTexture(key, size, size, draw, 0.18, 0.18, true);
}

/** 1024x1024 High-Contrast Radial Interlocking Brick Disc (18 staggered rings + #dcd8cf coping) */
export function getCourtyardRadialPaverTexture(): THREE.CanvasTexture {
  const key = 'courtyard-radial-paver-v3';
  const size = 1024;
  const draw: DrawFn = (ctx) => {
    const cx = size / 2;
    const cy = size / 2;
    const maxR = size * 0.496;

    ctx.fillStyle = '#dcd8cf';
    ctx.fillRect(0, 0, size, size);

    // Outer light-grey concrete coping ring (#dcd8cf)
    ctx.fillStyle = '#dcd8cf';
    ctx.beginPath();
    ctx.arc(cx, cy, maxR, 0, Math.PI * 2);
    ctx.fill();

    const innerEdgeR = maxR * 0.952;
    const ringCount = 18;
    const innerStartR = maxR * 0.46;
    const ringStep = (innerEdgeR - innerStartR) / ringCount;
    const tones = ['#d69e70', '#c48558', '#deb085', '#b87b50'];

    for (let rIdx = ringCount - 1; rIdx >= 0; rIdx--) {
      const r0 = innerStartR + rIdx * ringStep;
      const r1 = r0 + ringStep;
      const rMid = (r0 + r1) / 2;
      const circ = 2 * Math.PI * rMid;
      const bricks = Math.max(24, Math.round(circ / 24));
      const dAng = (Math.PI * 2) / bricks;
      const stagger = (rIdx % 2) * (dAng * 0.5);

      // Subtle stone accent band every 6th ring
      const isStoneAccent = rIdx === 5 || rIdx === 12;

      for (let b = 0; b < bricks; b++) {
        const a0 = b * dAng + stagger;
        const a1 = a0 + dAng;
        const n = Math.floor(hash2d(b * 3.7 + rIdx, rIdx * 5.3) * tones.length);
        ctx.fillStyle = isStoneAccent ? '#d6c6ad' : tones[n];
        ctx.beginPath();
        ctx.arc(cx, cy, r1, a0, a1);
        ctx.arc(cx, cy, r0, a1, a0, true);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#7c5236';
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
    }

    // Crisp outer mortar border inside coping
    ctx.strokeStyle = '#7c5236';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, innerEdgeR, 0, Math.PI * 2);
    ctx.stroke();
  };

  return proceduralTexture(key, size, size, draw, 1, 1, true);
}

/** Reflective coastal blue-grey glass with slim #c8cdd2 4x2 aluminum mullion grid */
export function getWindowMullionTexture(): THREE.CanvasTexture {
  const key = 'window-mullion-v2';
  const draw: DrawFn = (ctx) => {
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, '#35536c');
    grad.addColorStop(1, '#4c6d87');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 128);

    // Subtle dark interior recess shadow along top edge
    ctx.fillStyle = 'rgba(18, 28, 38, 0.42)';
    ctx.fillRect(0, 0, 256, 14);

    // Slim #c8cdd2 4x2 aluminum mullion grid
    ctx.strokeStyle = '#c8cdd2';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 252, 124);
    ctx.lineWidth = 3;
    for (const x of [64, 128, 192]) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 128);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(0, 64);
    ctx.lineTo(256, 64);
    ctx.stroke();
  };

  return proceduralTexture(key, 256, 128, draw, 1, 1, true);
}

/** Vertical ribbed corrugated off-white sheet + linear bumpMap for MVIT Auditorium barrel roof */
export function getCorrugatedRoofMaps(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const ribs = 16;
  const drawRibs =
    (valley: string, crest: string): DrawFn =>
    (ctx) => {
      const rw = size / ribs;
      for (let i = 0; i < ribs; i++) {
        const x = i * rw;
        const grad = ctx.createLinearGradient(x, 0, x + rw, 0);
        grad.addColorStop(0, valley);
        grad.addColorStop(0.5, crest);
        grad.addColorStop(1, valley);
        ctx.fillStyle = grad;
        ctx.fillRect(x, 0, rw, size);
      }
    };

  return {
    map: proceduralTexture('corrugated-roof-map', size, size, drawRibs('#d8d4ca', '#f4f1ea'), 2, 4, true),
    bumpMap: proceduralTexture('corrugated-roof-bump', size, size, drawRibs('#555555', '#f0f0f0'), 2, 4, false),
  };
}

/** Matte architectural concrete with crisp vertical & horizontal panel-joint seam lines for Gate */
export function getGateConcreteTexture(): THREE.CanvasTexture {
  const key = 'gate-concrete-seams';
  const size = 512;
  const draw: DrawFn = (ctx) => {
    ctx.fillStyle = '#8e949c';
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(72, 78, 86, 0.55)';
    ctx.lineWidth = 3;
    for (let i = 1; i < 4; i++) {
      const p = (size / 4) * i;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }
  };

  return proceduralTexture(key, size, size, draw, 2, 2, true);
}

/** Metallic grey-slate underside ceiling with subtle dark purlin/rafter lines for Auditorium soffit */
export function getSoffitRafterTexture(): THREE.CanvasTexture {
  const key = 'soffit-rafters-v1';
  const size = 256;
  const draw: DrawFn = (ctx) => {
    ctx.fillStyle = '#565e6b';
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = '#333a45';
    ctx.lineWidth = 4;
    for (let i = 0; i < 8; i++) {
      const y = (size / 8) * i + 8;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      const x = (size / 4) * i + 16;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, size);
      ctx.stroke();
    }
  };

  return proceduralTexture(key, size, size, draw, 4, 2, true);
}

/** Rear Left-Wing Parking Lot asphalt + painted off-white stall lines with wide central driving aisle */
export function getParkingLotTexture(): THREE.CanvasTexture {
  const key = 'parking-lot-stalls-v2';
  const size = 512;
  const draw: DrawFn = (ctx) => {
    ctx.fillStyle = '#4a4f58';
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 1400; i++) {
      const x = hash2d(i, 1.9) * size;
      const y = hash2d(i, 6.2) * size;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(220,220,220,0.05)' : 'rgba(20,22,26,0.08)';
      ctx.fillRect(x, y, 2, 2);
    }

    ctx.strokeStyle = '#eae7df';
    ctx.lineWidth = 4;

    // Left & Right facing stall rows leaving a wide unobstructed central driving aisle (x: 164..348)
    const stalls = 5;
    const stepY = (size - 48) / stalls;
    for (let i = 0; i <= stalls; i++) {
      const y = 24 + i * stepY;
      // Left row stalls
      ctx.beginPath();
      ctx.moveTo(14, y);
      ctx.lineTo(164, y);
      ctx.stroke();
      // Right row stalls
      ctx.beginPath();
      ctx.moveTo(size - 164, y);
      ctx.lineTo(size - 14, y);
      ctx.stroke();
    }
  };

  return proceduralTexture(key, size, size, draw, 1, 1, true);
}

/** Soft dark ambient-occlusion contact-shadow strip/disc texture (0 post-processing cost) */
export function getContactAoTexture(): THREE.CanvasTexture {
  const key = 'contact-ao-strip';
  const size = 128;
  const draw: DrawFn = (ctx) => {
    const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.5);
    grad.addColorStop(0, 'rgba(22, 18, 15, 0.42)');
    grad.addColorStop(0.55, 'rgba(22, 18, 15, 0.20)');
    grad.addColorStop(1, 'rgba(22, 18, 15, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  };

  return proceduralTexture(key, size, size, draw, 1, 1, true);
}

/** Backdrop facade window-grid CanvasTexture for Hostels & SMVMCH (0 extra draw calls) */
export function getBackdropFacadeTexture(
  variant: 'hostel' | 'smvmch'
): THREE.CanvasTexture {
  const key = `backdrop-${variant}`;
  const size = 512;
  const draw: DrawFn = (ctx) => {
    ctx.fillStyle = variant === 'hostel' ? '#d4cbb8' : '#d9ccb2';
    ctx.fillRect(0, 0, size, size);

    const floors = variant === 'hostel' ? 3 : 4;
    const cols = 8;
    const floorH = size / floors;
    const colW = size / cols;

    for (let f = 0; f < floors; f++) {
      const bandY = f * floorH;
      // Subtle sunshade ledge shadow line
      ctx.fillStyle = 'rgba(90, 82, 70, 0.16)';
      ctx.fillRect(0, bandY + floorH * 0.2, size, 6);

      for (let c = 0; c < cols; c++) {
        const wx = c * colW + colW * 0.18;
        const wy = bandY + floorH * 0.28;
        const ww = colW * 0.64;
        const wh = floorH * 0.44;
        ctx.fillStyle = '#3c5163';
        ctx.fillRect(wx, wy, ww, wh);
        ctx.strokeStyle = '#ebe5d8';
        ctx.lineWidth = 3;
        ctx.strokeRect(wx, wy, ww, wh);
      }
    }
  };

  return proceduralTexture(key, size, size, draw, 2, 1, true);
}

/** Alternating light/dark mown stripes for the APJ lawn terraces */
export function getStripedLawnTexture(): THREE.CanvasTexture {
  const size = 256;
  const draw: DrawFn = (ctx) => {
    const stripes = 8;
    const sw = size / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#74a84f' : '#5e9140';
      ctx.fillRect(i * sw, 0, sw, size);
    }
  };
  return proceduralTexture('striped-lawn', size, size, draw);
}

/** Stacked-stone Main Gate sign wall with metallic institute lettering */
export function getStoneSignTexture(): THREE.CanvasTexture {
  const draw: DrawFn = (ctx) => {
    ctx.fillStyle = '#2a2b2e';
    ctx.fillRect(0, 0, 1024, 320);

    let n = 0;
    for (let y = 0; y < 320; y += 24) {
      let x = 0;
      while (x < 1024) {
        const w = 85 + hash2d(++n, 41.7) * 130;
        const v = 36 + Math.round(hash2d(n, 17.4) * 14);
        ctx.fillStyle = `rgb(${v}, ${v + 2}, ${v + 5})`;
        ctx.fillRect(x + 2, y + 2, w - 4, 20);
        x += w;
      }
    }

    // Generous 96px left/right margins so zero characters are ever clipped
    ctx.fillStyle = 'rgba(16, 18, 22, 0.5)';
    ctx.fillRect(96, 48, 832, 224);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.font = '700 44px "Space Grotesk", "DM Sans", sans-serif';
    ctx.fillText('MANAKULA VINAYAGAR', 514, 124, 800);
    ctx.font = '700 38px "Space Grotesk", "DM Sans", sans-serif';
    ctx.fillText('INSTITUTE OF TECHNOLOGY', 514, 186, 800);

    const grad = ctx.createLinearGradient(0, 90, 0, 220);
    grad.addColorStop(0, '#f4f6f9');
    grad.addColorStop(0.55, '#dce1e8');
    grad.addColorStop(1, '#b6bec9');
    ctx.fillStyle = grad;
    ctx.font = '700 44px "Space Grotesk", "DM Sans", sans-serif';
    ctx.fillText('MANAKULA VINAYAGAR', 512, 120, 800);
    ctx.font = '700 38px "Space Grotesk", "DM Sans", sans-serif';
    ctx.fillText('INSTITUTE OF TECHNOLOGY', 512, 182, 800);

    ctx.fillStyle = '#9e1f2c';
    ctx.fillRect(292, 228, 440, 7);
  };
  return proceduralTexture('stone-sign', 1024, 320, draw);
}

/** Soft warm streetlamp pool */
export function getLightPoolTexture(): THREE.CanvasTexture {
  const draw: DrawFn = (ctx) => {
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255, 214, 138, 0.56)');
    grad.addColorStop(0.45, 'rgba(255, 198, 108, 0.24)');
    grad.addColorStop(1, 'rgba(255, 188, 90, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  };
  return proceduralTexture('light-pool', 128, 128, draw);
}

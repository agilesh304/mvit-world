import * as THREE from 'three';

const textureCache = new Map<string, THREE.CanvasTexture>();

function makeCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  key: string,
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor: boolean
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

function hash2d(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

/** Soft tropical sage-meadow mottled grass texture */
export function getGrassNoiseTexture(): THREE.CanvasTexture {
  const key = 'grass-noise';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const size = 512;
  const [canvas, ctx] = makeCanvas(size);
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

  return finalizeTexture(key, canvas, 42, 42, true);
}

/** Sun-bleached warm tarmac texture with subtle aggregate grain */
export function getAsphaltTexture(): THREE.CanvasTexture {
  const key = 'asphalt-grain';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const size = 512;
  const [canvas, ctx] = makeCanvas(size);
  ctx.fillStyle = '#42474f';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 3200; i++) {
    const x = hash2d(i, 2.1) * size;
    const y = hash2d(i, 5.4) * size;
    const bright = hash2d(i, 9.8) > 0.5;
    ctx.fillStyle = bright ? 'rgba(220, 218, 210, 0.09)' : 'rgba(34, 37, 42, 0.12)';
    ctx.fillRect(x, y, 2, 2);
  }

  return finalizeTexture(key, canvas, 3, 18, true);
}

/** Warm sandstone courtyard pavers + matching linear bump map */
export function getSandstonePaverMaps(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const mapKey = 'sandstone-map';
  const bumpKey = 'sandstone-bump';
  if (textureCache.has(mapKey) && textureCache.has(bumpKey)) {
    return { map: textureCache.get(mapKey)!, bumpMap: textureCache.get(bumpKey)! };
  }

  const size = 512;
  const [cMap, ctxM] = makeCanvas(size);
  const [cBump, ctxB] = makeCanvas(size);

  ctxM.fillStyle = '#dcc49e';
  ctxM.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#d4d4d4';
  ctxB.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 4;
  const rowH = size / rows;
  const colW = size / cols;

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : colW * 0.5;
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset;
      const y = r * rowH;
      const n = hash2d(c + r * 11, r * 3.1);
      const tone = 212 + Math.floor(n * 16);
      ctxM.fillStyle = `rgb(${tone}, ${Math.floor(tone * 0.89)}, ${Math.floor(tone * 0.72)})`;
      ctxM.fillRect(x + 2, y + 2, colW - 4, rowH - 4);

      ctxM.strokeStyle = 'rgba(138, 114, 84, 0.36)';
      ctxM.lineWidth = 2;
      ctxM.strokeRect(x + 1, y + 1, colW - 2, rowH - 2);

      const bTone = 205 + Math.floor(n * 30);
      ctxB.fillStyle = `rgb(${bTone}, ${bTone}, ${bTone})`;
      ctxB.fillRect(x + 2, y + 2, colW - 4, rowH - 4);
      ctxB.strokeStyle = '#606060';
      ctxB.lineWidth = 3;
      ctxB.strokeRect(x + 1, y + 1, colW - 2, rowH - 2);
    }
  }

  return {
    map: finalizeTexture(mapKey, cMap, 5, 5, true),
    bumpMap: finalizeTexture(bumpKey, cBump, 5, 5, false),
  };
}

/** Sun-washed terracotta running-bond pavers for APJ Space + linear bump/roughness */
export function getTerracottaPaverMaps(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const mapKey = 'terracotta-map';
  const bumpKey = 'terracotta-bump';
  if (textureCache.has(mapKey) && textureCache.has(bumpKey)) {
    return { map: textureCache.get(mapKey)!, bumpMap: textureCache.get(bumpKey)! };
  }

  const size = 512;
  const [cMap, ctxM] = makeCanvas(size);
  const [cBump, ctxB] = makeCanvas(size);

  ctxM.fillStyle = '#c6856b';
  ctxM.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#cccccc';
  ctxB.fillRect(0, 0, size, size);

  const rows = 12;
  const cols = 6;
  const rowH = size / rows;
  const colW = size / cols;

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : colW * 0.5;
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset;
      const y = r * rowH;
      const n = hash2d(c * 7.3 + r, r * 5.7);
      const red = 188 + Math.floor(n * 22);
      const green = 124 + Math.floor(n * 18);
      const blue = 99 + Math.floor(n * 14);
      ctxM.fillStyle = `rgb(${red}, ${green}, ${blue})`;
      ctxM.fillRect(x + 2, y + 2, colW - 4, rowH - 4);

      ctxM.strokeStyle = 'rgba(222, 204, 184, 0.45)';
      ctxM.lineWidth = 2;
      ctxM.strokeRect(x + 1, y + 1, colW - 2, rowH - 2);

      const bVal = 202 + Math.floor(n * 28);
      ctxB.fillStyle = `rgb(${bVal}, ${bVal}, ${bVal})`;
      ctxB.fillRect(x + 2, y + 2, colW - 4, rowH - 4);
      ctxB.strokeStyle = '#686868';
      ctxB.lineWidth = 2.5;
      ctxB.strokeRect(x + 1, y + 1, colW - 2, rowH - 2);
    }
  }

  return {
    map: finalizeTexture(mapKey, cMap, 0.22, 0.22, true),
    bumpMap: finalizeTexture(bumpKey, cBump, 0.22, 0.22, false),
  };
}

/** High-density slim photovoltaic solar strip with 16x6 cells & crisp 6px anodized aluminum frame */
export function getSolarBankTexture(): THREE.CanvasTexture {
  const key = 'solar-strip-v2';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const size = 512;
  const [canvas, ctx] = makeCanvas(size);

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

  return finalizeTexture(key, canvas, 1, 1, true);
}

/** Warm sun-washed clay tile grid for Main Block recessed terracotta roof terraces */
export function getTerracottaRoofTexture(): THREE.CanvasTexture {
  const key = 'terracotta-roof-v1';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const size = 512;
  const [canvas, ctx] = makeCanvas(size);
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

  return finalizeTexture(key, canvas, 3, 2, true);
}

/** Warm sunlit sandstone-terracotta interlocking brick for APJ Space plaza */
export function getApjPlazaTexture(): THREE.CanvasTexture {
  const key = 'apj-plaza-sandstone';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const size = 512;
  const [canvas, ctx] = makeCanvas(size);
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

  return finalizeTexture(key, canvas, 0.18, 0.18, true);
}

/** 1024x1024 High-Contrast Radial Interlocking Brick Disc (18 staggered rings + #dcd8cf coping) */
export function getCourtyardRadialPaverTexture(): THREE.CanvasTexture {
  const key = 'courtyard-radial-paver-v3';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const size = 1024;
  const [canvas, ctx] = makeCanvas(size);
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

  return finalizeTexture(key, canvas, 1, 1, true);
}

/** Reflective coastal blue-grey glass with slim #c8cdd2 4x2 aluminum mullion grid */
export function getWindowMullionTexture(): THREE.CanvasTexture {
  const key = 'window-mullion-v2';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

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

  return finalizeTexture(key, canvas, 1, 1, true);
}

/** Vertical ribbed corrugated off-white sheet + linear bumpMap for MVIT Auditorium barrel roof */
export function getCorrugatedRoofMaps(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const mapKey = 'corrugated-roof-map';
  const bumpKey = 'corrugated-roof-bump';
  if (textureCache.has(mapKey) && textureCache.has(bumpKey)) {
    return { map: textureCache.get(mapKey)!, bumpMap: textureCache.get(bumpKey)! };
  }

  const size = 256;
  const [cMap, ctxM] = makeCanvas(size);
  const [cBump, ctxB] = makeCanvas(size);

  const ribs = 16;
  const rw = size / ribs;
  for (let i = 0; i < ribs; i++) {
    const x = i * rw;
    const gM = ctxM.createLinearGradient(x, 0, x + rw, 0);
    gM.addColorStop(0, '#d8d4ca');
    gM.addColorStop(0.5, '#f4f1ea');
    gM.addColorStop(1, '#d8d4ca');
    ctxM.fillStyle = gM;
    ctxM.fillRect(x, 0, rw, size);

    const gB = ctxB.createLinearGradient(x, 0, x + rw, 0);
    gB.addColorStop(0, '#555555');
    gB.addColorStop(0.5, '#f0f0f0');
    gB.addColorStop(1, '#555555');
    ctxB.fillStyle = gB;
    ctxB.fillRect(x, 0, rw, size);
  }

  return {
    map: finalizeTexture(mapKey, cMap, 2, 4, true),
    bumpMap: finalizeTexture(bumpKey, cBump, 2, 4, false),
  };
}

/** Matte architectural concrete with crisp vertical & horizontal panel-joint seam lines for Gate */
export function getGateConcreteTexture(): THREE.CanvasTexture {
  const key = 'gate-concrete-seams';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const size = 512;
  const [canvas, ctx] = makeCanvas(size);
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

  return finalizeTexture(key, canvas, 2, 2, true);
}

/** Metallic grey-slate underside ceiling with subtle dark purlin/rafter lines for Auditorium soffit */
export function getSoffitRafterTexture(): THREE.CanvasTexture {
  const key = 'soffit-rafters-v1';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const size = 256;
  const [canvas, ctx] = makeCanvas(size);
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

  return finalizeTexture(key, canvas, 4, 2, true);
}

/** Rear Left-Wing Parking Lot asphalt + painted off-white stall lines with wide central driving aisle */
export function getParkingLotTexture(): THREE.CanvasTexture {
  const key = 'parking-lot-stalls-v2';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const size = 512;
  const [canvas, ctx] = makeCanvas(size);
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

  // Left & Right facing stall rows leaving a wide unobstructed central driving aisle (x: 165..347)
  const stalls = 5;
  const stepY = (size - 48) / stalls;
  for (let i = 0; i <= stalls; i++) {
    const y = 24 + i * stepY;
    // Left row stalls
    ctx.beginPath();
    ctx.moveTo(14, y);
    ctx.lineTo(150, y);
    ctx.stroke();
    // Right row stalls
    ctx.beginPath();
    ctx.moveTo(size - 150, y);
    ctx.lineTo(size - 14, y);
    ctx.stroke();
  }

  return finalizeTexture(key, canvas, 1, 1, true);
}

/** Soft dark ambient-occlusion contact-shadow strip/disc texture (0 post-processing cost) */
export function getContactAoTexture(): THREE.CanvasTexture {
  const key = 'contact-ao-strip';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const size = 128;
  const [canvas, ctx] = makeCanvas(size);
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.5);
  grad.addColorStop(0, 'rgba(22, 18, 15, 0.42)');
  grad.addColorStop(0.55, 'rgba(22, 18, 15, 0.20)');
  grad.addColorStop(1, 'rgba(22, 18, 15, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  return finalizeTexture(key, canvas, 1, 1, true);
}

/** Backdrop facade window-grid CanvasTexture for Hostels & SMVMCH (0 extra draw calls) */
export function getBackdropFacadeTexture(
  variant: 'hostel' | 'smvmch'
): THREE.CanvasTexture {
  const key = `backdrop-${variant}`;
  if (textureCache.has(key)) return textureCache.get(key)!;

  const size = 512;
  const [canvas, ctx] = makeCanvas(size);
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

  return finalizeTexture(key, canvas, 2, 1, true);
}

import * as THREE from 'three';
import { proceduralTexture } from '../world/textures';
import { GeoBuilder } from '../world/geo';
import { sharedUniforms } from '../world/materials';
import { RAILS, at, heightAt, railOff } from './route';
import { SIGNS, VILLAGE_BOARD, type SignId } from './roadside';
import { BOARDS, TOWN } from './town';

/**
 * Whatever along the highway is printed or see-through, on one sheet and in one draw call for the whole road: the green boards, the round and square signs,
 * the shops' boards, the yellow railing beside the service road. The places on the boards are the map's own; how far, from the road's own numbers; a shop's
 * board says what is sold there and names nobody
 */
const SHEET = 1024;
type Rect = readonly [number, number, number, number];
const PRINT: Record<SignId, Rect> = {
  out1: [0, 0, 512, 200], out2: [512, 0, 512, 200], out3: [0, 200, 512, 200], home1: [512, 200, 512, 200], home2: [0, 400, 512, 200], village: [512, 400, 512, 128], thanks: [512, 528, 512, 72],
  left: [0, 860, 100, 100], turn: [100, 860, 100, 100], nostop: [200, 860, 100, 100], nh: [300, 860, 100, 100], slow: [400, 860, 100, 100], stop: [500, 860, 100, 100],
};
const RAILING: Rect = [0, 964, 256, 60];
const board = (i: number): Rect => [(i % 4) * 256, 604 + Math.floor(i / 4) * 64, 256, 62];
/** What the shops sell */
const TRADES: ReadonlyArray<readonly [string, string, string]> = [
  ['TEA STALL', '#b3261e', '#ffe9b0'], ['டீ கடை', '#e8b21c', '#7a1712'], ['TYRE WORKS', '#1d3f8f', '#ffffff'], ['BAKERY & SWEETS', '#7b1f52', '#ffe07a'],
  ['HARDWARE · PAINTS', '#0f6a4a', '#ffffff'], ['MOBILES', '#f3f1ea', '#c01f2e'], ['மளிகை கடை', '#1e6fae', '#fff3b8'], ['PHARMACY', '#ffffff', '#12793f'],
  ['MEALS READY', '#c4481c', '#fff6d8'], ['TWO WHEELER WORKS', '#22252b', '#f3c21d'], ['XEROX · PRINTING', '#f1c21b', '#1a2a6c'], ['TAILORS', '#4b2a83', '#ffffff'],
  ['ELECTRICALS', '#0d5c8c', '#ffe45c'], ['FURNITURE', '#5c2f16', '#ffe9c7'], ['பழக்கடை', '#2b7d33', '#fff36b'], ['STEEL · CEMENT', '#a1302a', '#ffffff'],
];
if (TRADES.length !== BOARDS) throw new Error('a board for every trade');

const FACE = '"Segoe UI", Roboto, "Noto Sans Tamil", "Nirmala UI", Arial, sans-serif';
function paint(ctx: CanvasRenderingContext2D): void {
  ctx.textBaseline = 'middle';
  const text = (t: string, x: number, y: number, px: number, wide: number, align: CanvasTextAlign = 'left', weight = 700) => {
    ctx.textAlign = align;
    ctx.font = `${weight} ${px}px ${FACE}`;
    ctx.fillText(t, x, y, wide);
  };
  const arrow = (x: number, y: number, r: number, turn: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    ctx.beginPath();
    ([[0, -r], [r * 0.72, -r * 0.18], [r * 0.24, -r * 0.18], [r * 0.24, r], [-r * 0.24, r], [-r * 0.24, -r * 0.18], [-r * 0.72, -r * 0.18]] as const).forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)));
    ctx.fill();
    ctx.restore();
  };
  const green = ([x, y, w, h]: Rect, rows: ReadonlyArray<readonly [string, string]>) => {
    ctx.fillStyle = '#0c6b45';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#f4f7f2';
    ctx.lineWidth = 5;
    ctx.strokeRect(x + 7, y + 7, w - 14, h - 14);
    ctx.fillStyle = '#f7faf5';
    const each = (h - 24) / rows.length;
    rows.forEach(([name, far], i) => {
      const at2 = y + 12 + each * (i + 0.5);
      if (far === '^') arrow(x + 44, at2, each * 0.36, 0);
      text(name, x + (far === '^' ? 80 : 26), at2, Math.min(50, each * 0.74), far && far !== '^' ? w - 170 : w - 110);
      if (far && far !== '^') text(far, x + w - 24, at2, Math.min(46, each * 0.7), 120, 'right');
    });
  };
  green(PRINT.out1, [['Madagadipet', '1 km'], ['Thirubuvanai', '2.6 km'], ['Villupuram', '^']]);
  green(PRINT.out2, [['Thirubuvanai', '900 m'], ['Thiruvandarkoil', '1.9 km'], ['Villupuram', '^']]);
  green(PRINT.out3, [['Thiruvandarkoil', '550 m'], ['Villupuram', '^']]);
  green(PRINT.home1, [['Puducherry', '^'], ['NH 332', '']]);
  green(PRINT.home2, [['Madagadipet', '1.8 km'], ['Puducherry', '^']]);
  green(PRINT.village, [['Sri Manakula Vinayagar', ''], ['Medical College & Hospital', '']]);
  green(PRINT.thanks, [['THANK YOU · VISIT AGAIN', '']]);
  const disc = (id: SignId, back: string, ring?: string) => {
    const [x, y, w] = PRINT[id];
    ctx.beginPath();
    ctx.arc(x + w / 2, y + w / 2, w / 2 - 3, 0, Math.PI * 2);
    ctx.fillStyle = ring ?? back;
    ctx.fill();
    if (!ring) return;
    ctx.beginPath();
    ctx.arc(x + w / 2, y + w / 2, w / 2 - 15, 0, Math.PI * 2);
    ctx.fillStyle = back;
    ctx.fill();
  };
  const mid = (id: SignId) => [PRINT[id][0] + 50, PRINT[id][1] + 50] as const;
  disc('left', '#1b57a8', '#f4f6f8');
  disc('left', '#1b57a8');
  ctx.fillStyle = '#ffffff';
  arrow(...mid('left'), 34, -Math.PI * 0.75);
  // a gap to go round in
  ctx.fillStyle = '#1b57a8';
  ctx.fillRect(PRINT.turn[0] + 3, PRINT.turn[1] + 3, 94, 94);
  ctx.strokeStyle = ctx.fillStyle = '#ffffff';
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(PRINT.turn[0] + 70, PRINT.turn[1] + 84);
  ctx.lineTo(PRINT.turn[0] + 70, PRINT.turn[1] + 42);
  ctx.arc(PRINT.turn[0] + 50, PRINT.turn[1] + 42, 20, 0, Math.PI, true);
  ctx.lineTo(PRINT.turn[0] + 30, PRINT.turn[1] + 58);
  ctx.stroke();
  arrow(PRINT.turn[0] + 30, PRINT.turn[1] + 64, 22, Math.PI);
  disc('nostop', '#1b57a8', '#c9202c');
  ctx.strokeStyle = '#c9202c';
  ctx.lineWidth = 10;
  for (const k of [1, -1]) {
    ctx.beginPath();
    ctx.moveTo(PRINT.nostop[0] + 50 - 27 * k, PRINT.nostop[1] + 23);
    ctx.lineTo(PRINT.nostop[0] + 50 + 27 * k, PRINT.nostop[1] + 77);
    ctx.stroke();
  }
  ctx.fillStyle = '#e9b81e';
  ctx.fillRect(PRINT.nh[0] + 8, PRINT.nh[1] + 4, 84, 92);
  ctx.fillStyle = '#17191c';
  text('NH', PRINT.nh[0] + 50, PRINT.nh[1] + 30, 32, 70, 'center');
  text('332', PRINT.nh[0] + 50, PRINT.nh[1] + 68, 40, 76, 'center');
  disc('slow', '#ffffff', '#c9202c');
  ctx.fillStyle = '#17191c';
  text('60', PRINT.slow[0] + 50, PRINT.slow[1] + 53, 46, 60, 'center');
  disc('stop', '#c9202c');
  ctx.fillStyle = '#ffffff';
  text('STOP', PRINT.stop[0] + 50, PRINT.stop[1] + 52, 34, 80, 'center');
  TRADES.forEach(([words, back, front], i) => {
    const [x, y, w, h] = board(i);
    ctx.fillStyle = back;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = front;
    ctx.globalAlpha = 0.5;
    ctx.fillRect(x + 4, y + h - 8, w - 8, 3);
    ctx.globalAlpha = 1;
    text(words, x + w / 2, y + h / 2 - 1, 36, w - 20, 'center', 800);
  });
  // a length of the yellow railing: a tube bent round at both ends, bars inside
  const [x, y, w, h] = RAILING;
  ctx.strokeStyle = '#f2ae2a';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(x + 9, y + h);
  ctx.lineTo(x + 9, y + 18);
  ctx.arcTo(x + 9, y + 5, x + 24, y + 5, 13);
  ctx.lineTo(x + w - 24, y + 5);
  ctx.arcTo(x + w - 9, y + 5, x + w - 9, y + 18, 13);
  ctx.lineTo(x + w - 9, y + h);
  ctx.moveTo(x + 9, y + h - 13);
  ctx.lineTo(x + w - 9, y + h - 13);
  ctx.stroke();
  ctx.lineWidth = 6;
  for (let i = 1; i < 9; i++) {
    ctx.beginPath();
    ctx.moveTo(x + 9 + (i * (w - 18)) / 9, y + 5);
    ctx.lineTo(x + 9 + (i * (w - 18)) / 9, y + h - 13);
    ctx.stroke();
  }
}

/** How a sign is hung (roadMesh.ts builds what it hangs on): its middle, how wide, how high; over the road or on a post beside it */
export const OVER = { wide: 4.9, high: 1.92, low: 4.5 } as const;
export const SMALL = { side: 0.8, low: 1.75 } as const;
/** Where the board of an overhead sign hangs, off the middle: over its carriageway */
export const overD = (s: number, way: number): number => way * (at(s).gap + 0.4);

export function printGeometry(): THREE.BufferGeometry {
  const b = new GeoBuilder();
  const put = ([x, y, w, h]: Rect, wide: number, high: number, low: number, z = 0) => {
    const [u0, u1, v0, v1] = [(x + 1) / SHEET, (x + w - 1) / SHEET, 1 - (y + h - 1) / SHEET, 1 - (y + 1) / SHEET];
    b.quad([-wide / 2, low, z], [wide / 2, low, z], [wide / 2, low + high, z], [-wide / 2, low + high, z], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
  };
  for (const q of SIGNS) {
    const p = at(q.s, q.over ? overD(q.s, q.way) : q.d);
    b.push(p.x, p.y, p.z, p.yaw + (q.way > 0 ? Math.PI : 0));
    if (q.over) put(PRINT[q.id], OVER.wide, OVER.high, OVER.low, 0.09);
    else put(PRINT[q.id], SMALL.side, SMALL.side, q.id === 'left' ? 0.95 : SMALL.low, 0.06);
    b.pop();
  }
  // over the end of the village road: what it leads to, and a word for whoever leaves
  for (const [id, turn] of [['village', 0], ['thanks', Math.PI]] as const) {
    b.push(VILLAGE_BOARD.x, 0, VILLAGE_BOARD.z, VILLAGE_BOARD.yaw + turn);
    put(PRINT[id], 6.4, id === 'village' ? 1.6 : 0.9, id === 'village' ? 4.6 : 4.95, 0.09);
    b.pop();
  }
  for (const h of TOWN.houses) {
    if (h.board < 0) continue;
    b.push(h.x, 0, h.z, h.yaw);
    put(board(h.board), Math.min(h.w - 0.8, 4.6), h.shed ? 0.55 : 0.78, h.shed ? 2.2 : 2.08, h.deep / 2 + 0.12);
    b.pop();
  }
  const [x, y, w, h] = RAILING;
  const [u0, u1, v0, v1] = [(x + 1) / SHEET, (x + w - 1) / SHEET, 1 - (y + h - 1) / SHEET, 1 - (y + 1) / SHEET];
  for (const r of RAILS) {
    if (!r.fence) continue;
    const n = Math.round((r.to - r.from) / 2.6);
    for (let i = 0; i < n; i++) {
      const [s0, s1] = [r.from + ((r.to - r.from) * i) / n, r.from + ((r.to - r.from) * (i + 1)) / n];
      const [a, e] = [at(s0, r.side * railOff(at(s0).gap)), at(s1, r.side * railOff(at(s1).gap))];
      const [y0, y1] = [heightAt(s0) + 0.14, heightAt(s1) + 0.14];
      const [p, q, t, k] = [[a.x, y0, a.z], [e.x, y1, e.z], [e.x, y1 + 0.95, e.z], [a.x, y0 + 0.95, a.z]] as const;
      b.quad([...p], [...q], [...t], [...k], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]).quad([...q], [...p], [...k], [...t], [[u1, v0], [u0, v0], [u0, v1], [u1, v1]]);
    }
  }
  const g = b.build();
  g.deleteAttribute('surf');
  g.deleteAttribute('color');
  return g;
}

export function printMaterial(): THREE.Material {
  const map = proceduralTexture('highway-prints', SHEET, SHEET, paint);
  // the railing is see-through between its bars, and thins out in the distance instead of flickering
  const m = new THREE.MeshLambertMaterial({ map, transparent: true, alphaTest: 0.12 });
  m.name = 'highway-prints';
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = sharedUniforms.uNight;
    // signs throw the lamps' light back
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNight;')
      // the railing is its paint all over: the picture only says where it is, or its bars turn black where they thin out into nothing
      .replace('#include <map_fragment>', `#include <map_fragment>\nif (vMapUv.x < ${(RAILING[2] / SHEET).toFixed(4)} && vMapUv.y < ${(1 - RAILING[1] / SHEET).toFixed(4)}) diffuseColor.rgb = vec3(0.86, 0.47, 0.05);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (0.16 + uNight * 0.2);');
  };
  m.customProgramCacheKey = () => 'highway-prints';
  return m;
}

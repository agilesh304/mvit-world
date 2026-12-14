import * as THREE from 'three';
import { SNACKS } from '../canteen/snacks';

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

/** News stands: masthead board (top half) and the NEW EDITION flag that floats above an unread stand (bottom half) */
export function getNewsTexture(): THREE.CanvasTexture {
  const draw: DrawFn = (ctx) => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#a3173a';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#f7f5ee';
    ctx.font = '800 62px "Segoe UI", Roboto, sans-serif';
    ctx.fillText('THE MVIT DAILY', 256, 56, 480);
    ctx.fillStyle = '#f0c51c';
    ctx.fillRect(22, 96, 468, 10);
    // Flag with a pointer underneath; everything around it stays transparent
    ctx.fillStyle = '#f0c51c';
    ctx.fillRect(20, 136, 472, 84);
    ctx.beginPath();
    ctx.moveTo(228, 219);
    ctx.lineTo(284, 219);
    ctx.lineTo(256, 250);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#231d05';
    ctx.font = '800 60px "Segoe UI", Roboto, sans-serif';
    ctx.fillText('NEW EDITION', 256, 181, 440);
  };
  return proceduralTexture('news-stands', 512, 256, draw);
}

/**
 * Small Canteen: signboard (top quarter), menu board (lower left) and campus board (lower right). Names and prices come from the same
 * list as the order window.
 */
export function getCanteenTexture(): THREE.CanvasTexture {
  const draw: DrawFn = (ctx) => {
    const face = '"Segoe UI", Roboto, sans-serif';
    const text = (value: string, x: number, y: number, font: string, colour: string, width: number, align: CanvasTextAlign = 'center') => {
      ctx.textAlign = align;
      ctx.font = `${font} ${face}`;
      ctx.fillStyle = colour;
      ctx.fillText(value, x, y, width);
    };
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#a3173a';
    ctx.fillRect(0, 0, 1024, 128);
    ctx.fillStyle = '#f0c51c';
    ctx.fillRect(0, 8, 1024, 8);
    ctx.fillRect(0, 112, 1024, 8);
    text('SMALL CANTEEN', 512, 66, '800 84px', '#fbf7ea', 900);

    ctx.fillStyle = '#1d2a2b';
    ctx.fillRect(0, 128, 512, 384);
    text("TODAY'S MENU", 256, 160, '800 38px', '#f0c51c', 460);
    ctx.fillStyle = '#f0c51c';
    ctx.fillRect(36, 186, 440, 4);
    // eight lines fit at 37 px; a seasonal ninth closes them up
    const top = SNACKS.length > 8 ? 212 : 218;
    const step = Math.min(37, (480 - top) / Math.max(1, SNACKS.length - 1));
    SNACKS.forEach((s, i) => {
      const y = top + i * step;
      const size = Math.round(Math.min(32, step * 0.87));
      text(s.name, 40, y, `700 ${size}px`, s.season ? '#ffd25a' : '#fbf7ea', 330, 'left');
      text(String(s.price), 472, y, `800 ${size + 1}px`, '#f0c51c', 90, 'right');
    });

    ctx.fillStyle = '#234a3a';
    ctx.fillRect(512, 128, 512, 384);
    text('CAMPUS BOARD', 768, 172, '800 50px', '#fbf7ea', 460);
    const notes: Array<[string, string, string, number, number]> = [
      ['#f0c51c', 'PEN FIGHT', 'APJ Space bench', 540, 212],
      ['#f4f1e6', 'TEA RUN', 'Help wanted', 782, 220],
      ['#cfe0d2', 'GROUND LEAGUE', 'Sports Ground', 546, 358],
      ['#e7b9c3', 'CAMPUS TASKS', 'Soon', 776, 364],
    ];
    for (const [paper, title, line, x, y] of notes) {
      ctx.fillStyle = paper;
      ctx.fillRect(x, y, 212, 124);
      ctx.fillStyle = '#a3173a';
      ctx.fillRect(x + 100, y + 6, 12, 12);
      text(title, x + 106, y + 52, '800 30px', '#1b1d1f', 190);
      text(line, x + 106, y + 90, '600 26px', '#4a4f52', 190);
    }
  };
  return proceduralTexture('small-canteen', 1024, 512, draw);
}

/** Dining hall door sign (top quarter) and the food-waste banner above it, from the July 2026 clip */
export function getDiningSignTexture(): THREE.CanvasTexture {
  const draw: DrawFn = (ctx) => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#17713f';
    ctx.fillRect(0, 0, 512, 64);
    ctx.fillStyle = '#f4f7f2';
    ctx.font = '700 34px "Segoe UI", Roboto, sans-serif';
    ctx.fillText('MVIT BOYS HOSTEL DINING HALL', 256, 34, 490);
    ctx.fillStyle = '#6c6a60';
    ctx.fillRect(0, 64, 512, 192);
    ctx.fillStyle = '#8b887b';
    ctx.fillRect(14, 78, 130, 164);
    ctx.fillRect(352, 78, 146, 164);
    ctx.fillStyle = '#c3283b';
    ctx.fillRect(166, 92, 168, 70);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 54px "Segoe UI", Roboto, sans-serif';
    ctx.fillText('NO', 250, 130);
    ctx.font = '700 32px "Segoe UI", Roboto, sans-serif';
    ctx.fillText('FOOD WASTE', 250, 202, 200);
  };
  return proceduralTexture('dining-signs', 512, 256, draw);
}

/**
 * Entry-road signs: SPEED LIMIT 10 KMPH with a double speed-breaker icon (left half) and BAN PLASTIC with a crossed-out carrier bag (right
 * half), white on orange-red. One texel in the corner is the plain grey of the boards' backs
 */
export function getRoadSignTexture(): THREE.CanvasTexture {
  const draw: DrawFn = (ctx) => {
    const face = '"Segoe UI", Roboto, Arial, sans-serif';
    const board = '#e04a28';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const x0 of [0, 512]) {
      ctx.fillStyle = board;
      ctx.fillRect(x0, 0, 512, 768);
    }
    ctx.fillStyle = '#fff';
    ctx.font = `700 74px ${face}`;
    ctx.fillText('SPEED', 256, 96, 400);
    ctx.fillText('LIMIT', 256, 178, 400);
    ctx.font = `700 280px ${face}`;
    ctx.fillText('10', 256, 360, 440);
    ctx.font = `700 70px ${face}`;
    ctx.fillText('KMPH', 256, 536, 400);
    // two humps side by side, as on the sign
    ctx.beginPath();
    ctx.moveTo(110, 690);
    ctx.bezierCurveTo(120, 600, 230, 600, 256, 690);
    ctx.bezierCurveTo(282, 600, 392, 600, 402, 690);
    ctx.closePath();
    ctx.fill();

    // BAN PLASTIC: a carrier bag in a crossed ring
    const cx = 768;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 26;
    ctx.beginPath();
    ctx.arc(cx, 250, 170, 0, Math.PI * 2);
    ctx.stroke();
    // the bag: two handles, a body that widens at the foot
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(cx - 26, 168, 24, Math.PI, 0);
    ctx.arc(cx + 26, 168, 24, Math.PI, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 62, 176);
    ctx.lineTo(cx + 62, 176);
    ctx.lineTo(cx + 92, 340);
    ctx.lineTo(cx - 92, 340);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = board;
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(cx - 118, 132);
    ctx.lineTo(cx + 118, 368);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = `700 80px ${face}`;
    ctx.fillText('BAN', cx, 540, 400);
    ctx.fillText('PLASTIC', cx, 636, 440);
    // the back of a board
    ctx.fillStyle = '#3b4146';
    ctx.fillRect(1000, 744, 24, 24);
  };
  return proceduralTexture('road-signs', 1024, 768, draw);
}

/**
 * MVIT Ground League, one atlas for every printed thing in the arena (core/league): the barricade boards (two rows of two), three fest
 * banners and a net tile with a clear background (drawn alpha-tested), and the two team signs. UV rectangles: `LEAGUE_ATLAS`
 */
export const LEAGUE_ATLAS = {
  boardLeague: [0, 0.8125, 0.5, 1],
  boardCup: [0.5, 0.8125, 1, 1],
  boardFair: [0, 0.625, 0.5, 0.8125],
  boardDay: [0.5, 0.625, 1, 0.8125],
  banners: [[0, 0.125, 0.25, 0.625], [0.25, 0.125, 0.5, 0.625], [0.5, 0.125, 0.75, 0.625]],
  net: [0.75, 0.125, 1, 0.625],
  teamBlue: [0, 0, 0.5, 0.125],
  teamOrange: [0.5, 0, 1, 0.125],
} as const satisfies Record<string, readonly number[] | ReadonlyArray<readonly number[]>>;

export function getLeagueTexture(): THREE.CanvasTexture {
  const draw: DrawFn = (ctx) => {
    const face = '"Segoe UI", Roboto, Arial, sans-serif';
    const text = (value: string, x: number, y: number, font: string, colour: string, width: number) => {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `${font} ${face}`;
      ctx.fillStyle = colour;
      ctx.fillText(value, x, y, width);
    };
    // Barricade boards: a colour band, a chalk-white rule and the lettering
    const board = (x: number, y: number, bg: string, rule: string, title: string, ink: string) => {
      ctx.fillStyle = bg;
      ctx.fillRect(x, y, 512, 96);
      ctx.fillStyle = rule;
      ctx.fillRect(x, y + 8, 512, 5);
      ctx.fillRect(x, y + 83, 512, 5);
      text(title, x + 256, y + 49, '800 44px', ink, 470);
    };
    board(0, 0, '#1f5fbf', '#f4f1e6', 'MVIT GROUND LEAGUE', '#ffffff');
    board(512, 0, '#ee7418', '#fff3e2', 'GROUND-U GETHU CUP', '#ffffff');
    board(0, 96, '#f3eedf', '#a3173a', 'PLAY FAIR · STAY DRY', '#a3173a');
    board(512, 96, '#ffd23c', '#1b1d1f', 'SPORTS DAY 2026', '#1b1d1f');
    // Fest banners: bright diagonals, colour splashes and a word, like the hand-painted ones on the culturals stage
    const banner = (x: number, colours: string[], word: string, splash: string[]) => {
      const y = 192;
      ctx.fillStyle = colours[0];
      ctx.fillRect(x, y, 256, 256);
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = colours[1 + (i % (colours.length - 1))];
        ctx.beginPath();
        ctx.moveTo(x + i * 56 - 60, y + 256);
        ctx.lineTo(x + i * 56 - 30, y + 256);
        ctx.lineTo(x + i * 56 + 120, y);
        ctx.lineTo(x + i * 56 + 90, y);
        ctx.closePath();
        ctx.fill();
      }
      splash.forEach((c, i) => {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.arc(x + 50 + i * 78, y + 70 + (i % 2) * 110, 30 + (i % 3) * 9, 0, Math.PI * 2);
        ctx.fill();
        for (let k = 0; k < 5; k++) {
          ctx.beginPath();
          ctx.arc(x + 50 + i * 78 + Math.cos(k * 1.3 + i) * 48, y + 70 + (i % 2) * 110 + Math.sin(k * 1.3 + i) * 44, 6 + (k % 2) * 4, 0, Math.PI * 2);
          ctx.fill();
        }
      });
      ctx.fillStyle = 'rgba(20, 22, 26, 0.72)';
      ctx.fillRect(x + 14, y + 186, 228, 52);
      text(word, x + 128, y + 213, '800 34px', '#ffffff', 210);
      // the frame's hem
      ctx.fillStyle = '#f4f1e6';
      ctx.fillRect(x, y, 256, 6);
      ctx.fillRect(x, y + 250, 256, 6);
    };
    banner(0, ['#7a2fbf', '#e8418d', '#ffb02e'], 'FEST 2026', ['#41d6f0', '#ffe14a', '#ff5fa8']);
    banner(256, ['#0e8f7e', '#ffd23c', '#2f6fd0'], 'SPORTS DAY', ['#ff7a2a', '#ffffff', '#ff4f8b']);
    banner(512, ['#e2512b', '#ffd23c', '#7a2fbf'], 'GROUND LEAGUE', ['#41d6f0', '#a6ff4a', '#ffffff']);
    // Net tile: clear between the cords, so the material's alpha test cuts the holes
    ctx.clearRect(768, 192, 256, 256);
    ctx.fillStyle = '#e9efe6';
    for (let i = 0; i <= 24; i++) {
      const p = Math.round((i * 256) / 24);
      ctx.fillRect(768 + Math.min(p, 253), 192, 3, 256);
      ctx.fillRect(768, 192 + Math.min(p, 253), 256, 3);
    }
    // Team signs on the tents
    const sign = (x: number, bg: string, word: string) => {
      ctx.fillStyle = bg;
      ctx.fillRect(x, 448, 512, 64);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x + 10, 456, 6, 48);
      ctx.fillRect(x + 496, 456, 6, 48);
      text(word, x + 256, 481, '800 40px', '#ffffff', 460);
    };
    sign(0, '#1f5fbf', 'TEAM BLUE');
    sign(512, '#ee7418', 'TEAM ORANGE');
  };
  const t = proceduralTexture('league-atlas', 1024, 512, draw);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

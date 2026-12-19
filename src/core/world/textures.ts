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

/**
 * The Main Block classroom's prints and lit faces in one atlas (core/classroom): the chalkboard with the day's chalk, the daylight outside the
 * grilled windows, the Digital Board's screen, the poster, the notice board, the whiteboard, a tube light, the timetable and the door's glass.
 * Rects are [u0, v0, u1, v1]; the canvas is laid out on a 1024 grid and drawn at half size for Fast
 */
export const CLASS_ATLAS = {
  chalk: [0, 0.6875, 1, 1],
  outside: [0, 0.4375, 0.5, 0.6875],
  screen: [0.5, 0.4375, 1, 0.6875],
  poster: [0, 0.125, 0.25, 0.4375],
  notice: [0.25, 0.1875, 0.5, 0.4375],
  white: [0.5, 0.1875, 0.75, 0.4375],
  tube: [0.75, 0.375, 1, 0.4375],
  timetable: [0.75, 0.1875, 1, 0.375],
  doorGlass: [0, 0, 0.25, 0.125],
} as const satisfies Record<string, readonly [number, number, number, number]>;

export function getClassroomTexture(hi: boolean): THREE.CanvasTexture {
  const size = hi ? 1024 : 512;
  const draw: DrawFn = (ctx) => {
    ctx.scale(size / 1024, size / 1024);
    const face = '"Segoe UI", Roboto, Arial, sans-serif';
    const chalkFace = '"Segoe Print", "Bradley Hand", "Comic Sans MS", cursive';
    // a fixed little sequence, so the smudges and the felt never move between a draw and a redraw
    let seed = 2026;
    const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const box = ([u0, v0, u1, v1]: readonly number[]) => ({ x: u0 * 1024, y: (1 - v1) * 1024, w: (u1 - u0) * 1024, h: (v1 - v0) * 1024 });
    const text = (value: string, x: number, y: number, font: string, colour: string, align: CanvasTextAlign = 'left', width?: number) => {
      ctx.textAlign = align;
      ctx.textBaseline = 'middle';
      ctx.font = font;
      ctx.fillStyle = colour;
      ctx.fillText(value, x, y, width);
    };

    // The chalkboard: green slate, old smudges, today's lesson in chalk (left to the lecturers' writing in the game)
    {
      const b = box(CLASS_ATLAS.chalk);
      ctx.fillStyle = '#2d5646';
      ctx.fillRect(b.x, b.y, b.w, b.h);
      for (let i = 0; i < 70; i++) {
        ctx.fillStyle = `rgba(230, 240, 232, ${0.015 + rand() * 0.035})`;
        ctx.beginPath();
        ctx.ellipse(b.x + rand() * b.w, b.y + rand() * b.h, 30 + rand() * 90, 8 + rand() * 26, (rand() - 0.5) * 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
      const chalk = 'rgba(244, 246, 238, 0.86)';
      text('Unit 3 · Stacks & Queues', b.x + 60, b.y + 58, `600 42px ${chalkFace}`, chalk);
      ctx.strokeStyle = chalk;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(b.x + 60, b.y + 88);
      ctx.lineTo(b.x + 520, b.y + 84);
      ctx.stroke();
      text('push(x)  →  top = top + 1', b.x + 70, b.y + 140, `30px ${chalkFace}`, chalk);
      text('pop( )   →  top = top − 1', b.x + 70, b.y + 186, `30px ${chalkFace}`, chalk);
      text('LIFO: last in, first out', b.x + 70, b.y + 244, `30px ${chalkFace}`, 'rgba(255, 226, 140, 0.85)');
      // a stack of four boxes, the arrow at its top
      for (let i = 0; i < 4; i++) ctx.strokeRect(b.x + 700, b.y + 250 - i * 48, 140, 44);
      text('top', b.x + 880, b.y + 110, `28px ${chalkFace}`, chalk);
      ctx.beginPath();
      ctx.moveTo(b.x + 870, b.y + 112);
      ctx.lineTo(b.x + 848, b.y + 120);
      ctx.stroke();
      text('19/12', b.x + 975, b.y + 36, `26px ${chalkFace}`, chalk, 'right');
    }

    // Daylight outside the windows: a bright sky, the next block and the campus trees, soft (seen through grilles and curtains)
    {
      const b = box(CLASS_ATLAS.outside);
      const sky = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
      sky.addColorStop(0, '#bcdcf2');
      sky.addColorStop(0.55, '#e9f3f6');
      sky.addColorStop(1, '#f4f1e6');
      ctx.fillStyle = sky;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = '#efe2cc';
      ctx.fillRect(b.x + 250, b.y + 96, 230, 120);
      ctx.fillStyle = 'rgba(120, 140, 150, 0.45)';
      for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) ctx.fillRect(b.x + 266 + i * 42, b.y + 116 + j * 46, 26, 26);
      for (let i = 0; i < 26; i++) {
        const g = 110 + Math.floor(rand() * 60);
        ctx.fillStyle = `rgb(${60 + Math.floor(rand() * 40)}, ${g}, ${50 + Math.floor(rand() * 30)})`;
        ctx.beginPath();
        ctx.arc(b.x + rand() * b.w, b.y + 150 + rand() * 90, 28 + rand() * 40, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // The Digital Board's screen: Concept of the Day (the card over it holds the words; this is what it looks like from the room)
    {
      const b = box(CLASS_ATLAS.screen);
      const bg = ctx.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h);
      bg.addColorStop(0, '#10223d');
      bg.addColorStop(1, '#1b3a63');
      ctx.fillStyle = bg;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = '#2f6fd0';
      ctx.fillRect(b.x, b.y, b.w, 44);
      text('CONCEPT OF THE DAY', b.x + 24, b.y + 23, `800 24px ${face}`, '#ffffff');
      text('MVIT', b.x + b.w - 20, b.y + 23, `700 20px ${face}`, '#ffd75a', 'right');
      const depts = ['CSE', 'ECE', 'EEE', 'MECH', 'CIVIL', 'IT'];
      depts.forEach((d, i) => {
        ctx.fillStyle = i === 0 ? '#ffd75a' : 'rgba(255, 255, 255, 0.16)';
        ctx.fillRect(b.x + 24 + i * 78, b.y + 62, 68, 30);
        text(d, b.x + 58 + i * 78, b.y + 78, `700 16px ${face}`, i === 0 ? '#10223d' : '#ffffff', 'center');
      });
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.fillRect(b.x + 24, b.y + 120, 300, 18);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      for (let i = 0; i < 4; i++) ctx.fillRect(b.x + 24, b.y + 158 + i * 22, 440 - (i % 2) * 90, 10);
    }

    // The poster: a stylised portrait (no photograph) and the quote, as on the classroom's wall
    {
      const b = box(CLASS_ATLAS.poster);
      ctx.fillStyle = '#13244a';
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = '#1d3566';
      ctx.fillRect(b.x + 14, b.y + 14, b.w - 28, 150);
      const cx = b.x + b.w / 2;
      ctx.fillStyle = '#2a2f3a'; // suit
      ctx.beginPath();
      ctx.ellipse(cx, b.y + 168, 70, 46, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#f1f1ee'; // collar
      ctx.beginPath();
      ctx.moveTo(cx - 16, b.y + 124);
      ctx.lineTo(cx + 16, b.y + 124);
      ctx.lineTo(cx, b.y + 150);
      ctx.fill();
      ctx.fillStyle = '#c99a7c'; // face
      ctx.beginPath();
      ctx.ellipse(cx, b.y + 92, 30, 37, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e4e4e0'; // white hair
      ctx.beginPath();
      ctx.ellipse(cx, b.y + 66, 31, 15, 0, Math.PI, 0);
      ctx.fill();
      text('RATAN TATA', cx, b.y + 186, `800 17px ${face}`, '#ffd75a', 'center');
      const lines = ['"If you want to walk fast,', 'walk alone. But if you', 'want to walk far,', 'walk together."'];
      lines.forEach((l, i) => text(l, cx, b.y + 220 + i * 22, `italic 600 15px ${face}`, '#ffffff', 'center', b.w - 24));
    }

    // The notice board: navy felt, three papers pinned up
    {
      const b = box(CLASS_ATLAS.notice);
      ctx.fillStyle = '#1e2c62';
      ctx.fillRect(b.x, b.y, b.w, b.h);
      for (let i = 0; i < 400; i++) {
        ctx.fillStyle = `rgba(255, 255, 255, ${rand() * 0.05})`;
        ctx.fillRect(b.x + rand() * b.w, b.y + rand() * b.h, 2, 2);
      }
      const papers: Array<[number, number, number, number, number, string]> = [[24, 26, 96, 120, -0.05, '#ff6b5b'], [134, 40, 92, 104, 0.04, '#ffd75a'], [60, 160, 130, 70, 0.02, '#6bd18b']];
      for (const [x, y, w, h, a, pin] of papers) {
        ctx.save();
        ctx.translate(b.x + x + w / 2, b.y + y + h / 2);
        ctx.rotate(a);
        ctx.fillStyle = '#f7f5ee';
        ctx.fillRect(-w / 2, -h / 2, w, h);
        ctx.fillStyle = 'rgba(40, 40, 40, 0.45)';
        for (let k = 0; k < Math.floor(h / 16) - 1; k++) ctx.fillRect(-w / 2 + 10, -h / 2 + 18 + k * 14, w - 20 - (k % 3) * 12, 4);
        ctx.fillStyle = pin;
        ctx.beginPath();
        ctx.arc(0, -h / 2 + 8, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // The whiteboard: wiped, a ghost of last week's marker
    {
      const b = box(CLASS_ATLAS.white);
      ctx.fillStyle = '#f3f4f1';
      ctx.fillRect(b.x, b.y, b.w, b.h);
      for (let i = 0; i < 12; i++) {
        ctx.fillStyle = `rgba(120, 130, 150, ${0.03 + rand() * 0.05})`;
        ctx.beginPath();
        ctx.ellipse(b.x + rand() * b.w, b.y + rand() * b.h, 20 + rand() * 50, 6 + rand() * 10, rand() - 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      text('Assignment 2', b.x + 24, b.y + 60, `26px ${chalkFace}`, 'rgba(40, 70, 160, 0.55)');
      text('due Friday', b.x + 24, b.y + 98, `24px ${chalkFace}`, 'rgba(40, 70, 160, 0.45)');
    }

    // A tube light, lit: white in the middle, soft at the edges
    {
      const b = box(CLASS_ATLAS.tube);
      const g = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
      g.addColorStop(0, '#e9eef0');
      g.addColorStop(0.5, '#ffffff');
      g.addColorStop(1, '#e9eef0');
      ctx.fillStyle = g;
      ctx.fillRect(b.x, b.y, b.w, b.h);
    }

    // The timetable on the back wall: a cream board with a grid
    {
      const b = box(CLASS_ATLAS.timetable);
      ctx.fillStyle = '#f1e6cf';
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = '#a3173a';
      ctx.fillRect(b.x, b.y, b.w, 34);
      text('TIME TABLE', b.x + b.w / 2, b.y + 18, `800 20px ${face}`, '#ffffff', 'center');
      ctx.strokeStyle = 'rgba(60, 50, 40, 0.55)';
      ctx.lineWidth = 2;
      for (let i = 0; i <= 6; i++) {
        ctx.beginPath();
        ctx.moveTo(b.x + 12 + i * 38.6, b.y + 46);
        ctx.lineTo(b.x + 12 + i * 38.6, b.y + b.h - 12);
        ctx.stroke();
      }
      for (let j = 0; j <= 5; j++) {
        ctx.beginPath();
        ctx.moveTo(b.x + 12, b.y + 46 + j * 26.8);
        ctx.lineTo(b.x + b.w - 12, b.y + 46 + j * 26.8);
        ctx.stroke();
      }
      for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) if (rand() > 0.3) {
        ctx.fillStyle = 'rgba(60, 50, 40, 0.5)';
        ctx.fillRect(b.x + 20 + i * 38.6, b.y + 56 + j * 26.8, 18 + rand() * 10, 5);
      }
    }

    // The door's glass: the corridor outside, pale and soft
    {
      const b = box(CLASS_ATLAS.doorGlass);
      const g = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
      g.addColorStop(0, '#d7dfe2');
      g.addColorStop(0.7, '#b9c5c9');
      g.addColorStop(1, '#8f9a9c');
      ctx.fillStyle = g;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.fillRect(b.x + 30, b.y + 10, 18, b.h - 20);
    }
  };
  const t = proceduralTexture(hi ? 'classroom-atlas-hi' : 'classroom-atlas-lo', size, size, draw);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

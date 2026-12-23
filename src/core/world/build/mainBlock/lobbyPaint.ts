import { BOARD_COLOURS, DIRECTORY, FLOOR_IDS, LOBBY_BOARD, WING_COLOURS, WING_IDS, wingRange, type Wing, type WingRooms } from '../../../data/mainBlockRooms';
import { LAYOUT } from './footprint';
import { LETTERING, LOBBY_ART, type LobbyArt } from './lobbyAtlas';

/** Under the room numbers on the plates over the closed doors */
export const PLATE_NOTE = 'Rooms: Phase 2';

/** The lines of a hanging wing sign, as printed: "G01 - CONFERENCE HALL", a second use of the same room on a line of its own under it */
export function signLines({ rooms, unnumbered }: WingRooms): string[] {
  return [
    ...rooms.flatMap(({ no, name }) => (name ? name.split(' / ').map((n, i) => (i ? `          ${n}` : `${no} - ${n}`)) : [no])),
    ...unnumbered,
  ].map((l) => l.toUpperCase());
}

/** A colour taken darker, its hue kept, until white print on it is as easy to read as body text should be (5 to 1) */
export function forWhitePrint(hex: string): string {
  let rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const light = () => rgb.map((c) => c / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
  while (1.05 / (light() + 0.05) < 5) rgb = rgb.map((c) => Math.round(c * 0.96));
  return `#${rgb.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

/** The board prints at most three lines to a wing: the shortest neighbours share one, with a bar between them */
function threeLines(items: readonly string[]): string[] {
  const lines = [...items];
  while (lines.length > 3) {
    let k = 0;
    for (let i = 1; i < lines.length - 1; i++) if (lines[i].length + lines[i + 1].length < lines[k].length + lines[k + 1].length) k = i;
    lines.splice(k, 2, `${lines[k]}  |  ${lines[k + 1]}`);
  }
  return lines;
}

/**
 * Paints the lobby's one sheet (lobbyAtlas.ts says where each piece lies). System fonts only, every word out of main_block_rooms.json or the
 * layout's own lettering. No crest, no portrait, no name of a person, no phone number: the seal is a plain one, the picture is only shapes
 */
export function paintLobby(ctx: CanvasRenderingContext2D): void {
  const face = '"Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
  const box = (id: LobbyArt) => { const [x, y, w, h] = LOBBY_ART[id]; return { x, y, w, h }; };
  const fill = (c: string | CanvasGradient, x: number, y: number, w: number, h: number) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  const width = (t: string, size: number): number => {
    const m = ctx.measureText(t) as TextMetrics | undefined;
    return m && typeof m.width === 'number' && m.width > 0 ? m.width : t.length * size * 0.55;
  };
  /** One line in the largest size up to `size` that fits */
  const text = (t: string, x: number, y: number, max: number, size: number, colour: string, weight = 400, align: CanvasTextAlign = 'left') => {
    ctx.font = `${weight} ${size}px ${face}`;
    const s = Math.min(size, Math.floor((size * max) / width(t, size)));
    ctx.font = `${weight} ${s}px ${face}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = colour;
    ctx.fillText(t, x, y);
  };
  /** The signs' own shape: two opposite corners round, two square */
  const leaf = (x: number, y: number, w: number, h: number, r: number, colour: string) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x, y + h);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fillStyle = colour;
    ctx.fill();
  };
  const disc = (x: number, y: number, r: number, colour: string) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = colour; ctx.fill(); };

  // ---- The directory board: white head, five bands, the floor's letter now on the left and now on the right
  {
    const { x, y, w, h } = box('board');
    const head = 184;
    fill('#fbfbf9', x, y, w, head);
    disc(x + 104, y + head / 2, 66, '#8a1f33');
    disc(x + 104, y + head / 2, 50, '#f7f3e8');
    disc(x + 104, y + head / 2, 28, '#e3b21c');
    const [name, institute] = LAYOUT.lobby.nameWall.lettering;
    text(name.text.toUpperCase(), x + 200, y + 66, w - 230, 60, '#22305e', 700);
    text(institute.text.toUpperCase(), x + 200, y + 128, w - 230, 46, '#22305e', 600);
    const band = (h - head) / FLOOR_IDS.length;
    FLOOR_IDS.forEach((f, i) => {
      const y0 = y + head + i * band;
      const right = i % 2 === 1; // the floor's letter, now on the left and now on the right
      fill(right ? '#4d5b6c' : '#57667a', x, y0, w, band + 1);
      leaf(x + (right ? 20 : 150), y0 + 8, w - 170, band - 16, 70, right ? '#5b6a7d' : '#66768b');
      const letter = 150;
      ctx.font = `300 190px ${face}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(f, right ? x + w - letter / 2 : x + letter / 2, y0 + band / 2 + 6, letter - 24);
      const row = (band - 24) / 3;
      const tag = 88;
      const at = right ? x + w - letter - 10 - tag : x + letter + 10;
      const room = w - letter - tag - 60;
      WING_IDS.forEach((wing, k) => {
        const y1 = y0 + 12 + k * row;
        leaf(at, y1 + 4, tag, row - 8, 24, BOARD_COLOURS[wing]);
        text(wing, at + tag / 2, y1 + row / 2 + 3, tag, 74, '#ffffff', 500, 'center');
        const lines = threeLines(LOBBY_BOARD[f][wing]).map((t) => t.toUpperCase());
        const step = 32;
        lines.forEach((t, j) => text(t, right ? at - 16 : at + tag + 16, y1 + row / 2 + (j - (lines.length - 1) / 2) * step + 2, room, 31, '#ffffff', 600, right ? 'right' : 'left'));
      });
    });
  }

  // ---- The wing signs: the wing on white, its rooms on its own colour, as large as they will go: they are read from across the lobby on a phone
  const wingSign = (wing: Wing) => {
    const { x, y, w, h } = box(`sign${wing}`);
    fill('#fcfcfa', x, y, w, h);
    const left = 236;
    const deep = forWhitePrint(WING_COLOURS[wing]);
    text(wing, x + left / 2 + 4, y + 118, 200, 214, deep, 700, 'center');
    text('WING', x + left / 2 + 4, y + 236, 190, 66, '#23272c', 700, 'center');
    text('GROUND', x + left / 2 + 4, y + 344, left - 34, 50, '#23272c', 700, 'center');
    text('FLOOR', x + left / 2 + 4, y + 402, left - 34, 50, '#23272c', 700, 'center');
    leaf(x + left, y + 8, w - left - 8, h - 16, 80, deep);
    const lines = signLines(DIRECTORY.G[wing]);
    const step = Math.min(70, (h - 40) / lines.length);
    const top = y + h / 2 - (step * (lines.length - 1)) / 2 + 2;
    const room = w - left - 56;
    lines.forEach((t, i) => text(t, x + left + 36, top + i * step, room, Math.min(52, step + 1), '#ffffff', 700));
  };
  WING_IDS.forEach(wingSign);

  // ---- Plates
  for (const [id, n] of [['lift1', 1], ['lift2', 2]] as const) {
    const { x, y, w, h } = box(id);
    fill('#fbfbf9', x, y, w, h);
    leaf(x + 5, y + 5, 62, h - 10, 18, '#3f8fca');
    // somebody in a lift, and the two arrows
    disc(x + 36, y + 24, 8, '#ffffff');
    fill('#ffffff', x + 27, y + 34, 18, 22);
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(x + 21, y + 81 + s * 4);
      ctx.lineTo(x + 51, y + 81 + s * 4);
      ctx.lineTo(x + 36, y + 81 + s * 19);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }
    text(`LIFT ${n}`, x + 143, y + h / 2 + 3, 142, 62, '#1d1c1b', 800, 'center');
  }
  {
    const { x, y, w, h } = box('indicator');
    fill('#101114', x, y, w, h);
    // two red displays, one to a lift: both stand on the ground floor. A soft red glow behind each letter, as a lit segment has
    for (const cx of [x + w * 0.27, x + w * 0.73]) {
      const glow = ctx.createRadialGradient(cx, y + h / 2, 4, cx, y + h / 2, 48);
      glow.addColorStop(0, 'rgba(255, 60, 30, 0.45)');
      glow.addColorStop(1, 'rgba(255, 60, 30, 0)');
      fill(glow, cx - 36, y + 6, 72, h - 12);
      text('G', cx, y + h / 2 + 5, 60, 80, '#ff5a3c', 700, 'center');
    }
  }
  {
    const { x, y, w, h } = box('reception');
    fill('#1c1e22', x, y, w, h);
    text('RECEPTION', x + w / 2, y + h / 2 + 2, w - 30, 62, '#e9e4d6', 600, 'center');
  }
  {
    const { x, y, w, h } = box('call');
    fill('#a98a55', x, y, w, h);
    fill('#c2a066', x + 3, y + 3, w - 6, h - 6);
    for (const [cy, s] of [[50, -1], [110, 1]] as const) {
      disc(x + w / 2, y + cy, 24, '#6f5a30');
      disc(x + w / 2, y + cy, 21, '#aeb3b5');
      ctx.fillStyle = '#a82a20';
      ctx.beginPath();
      ctx.moveTo(x + w / 2 - 11, y + cy - s * 6);
      ctx.lineTo(x + w / 2 + 11, y + cy - s * 6);
      ctx.lineTo(x + w / 2, y + cy + s * 10);
      ctx.fill();
    }
  }
  // ---- The small framed plates over the corridors' closed doors: the wing, its ground floor rooms, and when its doors open
  for (const id of WING_IDS) {
    const { x, y, w, h } = box(`plate${id}`);
    const side = h - 28;
    fill('#6e6a62', x, y, w, h);
    fill('#f5f2ea', x + 5, y + 5, w - 10, h - 10);
    fill(forWhitePrint(WING_COLOURS[id]), x + 14, y + 14, side, side);
    text(id, x + 14 + side / 2, y + h / 2 + 4, side - 16, 92, '#ffffff', 700, 'center');
    const [tx, tw] = [x + side + 28, w - side - 42];
    text(`${id} Wing`, tx, y + 36, tw, 48, '#1b1f23', 800);
    text(wingRange(id), tx, y + 78, tw, 42, '#1b1f23', 700);
    text(PLATE_NOTE, tx, y + 113, tw, 24, '#57524a', 600);
  }

  // ---- The brass letters: small capitals, each line exactly as long as it is on the wall
  {
    const { x, y, w, h } = box('lettering');
    ctx.clearRect(x, y, w, h);
    const px = w / (LETTERING.s[1] - LETTERING.s[0]);
    for (const l of LAYOUT.lobby.nameWall.lettering) {
      const high = (l.h[1] - l.h[0]) * px;
      const base = y + (LETTERING.h[1] - l.h[0]) * px - high * 0.12;
      const [x0, x1] = [x + (l.s[0] - LETTERING.s[0]) * px + 4, x + (l.s[1] - LETTERING.s[0]) * px - 4];
      const [big, small] = [high * 0.98, high * 0.76];
      const serif = 'Georgia, "Times New Roman", serif';
      const parts = l.text.split(' ').flatMap((word) => [[word[0], big], [`${word.slice(1).toUpperCase()} `, small]] as Array<[string, number]>);
      const wide = parts.map(([t, s]) => { ctx.font = `700 ${s}px ${serif}`; return width(t, s); });
      const total = wide.reduce((n, v) => n + v, 0) - (parts.length ? small * 0.25 : 0);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.save();
      ctx.translate(x0, base);
      ctx.scale((x1 - x0) / total, 1);
      // raised letters: a soft shadow down the wall, a dark side, the brass face and a thin light along its upper edge
      for (const [dx, dy, colour] of [
        [9, 11, 'rgba(40, 30, 20, 0.10)'], [7, 9, 'rgba(40, 30, 20, 0.14)'], [5, 7, 'rgba(40, 30, 20, 0.22)'], [2.5, 3, '#4c3410'], [0, 0, '#d9b25a'], [0.8, 1.6, '#a3741f'],
      ] as const) {
        let at = 0;
        parts.forEach(([t, s], i) => {
          ctx.font = `700 ${s}px ${serif}`;
          ctx.fillStyle = colour;
          ctx.fillText(t, at + dx, dy);
          at += wide[i];
        });
      }
      ctx.restore();
    }
  }

  // ---- Shapes only from here: papers on a notice board, a picture, a television between two programmes, the glass
  {
    const { x, y, w, h } = box('notices');
    fill('#2b302f', x, y, w, h);
    const papers: Array<[number, number, number, number, string, string]> = [
      [16, 18, 86, 112, '#fdfdfb', '#5a6f9a'], [116, 14, 96, 74, '#fff6d8', '#b0662a'], [226, 22, 92, 120, '#fdfdfb', '#3f7a55'],
      [20, 146, 110, 88, '#e6f0fb', '#5a6f9a'], [146, 104, 68, 128, '#fdfdfb', '#8a1f33'], [230, 158, 86, 74, '#fdeceb', '#8a1f33'],
    ];
    for (const [px, py, pw, ph, paper, ink] of papers) {
      fill(paper, x + px, y + py, pw, ph);
      fill(ink, x + px + 8, y + py + 8, pw - 16, 8);
      for (let ly = 26; ly < ph - 8; ly += 10) fill('#b9bdc2', x + px + 8, y + py + ly, (pw - 16) * (ly % 30 === 26 ? 0.7 : 1), 3);
    }
  }
  {
    const { x, y, w, h } = box('picture');
    const sky = ctx.createLinearGradient(0, y, 0, y + h);
    sky.addColorStop(0, '#f3dca8');
    sky.addColorStop(1, '#e79a5a');
    fill(sky, x, y, w, h);
    disc(x + w * 0.62, y + h * 0.36, 27, '#fff3cf');
    for (const [k, colour] of [[0.55, '#b8694a'], [0.68, '#7a4a56'], [0.82, '#3f3d56']] as const) {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(x, y + h);
      for (let i = 0; i <= 12; i++) ctx.lineTo(x + (w * i) / 12, y + h * k + Math.sin(i * 1.1 + k * 20) * 11);
      ctx.lineTo(x + w, y + h);
      ctx.fill();
    }
  }
  {
    const { x, y, w, h } = box('tv');
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, '#10233f');
    g.addColorStop(0.55, '#1d4a6b');
    g.addColorStop(1, '#12202e');
    fill(g, x, y, w, h);
    ctx.lineWidth = 6;
    for (const [k, colour] of [[0, 'rgba(238, 127, 85, 0.75)'], [1, 'rgba(233, 194, 30, 0.65)'], [2, 'rgba(120, 190, 225, 0.6)']] as const) {
      ctx.strokeStyle = colour;
      ctx.beginPath();
      for (let i = 0; i <= 24; i++) ctx.lineTo(x + (w * i) / 24, y + h * 0.5 + k * 12 - 12 + Math.sin(i * 0.42 + k) * 19);
      ctx.stroke();
    }
  }
  {
    const { x, y, w, h } = box('glass');
    ctx.clearRect(x, y, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    fill('rgba(205, 226, 230, 0.07)', x, y, w, h);
    // two slanting sheens, as glass has at any angle
    for (const [off, wide, a] of [[0.05, 0.5, 0.035], [0.7, 0.22, 0.03]] as const) {
      ctx.fillStyle = `rgba(236, 246, 250, ${a})`;
      ctx.beginPath();
      ctx.moveTo(x + w * off, y + h);
      ctx.lineTo(x + w * (off + wide), y + h);
      ctx.lineTo(x + w * (off + wide + 0.6), y);
      ctx.lineTo(x + w * (off + 0.6), y);
      ctx.fill();
    }
    ctx.restore();
  }
}

import { BOARD_COLOURS, DIRECTORY, FLOOR_IDS, LOBBY_BOARD, WING_COLOURS, WING_IDS, type Wing, type WingRooms } from '../../../data/mainBlockRooms';
import { LAYOUT } from './footprint';
import { LETTERING, LOBBY_ART, type LobbyArt } from './lobbyAtlas';

/** The lines of a hanging wing sign, as printed: "G01 - CONFERENCE HALL", a second use of the same room on a line of its own under it */
export function signLines({ rooms, unnumbered }: WingRooms): string[] {
  return [
    ...rooms.flatMap(({ no, name }) => (name ? name.split(' / ').map((n, i) => (i ? `          ${n}` : `${no} - ${n}`)) : [no])),
    ...unnumbered,
  ].map((l) => l.toUpperCase());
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
      fill(right ? '#5a6776' : '#6a7787', x, y0, w, band + 1);
      leaf(x + (right ? 20 : 150), y0 + 8, w - 170, band - 16, 70, right ? '#647182' : '#748293');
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
        lines.forEach((t, j) => text(t, right ? at - 16 : at + tag + 16, y1 + row / 2 + (j - (lines.length - 1) / 2) * step + 2, room, 28, '#ffffff', 500, right ? 'right' : 'left'));
      });
    });
  }

  // ---- The wing signs: the wing on white, its rooms on its own colour
  const wingSign = (wing: Wing) => {
    const { x, y, w, h } = box(`sign${wing}`);
    fill('#fcfcfa', x, y, w, h);
    const left = 330;
    text(wing, x + left / 2, y + 120, 220, 210, WING_COLOURS[wing], 700, 'center');
    text('wing', x + left / 2, y + 232, 220, 72, '#3a3f45', 600, 'center');
    text('GROUND', x + left / 2, y + 338, left - 60, 62, '#3a3f45', 600, 'center');
    text('FLOOR', x + left / 2, y + 402, left - 60, 62, '#3a3f45', 600, 'center');
    leaf(x + left, y + 12, w - left - 12, h - 24, 100, WING_COLOURS[wing]);
    const lines = signLines(DIRECTORY.G[wing]);
    const step = Math.min(58, (h - 60) / lines.length);
    const top = y + h / 2 - (step * (lines.length - 1)) / 2;
    lines.forEach((t, i) => text(t, x + left + 52, top + i * step, w - left - 84, Math.min(39, step - 1), '#ffffff', 600));
  };
  WING_IDS.forEach(wingSign);

  // ---- Plates
  for (const [id, n] of [['lift1', 1], ['lift2', 2]] as const) {
    const { x, y, w, h } = box(id);
    fill('#fbfbf9', x, y, w, h);
    leaf(x + 6, y + 6, 92, h - 12, 26, '#74b2dd');
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeRect(x + 18, y + 22, 68, h - 44);
    // somebody in a lift, and the two arrows
    disc(x + 38, y + 38, 7, '#ffffff');
    fill('#ffffff', x + 30, y + 47, 16, 24);
    fill('#ffffff', x + 33, y + 70, 10, 14);
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(x + 54, y + 56 + s * 6);
      ctx.lineTo(x + 80, y + 56 + s * 6);
      ctx.lineTo(x + 67, y + 56 + s * 22);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }
    text(`LIFT ${n}`, x + 158, y + h / 2 + 2, 108, 44, '#2c2a28', 700, 'center');
  }
  {
    const { x, y, w, h } = box('indicator');
    fill('#101114', x, y, w, h);
    text('G', x + w / 2 + 18, y + h / 2 + 4, 80, 84, '#ff3b2c', 700, 'center');
    ctx.fillStyle = '#ff3b2c';
    ctx.beginPath();
    ctx.moveTo(x + 24, y + 66);
    ctx.lineTo(x + 58, y + 66);
    ctx.lineTo(x + 41, y + 38);
    ctx.fill();
  }
  {
    const { x, y, w, h } = box('reception');
    fill('#1c1e22', x, y, w, h);
    text('RECEPTION', x + w / 2, y + h / 2 + 2, w - 30, 62, '#e9e4d6', 600, 'center');
  }
  {
    const { x, y, w, h } = box('call');
    fill('#e9e0c8', x, y, w, h);
    ctx.strokeStyle = '#b7ad92';
    ctx.lineWidth = 5;
    ctx.strokeRect(x + 5, y + 5, w - 10, h - 10);
    for (const [cy, s] of [[50, -1], [110, 1]] as const) {
      disc(x + w / 2, y + cy, 22, '#c8cdd0');
      ctx.fillStyle = '#a82a20';
      ctx.beginPath();
      ctx.moveTo(x + w / 2 - 11, y + cy - s * 6);
      ctx.lineTo(x + w / 2 + 11, y + cy - s * 6);
      ctx.lineTo(x + w / 2, y + cy + s * 10);
      ctx.fill();
    }
  }
  {
    const { x, y, w, h } = box('soon');
    fill('#2b2f36', x, y, w, h);
    ctx.strokeStyle = '#e9c21e';
    ctx.lineWidth = 6;
    ctx.strokeRect(x + 12, y + 12, w - 24, h - 24);
    text('COMING SOON', x + w / 2, y + h / 2 + 2, w - 90, 92, '#fbf6e4', 700, 'center');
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
      for (const [dx, dy, colour] of [[3, 4, 'rgba(60, 42, 14, 0.55)'], [0, 0, '#a87c2c']] as const) {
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
    fill('rgba(205, 226, 230, 0.09)', x, y, w, h);
    // two slanting sheens, as glass has at any angle
    for (const [off, wide, a] of [[0.05, 0.5, 0.1], [0.7, 0.22, 0.07]] as const) {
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

import type { TierId } from '../../core/activities/penFight/bots';
import { tierById } from '../../core/activities/penFight/bots';
import { voice, type BragKind, type Copy, type Vibe } from '../../core/copy/dictionary';
import { BENCH_RANKS, penById, type PenId, type PenSpec } from '../../core/data/pens';
import { CANARY, CRIMSON, DISPLAY, INK, PAPER, SHARE_SIZE, TEXT, fit, shareImage, write, type Ctx, type ShareOutcome } from '../shareImage';

export interface Brag {
  player: string;
  tier: TierId;
  score: [number, number];
  pen: PenId;
  rank: number;
  streak: number;
  /** chooses among the brag lines, so that a switch of language keeps the line */
  pick: number;
}

/** A run of wins says more than how the last one went */
export const bragKind = ({ score, streak }: Pick<Brag, 'score' | 'streak'>): BragKind => (streak >= 3 ? 'streak' : score[1] === 0 ? 'sweep' : 'decider');

/** A pen seen from above, tip to the right, centred on the origin */
function drawPen(ctx: Ctx, pen: PenSpec, ink: string, length: number): void {
  const w = (pen.radius / pen.half) * length * 1.15;
  const bar = (from: number, to: number, colour: string, h = w) => {
    ctx.fillStyle = colour;
    ctx.fillRect((from * length) / 2, -h / 2, ((to - from) * length) / 2, h);
  };
  const metal = pen.id === 'metal';
  bar(-1, -0.9, INK, w * 0.7);
  bar(-0.9, 0.94, metal || pen.id === 'gel' ? ink : PAPER);
  if (pen.id === 'ballpoint' || pen.id === 'marker') bar(0.14, 0.94, ink, w * 1.1);
  if (pen.id === 'gel') bar(0.3, 0.76, INK, w * 1.08);
  if (pen.id === 'marker') bar(-0.66, -0.06, ink);
  if (metal) bar(-0.1, 0, INK, w * 1.06);
  bar(0.94, 1, metal || pen.id === 'gel' ? '#c9cfd2' : ink, w * 0.6);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.fillRect(-length * 0.45, -w * 0.3, length * 0.92, w * 0.16);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fillRect(length * 0.1, w * 0.12, length * 0.32, w * 0.16); // clip
}

/** Vertical 9:16 card after a win. Like the story card, it keeps the top 220 and the bottom 250 pixels free of anything important */
export function drawBragCard(ctx: Ctx, brag: Brag, vibe: Vibe, copy: Copy): void {
  const { width: W, height: H } = SHARE_SIZE;
  const M = 84;
  const inner = W - M * 2;
  const text = copy.penFight.card;
  const tier = tierById(brag.tier);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = CRIMSON;
  ctx.fillRect(0, 0, W, H);

  write(ctx, fit(ctx, text.title.toUpperCase(), 800, DISPLAY, inner, 190, 176, 80, 1.05), M, 226, CANARY);
  const below = write(ctx, fit(ctx, text.headline(brag.player), 800, DISPLAY, inner, 168, 82, 44, 1.04), M, 410, '#ffffff');
  const boasts = text.brag[bragKind(brag)];
  write(ctx, fit(ctx, boasts[brag.pick % boasts.length], 600, TEXT, inner, 676 - below - 14, 40, 24, 1.2), M, below + 14, PAPER);

  // The bench from above, with the rival's pen on its way over the edge
  const top = 690;
  const bench = { x: M, y: top, w: inner, h: 560 };
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.fillRect(bench.x + 14, bench.y + 22, bench.w, bench.h);
  ctx.fillStyle = '#8f574c';
  ctx.fillRect(bench.x, bench.y, bench.w, bench.h);
  ctx.strokeStyle = 'rgba(244, 239, 226, 0.75)';
  ctx.lineWidth = 5;
  ctx.strokeRect(bench.x + 34, bench.y + 34, bench.w - 68, bench.h - 68);
  ctx.beginPath();
  ctx.moveTo(W / 2, bench.y + 34);
  ctx.lineTo(W / 2, bench.y + bench.h - 34);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W / 2, bench.y + bench.h / 2, 78, 0, Math.PI * 2);
  ctx.stroke();
  const pens: Array<[PenSpec, string, number, number, number]> = [
    [penById(brag.pen), penById(brag.pen).ink[0], W * 0.4, bench.y + bench.h * 0.6, -0.5],
    [penById(tier.pen), penById(tier.pen).ink[1], W - M - 6, bench.y + 70, 0.75],
  ];
  for (const [pen, ink, x, y, turn] of pens) {
    ctx.save();
    ctx.translate(x + 8, y + 14);
    ctx.rotate(turn);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.fillRect(-205, -20, 410, 40);
    ctx.restore();
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    drawPen(ctx, pen, ink, 430);
    ctx.restore();
  }

  // Score in front of the bench edge
  const y = bench.y + bench.h + 44;
  const score = `${brag.score[0]}-${brag.score[1]}`;
  ctx.font = `800 170px ${DISPLAY}`;
  const scoreWidth = ctx.measureText(score).width;
  ctx.fillStyle = CANARY;
  ctx.fillText(score, M, y + 140);
  const side = M + scoreWidth + 44;
  const room = W - M - side;
  const lines = [text.against(voice(tier.name, vibe)), text.withPen(voice(penById(brag.pen).name, vibe)), `${copy.penFight.rank}: ${voice(BENCH_RANKS[brag.rank].title, vibe)}`];
  let line = y + 4;
  for (const [i, l] of lines.entries()) line = write(ctx, fit(ctx, l, i ? 600 : 800, i ? TEXT : DISPLAY, room, 56, i ? 36 : 46, 22, 1.22), side, line, '#ffffff') + 4;
  if (brag.streak > 1) {
    const streak = fit(ctx, copy.penFight.streak(brag.streak), 800, TEXT, inner, 50, 38, 26, 1.2);
    ctx.font = streak.font;
    ctx.fillStyle = PAPER;
    ctx.fillRect(M, y + 176, ctx.measureText(streak.lines[0]).width + 48, 66);
    write(ctx, streak, M + 24, y + 186, INK);
  }

  const foot = H - 250;
  ctx.fillStyle = INK;
  ctx.fillRect(0, foot - 122, W, H - foot + 122);
  write(ctx, fit(ctx, text.dare, 800, DISPLAY, inner, 60, 50, 28, 1.1), M, foot - 98, CANARY);
  write(ctx, fit(ctx, text.footer, 600, TEXT, inner, 46, 32, 20, 1.2), M, foot - 32, '#ffffff');
}

export const shareBrag = (brag: Brag, vibe: Vibe, copy: Copy, isTouchDevice: boolean): Promise<ShareOutcome> =>
  shareImage('mvit-pen-fight.png', copy.penFight.card.text(voice(tierById(brag.tier).name, vibe)), isTouchDevice, (ctx) => drawBragCard(ctx, brag, vibe, copy));

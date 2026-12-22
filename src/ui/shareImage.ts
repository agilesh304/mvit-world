/** Vertical 9:16 story images, shared by the newspaper and the games: layout helpers, and the way out to WhatsApp or Instagram */
export const SHARE_SIZE = { width: 1080, height: 1920 };
export const PAPER = '#eceae3';
export const INK = '#1b1d1f';
export const CANARY = '#f0c51c';
export const CRIMSON = '#a3173a';
export const DISPLAY = '"Bricolage Grotesque", "Segoe UI", Roboto, sans-serif';
export const TEXT = '"DM Sans", "Segoe UI", Roboto, sans-serif';

export type Ctx = CanvasRenderingContext2D;

function wrap(ctx: Ctx, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const longer = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(longer).width > width) {
      lines.push(line);
      line = word;
    } else line = longer;
  }
  if (line) lines.push(line);
  return lines;
}

interface Block {
  lines: string[];
  size: number;
  leading: number;
  height: number;
  font: string;
}

/** Largest size at which the text fits the box */
export function fit(ctx: Ctx, text: string, weight: number, family: string, width: number, maxHeight: number, from: number, to: number, spacing: number): Block {
  for (let size = from; ; size -= 2) {
    const font = `${weight} ${size}px ${family}`;
    ctx.font = font;
    const lines = wrap(ctx, text, width);
    const leading = size * spacing;
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
    if ((lines.length * leading <= maxHeight && widest <= width) || size <= to) return { lines, size, leading, height: lines.length * leading, font };
  }
}

export function write(ctx: Ctx, block: Block, x: number, y: number, colour: string): number {
  ctx.font = block.font;
  ctx.fillStyle = colour;
  block.lines.forEach((l, i) => ctx.fillText(l, x, y + block.size * 0.86 + i * block.leading));
  return y + block.height;
}

export type ShareOutcome = 'shared' | 'saved' | 'cancelled';

/**
 * Draws the card, then opens the share sheet on phones and downloads a PNG everywhere else. `link` goes along with the picture; after a download
 * the text and the link are on the clipboard, ready to paste next to it
 */
export async function shareImage(fileName: string, text: string, isTouchDevice: boolean, draw: (ctx: Ctx) => void, link?: string): Promise<ShareOutcome> {
  // A canvas does not wait for web fonts by itself. If they cannot load (offline), the system font is used
  await Promise.all([document.fonts.load('800 100px "Bricolage Grotesque"'), document.fonts.load('600 40px "DM Sans"')]).catch(() => undefined);
  const canvas = document.createElement('canvas');
  canvas.width = SHARE_SIZE.width;
  canvas.height = SHARE_SIZE.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No 2D canvas');
  draw(ctx);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
  if (!blob) throw new Error('The image is empty');
  return shareFile(blob, fileName, text, isTouchDevice, link);
}

/**
 * A picture that is ready (Selfie Mode makes it before the tap, so the tap that shares is still fresh for iOS): the share sheet on phones,
 * a download everywhere else
 */
export async function shareFile(blob: Blob, fileName: string, text: string, isTouchDevice: boolean, link?: string): Promise<ShareOutcome> {
  const file = new File([blob], fileName, { type: blob.type || 'image/png' });

  if (isTouchDevice && navigator.canShare?.({ files: [file] })) {
    try {
      const data: ShareData = { files: [file], ...(text && { text }), ...(link && { url: link }) };
      // some phones take a picture and a text but not a link of its own: then it goes into the text
      await navigator.share(!link || navigator.canShare(data) ? data : { files: [file], text: `${text} ${link}` });
      return 'shared';
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return 'cancelled';
      // the sheet was refused: fall through to a download
    }
  }
  if (link) await navigator.clipboard?.writeText(`${text} ${link}`).catch(() => undefined);
  downloadBlob(blob, file.name);
  return 'saved';
}

/** Saves the picture as a file (on a phone the browser asks where) */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

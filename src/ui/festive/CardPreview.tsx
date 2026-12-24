import React, { useEffect, useRef } from 'react';
import { DISPLAY, SHARE_SIZE, TEXT, type Ctx } from '../shareImage';

/** A share card in small, before it is shared: the same drawing, on a sheet a third the size */
const SCALE = 0.42;
export const CardPreview: React.FC<{ label: string; draw: (ctx: Ctx) => void; className?: string }> = ({ label, draw, className = '' }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let gone = false;
    const paint = () => {
      const ctx = gone ? null : canvas.current?.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
      draw(ctx);
    };
    paint();
    // a canvas does not wait for web fonts by itself: once more when they are in
    void Promise.all([document.fonts.load(`800 100px ${DISPLAY}`), document.fonts.load(`600 40px ${TEXT}`)]).then(paint, () => undefined);
    return () => {
      gone = true;
    };
  }, [draw]);
  return <canvas ref={canvas} role="img" aria-label={label} className={`card-preview ${className}`} width={Math.round(SHARE_SIZE.width * SCALE)} height={Math.round(SHARE_SIZE.height * SCALE)} />;
};

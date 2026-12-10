import React, { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';

export interface DebugTelemetry {
  fps: number;
  calls: number;
  triangles: number;
  playerX: number;
  playerY: number;
  playerZ: number;
}

export const DebugProbe: React.FC<{
  enabled: boolean;
  onSample: (calls: number, triangles: number, fps: number) => void;
}> = ({ enabled, onSample }) => {
  const { gl } = useThree();
  const accumTime = useRef(0);
  const frames = useRef(0);
  const lastValidCalls = useRef(0);
  const lastValidTris = useRef(0);

  useFrame((_, delta) => {
    if (!enabled) return;
    if (gl.info.render.calls > 4) {
      lastValidCalls.current = gl.info.render.calls;
      lastValidTris.current = gl.info.render.triangles;
    }
    accumTime.current += delta;
    frames.current += 1;
    if (accumTime.current >= 0.35) {
      const fps = Math.round(frames.current / accumTime.current);
      const calls = gl.info.render.calls > 4 ? gl.info.render.calls : lastValidCalls.current;
      const tris = gl.info.render.calls > 4 ? gl.info.render.triangles : lastValidTris.current;
      onSample(calls, tris, fps);
      accumTime.current = 0;
      frames.current = 0;
    }
  });

  return null;
};

interface DebugOverlayProps {
  enabled: boolean;
  telemetry: DebugTelemetry;
  seasonId: string;
  timeLabel: string;
  lowSpec: boolean;
  dpr: [number, number];
}

export const DebugOverlay: React.FC<DebugOverlayProps> = ({
  enabled,
  telemetry,
  seasonId,
  timeLabel,
  lowSpec,
  dpr,
}) => {
  if (!enabled) return null;

  const overBudget = telemetry.calls > 60;

  return (
    <div className="pointer-events-none fixed bottom-3 left-3 z-30 rounded-2xl border border-white/25 bg-[#14171f]/82 px-3.5 py-2.5 font-mono text-[11px] leading-relaxed text-[#f1f5f9] shadow-lg backdrop-blur-md">
      <div className="mb-1 flex items-center justify-between gap-4 border-b border-white/15 pb-1 text-[10px] font-bold tracking-wider text-[#94a3b8] uppercase">
        <span>MVIT Debug</span>
        <span>{seasonId}</span>
      </div>
      <div>
        FPS: <span className="font-bold text-emerald-300">{telemetry.fps}</span> · DPR:{' '}
        <span>{dpr[1]}</span> · LowSpec: <span>{String(lowSpec)}</span>
      </div>
      <div>
        Draw Calls:{' '}
        <span className={overBudget ? 'font-bold text-rose-400' : 'font-bold text-sky-300'}>
          {telemetry.calls}
        </span>{' '}
        / 60 · Tris: <span className="text-amber-200">{telemetry.triangles.toLocaleString()}</span>
      </div>
      <div>
        Pos: ({telemetry.playerX.toFixed(1)}, {telemetry.playerY.toFixed(1)},{' '}
        {telemetry.playerZ.toFixed(1)}) · {timeLabel}
      </div>
    </div>
  );
};

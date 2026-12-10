import React from 'react';
import { Joystick, VirtualButton } from 'bvhecctrl';
import type { CampusNPC } from '../npcs/mockRoster';

interface MobileControlsProps {
  visible: boolean;
  nearestNpc: CampusNPC | null;
  onInteractNpc: (npc: CampusNPC) => void;
}

export const MobileControls: React.FC<MobileControlsProps> = ({
  visible,
  nearestNpc,
  onInteractNpc,
}) => {
  if (!visible) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-20">
      <Joystick
        joystickMaxRadius={42}
        joystickWrapperStyle={{
          left: '20px',
          bottom: '22px',
          width: '124px',
          height: '124px',
        }}
        joystickBaseStyle={{
          width: '94px',
          height: '94px',
          background: 'rgba(252, 249, 244, 0.32)',
          border: '1.5px solid rgba(255, 255, 255, 0.55)',
          backdropFilter: 'blur(8px)',
        }}
        joystickKnobStyle={{
          width: '44px',
          height: '44px',
          background: 'rgba(255, 255, 255, 0.92)',
          boxShadow: '0 4px 12px rgba(0, 0, 0, 0.18)',
        }}
      />

      <VirtualButton
        id="jump"
        label="JUMP"
        buttonWrapperStyle={{
          right: '24px',
          bottom: '28px',
          width: '66px',
          height: '66px',
          background: 'rgba(252, 249, 244, 0.28)',
          border: '1.5px solid rgba(255, 255, 255, 0.55)',
          backdropFilter: 'blur(8px)',
        }}
        buttonCapStyle={{
          width: '50px',
          height: '50px',
          background: 'rgba(255, 255, 255, 0.92)',
          color: '#1f1c18',
          fontSize: '11px',
          fontWeight: 700,
        }}
      />

      {nearestNpc && (
        <button
          type="button"
          onClick={() => onInteractNpc(nearestNpc)}
          className="pointer-events-auto fixed right-6 bottom-28 flex items-center gap-1.5 rounded-full border border-white/60 bg-[#a62632] px-4 py-2 text-xs font-semibold text-white shadow-lg active:scale-95"
        >
          Talk to {nearestNpc.name.split(' ')[0]}
        </button>
      )}
    </div>
  );
};

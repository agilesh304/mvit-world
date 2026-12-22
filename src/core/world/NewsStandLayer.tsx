import React from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import { NEWS_STANDS, STAND_POSTER, STAND_SIZE } from './newsStands';

const TAP_DISTANCE = 18;
/** Tap targets a little larger than the rack and its headline board */
const TAP: [number, number, number] = [STAND_POSTER.width + 0.1, STAND_POSTER.y1 + 0.1, STAND_SIZE.depth + 0.3];

/**
 * Tapping a news stand opens the paper. The racks and their prints belong to the static campus (build/newsStands.ts, campusScene.ts
 * standSigns); an unread paper says NEW on the headline board itself, and nothing floats over a stand
 */
export const NewsStandLayer: React.FC<{ onOpen: () => void }> = ({ onOpen }) => {
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 6 || e.distance > TAP_DISTANCE) return; // a camera drag that ended here, or a stand across the campus
    e.stopPropagation();
    onOpen();
  };
  return (
    <group>
      {NEWS_STANDS.map(({ id, position: [x, y, z], rotationY }) => (
        // never drawn
        <mesh key={id} visible={false} position={[x, y + TAP[1] / 2, z]} rotation={[0, rotationY, 0]} onClick={onClick}>
          <boxGeometry args={TAP} />
        </mesh>
      ))}
    </group>
  );
};

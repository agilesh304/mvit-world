import React, { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { CinemaChain } from './cinemaPass';
import { frame } from './frame';

/** How much of a frame's camera movement is smeared: a trace, and none for whoever asked their system for less motion */
const BLUR = 0.4;

/** Mounted, it draws the frame itself (a positive priority takes that from react-three-fiber) through cinemaPass.ts */
const Cinema: React.FC = () => {
  const chain = useMemo(() => new CinemaChain(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : BLUR), []);
  useEffect(() => {
    frame.chain = chain;
    return () => {
      if (frame.chain === chain) frame.chain = null;
      chain.dispose();
    };
  }, [chain]);
  useFrame(({ gl, scene, camera }) => chain.render(gl, scene, camera), 1);
  return null;
};
export default Cinema;

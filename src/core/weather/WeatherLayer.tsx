import React, { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { roamAmbience } from '../audio/ambience';
import { buildCampus } from '../world/build';
import { sharedUniforms } from '../world/materials';
import type { Weather } from './forecast';
import { createRainfall } from './rainfall';
import { roofHeights, roofTexture } from './roofs';

/** Seconds between one far flash behind the clouds and the next, and how long one takes to fade: rare and soft, never a strobe */
export const STORM = { from: 16, to: 42, fade: 0.9, thunder: 2.6 } as const;

let roofed = false;
/** The campus's roofs from above, once a visit, the first time anything is wet */
function putRoofs(): void {
  if (roofed) return;
  roofed = true;
  sharedUniforms.uRoof.value = roofTexture(roofHeights(buildCampus().collider));
}

/** The rain round the camera, and a storm's far flashes with their thunder. What the weather does to the light is the palette's (look.ts) */
export const WeatherLayer: React.FC<{ weather: Weather; high: boolean }> = ({ weather, high }) => {
  const rain = useMemo(() => createRainfall(high), [high]);
  useEffect(() => () => rain.dispose(), [rain]);
  useEffect(() => {
    if (weather.wet > 0) putRoofs();
    rain.set(weather.rain, weather.wind);
  }, [rain, weather]);
  const sky = useMemo(() => ({ next: 6, at: -99, thunder: false }), []);
  useEffect(
    () => () => {
      sharedUniforms.uFlash.value = 0;
    },
    []
  );
  useFrame(({ clock }) => {
    if (weather.kind !== 'storm') return;
    const t = clock.elapsedTime;
    if (sky.at < 0) sky.at = t - STORM.from + sky.next;
    let since = t - sky.at;
    if (since > sky.next) {
      sky.at = t;
      sky.next = STORM.from + Math.random() * (STORM.to - STORM.from);
      sky.thunder = false;
      since = 0;
    }
    if (!sky.thunder && since > STORM.thunder) {
      sky.thunder = true;
      roamAmbience.thunder();
    }
    sharedUniforms.uFlash.value = since < STORM.fade ? Math.min(1, since / 0.08) * (1 - since / STORM.fade) ** 2 : 0;
  });
  return <primitive object={rain.mesh} />;
};

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

import { cloudflare } from "@cloudflare/vite-plugin";
// R3F's store clock on THREE.Timer (three r183+ deprecates THREE.Clock): see the file
import { timerClock } from './scripts/timerClock.mjs';

export default defineConfig({
  plugins: [timerClock(), react(), tailwindcss(), cloudflare()],
  build: {
    target: 'es2020',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-3d': ['three', '@react-three/fiber', '@react-three/drei', 'bvhecctrl'],
        },
      },
    },
  },
});

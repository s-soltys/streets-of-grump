import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const studioEnabled = process.env.VITE_DISABLE_STUDIO !== 'true';

const input: Record<string, string> = {
  main: resolve(__dirname, 'index.html')
};
if (studioEnabled) {
  input.studio = resolve(__dirname, 'studio/index.html');
  input.musicLab = resolve(__dirname, 'music-lab/index.html');
}

export default defineConfig({
  base: './',
  define: {
    __STUDIO_ENABLED__: JSON.stringify(studioEnabled)
  },
  build: {
    assetsInlineLimit: 0,
    target: 'es2022',
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input
    }
  },
  server: {
    port: 5173,
    host: true,
    allowedHosts: true
  },
  preview: {
    port: 4173,
    host: '0.0.0.0',
    allowedHosts: true
  }
});

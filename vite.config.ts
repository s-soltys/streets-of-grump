import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { defineConfig } from 'vite';

const studioEnabled = process.env.VITE_DISABLE_STUDIO !== 'true';

const input: Record<string, string> = {
  main: resolve(__dirname, 'index.html')
};
if (studioEnabled) {
  input.studio = resolve(__dirname, 'studio/index.html');
  input.musicLab = resolve(__dirname, 'music-lab/index.html');
}

function buildId(): string {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7);
  try {
    return execSync('git rev-parse --short=7 HEAD', { cwd: __dirname, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return 'local';
  }
}

/** One short hash over everything in public/assets. */
function assetsId(): string {
  const hash = createHash('sha1');
  const dir = resolve(__dirname, 'public/assets');
  for (const name of readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .sort()) {
    hash.update(readFileSync(name));
  }
  return hash.digest('hex').slice(0, 8);
}

export default defineConfig(({ command }) => ({
  base: './',
  define: {
    __STUDIO_ENABLED__: JSON.stringify(studioEnabled),
    __BUILD_ID__: JSON.stringify(command === 'build' ? buildId() : 'dev'),
    __ASSETS_ID__: JSON.stringify(command === 'build' ? assetsId() : '')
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
}));

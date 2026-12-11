import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { readdirSync, readFileSync } from 'node:fs';
import { privateVinylServer } from './scripts/vinyl-local.mjs';

const directory = path => fileURLToPath(new URL(path, import.meta.url));
const base = process.env.PAGES_BASE || '/';
if (!/^\/(?:[\w.-]+\/)*$/.test(base) || base.split('/').includes('..')) {
  throw new Error('PAGES_BASE must be an absolute path ending in /.');
}

export default defineConfig(({ command, isPreview }) => {
  const privateDirectory = command === 'serve' && !isPreview ? process.env.NEON_VINYL_PRIVATE_DIR : '';
  return {
    root: directory('./apps/static/'),
    base,
    oxc: { jsx: { runtime: 'automatic' } },
    define: {
      __NEON_VINYL_PRIVATE__: Boolean(privateDirectory),
      __NEON_VINYL_PUBLIC_DEMO__: process.env.NEON_VINYL_PUBLIC_DEMO === '1',
    },
    server: { fs: { allow: [directory('./')] } },
    plugins: [
      ...(privateDirectory ? [privateVinylServer(privateDirectory, base)] : []),
      {
        name: 'exhibition-third-party-notices',
        apply: 'build',
        generateBundle() {
          const location = directory('./packages/ui/licenses/');
          const source = readdirSync(location).sort().map(file =>
            file + '\n\n' + readFileSync(new URL('./packages/ui/licenses/' + file, import.meta.url), 'utf8')
          ).join('\n\n---\n\n');
          this.emitFile({ type: 'asset', fileName: 'THIRD-PARTY-NOTICES.txt', source });
        },
      },
    ],
    build: { outDir: directory('./dist/'), emptyOutDir: true, license: { fileName: 'DEPENDENCY-LICENSES.md' } },
  };
});

import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const base = '/iron-talon/';
const walk = (d, p = '') => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f), `${p}${f}/`) : [`${p}${f}`]));

/** Writes sw.js after each build, listing every file so the game works offline after one visit. */
const offline = () => ({
  name: 'offline',
  apply: 'build',
  generateBundle(_, bundle) {
    const files = [...Object.keys(bundle).filter((f) => !f.endsWith('.map')), ...walk('public')].filter((f) => f !== 'index.html').sort();
    const h = createHash('sha256');
    for (const f of Object.values(bundle)) h.update(f.type === 'chunk' ? f.code : f.source);
    for (const f of walk('public')) h.update(readFileSync(join('public', f)));
    const src = readFileSync('scripts/sw.template.js', 'utf8').replace('__VERSION__', h.digest('hex').slice(0, 10)).replace('__FILES__', JSON.stringify([base, ...files.map((f) => base + f)]));
    this.emitFile({ type: 'asset', fileName: 'sw.js', source: src });
  },
});

export default defineConfig({
  base,
  plugins: [offline()],
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
});

import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { packArt } from './scripts/pack-art.ts';

export default defineConfig(async ({command}) => {
  const art = command==='build' ? await packArt() : undefined;
  return {
    define: { __PACKED_ART__: JSON.stringify(art?.manifest ?? {}) },
    plugins: [{
      name: 'market-assets',
      apply: 'build' as const,
      enforce: 'post' as const,
      generateBundle() {
        for (const [fileName,source] of art!.files) this.emitFile({type:'asset',fileName,source});
      },
      // Vite rewrites dynamic import preloads late in generateBundle. Always
      // compress the final bytes, so all three representations are identical.
      async writeBundle(options,bundle) {
        for (const name of Object.keys(bundle)) {
          if (!/\.(js|css|html)$/.test(name)) continue;
          const file=resolve(options.dir!,name);
          const data=await readFile(file);
          await writeFile(file+'.br',brotliCompressSync(data));
          await writeFile(file+'.gz',gzipSync(data));
        }
      },
    }],
    build: { rollupOptions: { input: {
      game: fileURLToPath(new URL('./index.html', import.meta.url)),
      effects: fileURLToPath(new URL('./effects.html', import.meta.url)),
    } } },
  };
});

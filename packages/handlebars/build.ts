import {rm} from 'node:fs/promises';
import type {BuildConfig} from 'bun';

const config: BuildConfig = {
  entrypoints: ['./src/index.ts'],
  outdir: './dist',
  target: 'node',
  external: ['hono', 'handlebars'],
};

await rm('./dist', {recursive: true, force: true});

await Promise.all([
  Bun.build({...config, format: 'esm', naming: '[name].js'}),
  Bun.build({...config, format: 'cjs', naming: '[name].cjs'}),
]);

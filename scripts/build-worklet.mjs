// Compiles the AudioWorklet (and the engine it embeds) into a single file, served as is.
// Usage: node scripts/build-worklet.mjs [--watch] [--minify]
import * as esbuild from 'esbuild';
import { rmSync } from 'node:fs';

const watch = process.argv.includes('--watch');
const minify = process.argv.includes('--minify');

const options = {
  entryPoints: ['src/worklet/bruine-processor.ts'],
  outfile: 'public/worklet/bruine-processor.js',
  bundle: true,
  format: 'iife',
  target: 'es2020',
  minify,
  sourcemap: !minify,
  logLevel: 'info',
};

// Start from a clean folder (no stale source map in the production build)
rmSync('public/worklet', { recursive: true, force: true });

if (watch) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
} else {
  await esbuild.build(options);
}

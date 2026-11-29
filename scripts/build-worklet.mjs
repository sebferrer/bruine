// Compile l'AudioWorklet (et le moteur qu'il embarque) en un seul fichier servi tel quel.
// Usage : node scripts/build-worklet.mjs [--watch] [--minify]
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

// Repartir d'un dossier propre (pas de vieille carte de sources dans le build de production)
rmSync('public/worklet', { recursive: true, force: true });

if (watch) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
} else {
  await esbuild.build(options);
}

// Développement : recompile l'AudioWorklet à chaque modification et lance ng serve.
import * as esbuild from 'esbuild';
import { spawn } from 'node:child_process';

const ctx = await esbuild.context({
  entryPoints: ['src/worklet/bruine-processor.ts'],
  outfile: 'public/worklet/bruine-processor.js',
  bundle: true,
  format: 'iife',
  target: 'es2020',
  sourcemap: true,
  logLevel: 'info',
});
await ctx.rebuild();
await ctx.watch();

const args = ['serve', ...process.argv.slice(2)];
const ng = spawn('npx', ['ng', ...args], { stdio: 'inherit', shell: true });
ng.on('exit', async (code) => {
  await ctx.dispose();
  process.exit(code ?? 0);
});

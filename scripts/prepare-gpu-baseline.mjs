// Temporary baseline modules for the real-browser A/B check; never shipped.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const ref = process.argv[2] || '218913b';
for (const name of ['renderer', 'shaders']) {
  let source = execFileSync('git', ['show', `${ref}:src/render/${name}.ts`], { encoding: 'utf8' });
  if (name === 'renderer') source = source.replace('from "./shaders"', 'from "./shaders-baseline"');
  writeFileSync(new URL(`../src/render/${name}-baseline.ts`, import.meta.url), source);
}
console.log(`GPU baseline: ${ref}`);

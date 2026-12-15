/* Runs what the program does with every tool that is in the build (test/tools/without.ts): a project of every recipe
   of every size of the New Project wizard, and every example, opened with every level and document read, failing on
   any error that is logged. test/tools/removable.mjs runs it in each copy of the sources without a tool.

   node test/tools/run-without.mjs */
import '../git-settings.mjs';
import { build } from 'esbuild';
import { toolSources } from '../../scripts/tools.mjs';
import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { join } from 'node:path';

/* inside the repository, so that what is bundled finds its packages */
const out = 'test/out/without';
try {
  await build({
    entryPoints: { without: 'test/tools/without.ts' },
    outdir: out,
    bundle: true,
    plugins: [toolSources()],
    resolveExtensions: ['.ts', '.tsx', '.mjs', '.js', '.json'],
    packages: 'external',
    platform: 'node',
    format: 'esm',
    target: 'node22',
    sourcemap: 'inline',
    logLevel: 'warning',
    outExtension: { '.js': '.mjs' },
  });
  const run = spawnSync(process.execPath, ['--enable-source-maps', join(out, 'without.mjs')], { stdio: 'inherit' });
  process.exitCode = run.status ?? 1;
} finally {
  rmSync(out, { recursive: true, force: true });
}

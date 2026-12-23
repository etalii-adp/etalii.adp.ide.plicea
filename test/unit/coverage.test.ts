/* The coverage of the tests is told in lines of the sources (test/coverage/measured.mjs): of a bundle Node ran, the
   lines that ran are those of the source it was made from, and no others. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { build } from 'esbuild';
import { addRan, linesOf } from '../coverage/measured.mjs';

const FOLDER = resolve('test/out/coverage-test');
const SOURCE = `import { basename } from 'node:path';
/* a comment */
interface Named {
  name: string;
}
export function ran(one: Named): string {
  if (!one.name) {
    return 'nothing';
  }
  return basename(one.name);
}
export function never(): number {
  return 1;
}
const later = () => {
  throw new Error('not called');
};
console.log(ran({ name: 'a/b' }), typeof later, typeof never);
`;

test('a line of a source is covered where it ran, and only a line that runs something counts', async () => {
  rmSync(FOLDER, { recursive: true, force: true });
  mkdirSync(join(FOLDER, 'made'), { recursive: true });
  writeFileSync(join(FOLDER, 'source.ts'), SOURCE);
  const made = join(FOLDER, 'made', 'bundle.mjs');
  await build({
    entryPoints: [join(FOLDER, 'source.ts')],
    outfile: made,
    bundle: true,
    platform: 'node',
    format: 'esm',
    sourcemap: 'external',
  });
  const said = join(FOLDER, 'said');
  execFileSync(process.execPath, [made], { env: { ...process.env, NODE_V8_COVERAGE: said } });
  const ran = new Map<string, Map<number, number>>();
  for (const file of readdirSync(said)) {
    addRan(ran, JSON.parse(readFileSync(join(said, file), 'utf8')));
  }
  const counted = linesOf(join(FOLDER, 'source.ts'));
  assert.deepEqual(counted, [6, 7, 8, 10, 12, 13, 15, 16, 18]);
  const lines = ran.get('source.ts');
  assert.deepEqual(
    counted.filter(line => lines?.get(line)),
    [6, 7, 10, 15, 18],
  );
  rmSync(FOLDER, { recursive: true, force: true });
});

/* Compares two traces: node diff.mjs a.json b.json [how many to show]. A trace whose name ends in .br is read as
   brotli, which is how the trace of the stable state is kept (docs/tools.md, "The stable state").

   Where an allowed.json is beside the first trace, a difference its entries explain is counted and not shown, and
   only another one makes the comparison fail (allowed.mjs says what an entry is). */
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { brotliDecompressSync } from 'node:zlib';
import { explained, forSystem } from './allowed.mjs';
import { inWords, normalise } from './walk.mjs';

const [a, b, show = '12'] = process.argv.slice(2);
const text = async f =>
  f.endsWith('.br') ? brotliDecompressSync(await readFile(f)).toString('utf8') : readFile(f, 'utf8');
const load = async f => normalise(JSON.parse(await text(f)));
const rules = join(dirname(a), 'allowed.json');
const allowed = forSystem(existsSync(rules) ? JSON.parse(await readFile(rules, 'utf8')) : [], process.platform);
const found = explained(allowed, await load(a), await load(b));
const others = found.filter(one => !one.meant.length);
console.log(others.length + ' differences');
for (const rule of allowed) {
  const count = found.filter(one => one.meant.includes(rule)).length;
  if (count) {
    console.log(`and ${count} that are meant: ${rule.why}`);
  }
}
console.log(
  others
    .slice(0, Number(show))
    .map(one => inWords(one.left ?? one, 300))
    .join('\n'),
);
process.exit(others.length ? 1 : 0);

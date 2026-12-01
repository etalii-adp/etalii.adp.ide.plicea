/* Compares two traces: node diff.mjs a.json b.json [how many to show]. A trace whose name ends in .br is read as
   brotli, which is how the trace of the stable state is kept (README.md, "The stable state").

   Where an allowed.json is beside the first trace, a difference it names is counted and not shown, and only another
   one makes the comparison fail. An entry of it names a field of a step, a pattern both sides match from their start,
   and why the difference is one that is meant. */
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { brotliDecompressSync } from 'node:zlib';
import { differences, inWords, normalise } from './walk.mjs';

const [a, b, show = '12'] = process.argv.slice(2);
const text = async f =>
  f.endsWith('.br') ? brotliDecompressSync(await readFile(f)).toString('utf8') : readFile(f, 'utf8');
const load = async f => normalise(JSON.parse(await text(f)));
const rules = join(dirname(a), 'allowed.json');
const allowed = existsSync(rules) ? JSON.parse(await readFile(rules, 'utf8')) : [];
const meant = found =>
  allowed.find(
    rule => rule.field === found.field && [found.a, found.b].every(side => new RegExp(rule.both).test(side)),
  );

const found = differences(await load(a), await load(b));
const others = found.filter(one => !meant(one));
console.log(others.length + ' differences');
for (const rule of allowed) {
  const count = found.filter(one => meant(one) === rule).length;
  if (count) console.log(`and ${count} that are meant: ${rule.why}`);
}
console.log(
  others
    .slice(0, Number(show))
    .map(one => inWords(one, 300))
    .join('\n'),
);
process.exit(others.length ? 1 : 0);

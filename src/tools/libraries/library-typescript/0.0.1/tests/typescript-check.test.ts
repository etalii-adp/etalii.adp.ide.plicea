/* The types of a folder's files checked (etalii.adp spec 124, contracts/library-typescript.md): the same faults at the same
   places as the compiler run by hand says, with none missing and none added (SC-003). */
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { checkTypeScript, type TypeScriptChecked } from '../check';
import type { CheckAsked } from '../work';
import { byHand, checkedAt, laid, names, placed, record, setOf } from './sets';

const lines = ({ findings }: TypeScriptChecked): string[] =>
  findings
    .filter(one => one.code)
    .map(one => `${one.path}${one.line ? `(${one.line},${one.column})` : ''}: ${one.code}: ${one.message}`)
    .sort();

test('the faults are those the compiler run by hand says', async () => {
  for (const name of await names()) {
    const set = await setOf(name);
    const folder = await laid(set);
    if (process.env.RECORD_SETS) {
      await record(name, await byHand(folder));
    }
    const { faults, missing = [] } = await setOf(name);
    const checked = await checkTypeScript(checkedAt(folder).checked);
    assert.ok(faults.length, `${name}: nothing is recorded`);
    assert.deepEqual(
      lines(checked),
      faults.filter(one => !missing.some(of => one.includes(`TS7016`) && one.includes(`'${of}'`))),
      name,
    );
    assert.deepEqual(checked.missing, missing, name);
    assert.equal(checked.version, '6.0.3');
    assert.equal(checked.errors, lines(checked).length, name);
  }
});

test('an edit is checked with what was read before', async () => {
  const folder = await placed({
    'tsconfig.json': '{ "compilerOptions": { "strict": true, "types": [] } }',
    'a.ts': 'export const a = 1;\n',
    'b.ts': "import { a } from './a';\nexport const b: number = a;\n",
  });
  const first = checkedAt(folder);
  assert.deepEqual(lines(await checkTypeScript(first.checked)), []);
  await writeFile(join(folder, 'a.ts'), "export const a = 'one';\n");
  const second = checkedAt(folder);
  assert.deepEqual(lines(await checkTypeScript(second.checked)), [
    "b.ts(2,14): TS2322: Type 'string' is not assignable to type 'number'.",
  ]);
  /* everything the first read is read again, so that a change of any of it starts a check; one file is handed over */
  assert.ok(second.read.includes('b.ts'));
  assert.equal(second.asked.length, 1);
  assert.deepEqual(Object.keys((second.asked[0] as CheckAsked).held), ['a.ts']);
  /* a file that comes is found by the name that led nowhere */
  await writeFile(join(folder, 'b.ts'), "import { c } from './c';\nexport const b: number = c;\n");
  assert.match(lines(await checkTypeScript(checkedAt(folder).checked)).join(), /TS2307/);
  await writeFile(join(folder, 'c.ts'), 'export const c = 1;\n');
  assert.deepEqual(lines(await checkTypeScript(checkedAt(folder).checked)), []);
});

test('a compiler that was started anew is handed everything again', async () => {
  const folder = await placed({ 'a.ts': 'export const a: string = 1;\n' });
  await checkTypeScript(checkedAt(folder, 'lost').checked);
  /* the folders whose programs are kept are few, so the first is let go of */
  for (const other of ['o1', 'o2', 'o3', 'o4']) {
    await checkTypeScript(checkedAt(folder, other).checked);
  }
  const again = checkedAt(folder, 'lost');
  assert.deepEqual(lines(await checkTypeScript(again.checked)), [
    "a.ts(1,14): TS2322: Type 'number' is not assignable to type 'string'.",
  ]);
  assert.ok(again.asked.length > 1);
});

test('a folder that makes more faults than are listed says how many more', async () => {
  const text = Array.from({ length: 510 }, (_, at) => `export const a${at}: string = 1;`).join('\n');
  const checked = await checkTypeScript(checkedAt(await placed({ 'a.ts': text })).checked);
  assert.equal(checked.errors, 510);
  assert.equal(checked.findings.length, 501);
  assert.equal(checked.findings.at(-1)?.message, '10 more faults are not listed.');
});

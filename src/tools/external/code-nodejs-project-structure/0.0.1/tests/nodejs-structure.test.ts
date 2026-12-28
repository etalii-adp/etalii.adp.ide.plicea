/* What the tool states to the library of the project structures (model/language.ts), as the page and the service have it: a new
   canvas and what the agent puts on it from a TypeScript file is one the tool reads, its file is YAML that says what it is,
   and the check of a file holds it to the source. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { userTools } from '../../../../../core/loader/set';
import { form } from '../disk/disk';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { isSourcePath } from '../../../../libraries/library-project-structure/0.0.1/language';
import { language } from '../format/language';
import { agent, checks } from '../service/service';
import { kind } from '../tool';
import { standIn } from '../../../../../../test/support/stand-in';
import { present } from '../../../../../core/platform/present';

const reads = present(userTools().reads['code-nodejs-project-structure'], 'userTools().reads.node');
const SOURCE = 'export class Store { find() {} }\n';
const files = { bytes: () => Promise.resolve(new TextEncoder().encode(SOURCE)) };

test('the language names the kind of the tool, and a new canvas is one it reads', () => {
  assert.equal(language.kind, kind.name);
  assert.equal(language.fileKind, `adp/${kind.name}@0.0.1`);
  assert.equal(reads(newExampleFile()), undefined);
  assert.equal(reads(newEmptyFile()), undefined);
});

test('a file is source where nobody installed or built it and it holds more than types alone', () => {
  for (const path of ['src/store.ts', 'store.d.test.ts', 'builder/a.mjs', 'a.d.ts.ts']) {
    assert.equal(isSourcePath(language, path), true, path);
  }
  for (const path of ['node_modules/a/b.js', 'app/dist/a.js', 'store.d.ts', 'src/store.D.MTS', '.next/a.js']) {
    assert.equal(isSourcePath(language, path), false, path);
  }
});

test('a type the agent adds is read from its file, kept as YAML, and missed once the file does not declare it', async () => {
  const add = agent.functions.find(fn => fn.name === 'add_types');
  assert.ok(add?.prepares);
  const args = { types: [{ type: 'Store', file: 'src/outage.ts' }] };
  const done = add.run(newEmptyFile(), args, { prepared: await add.prepares(newEmptyFile(), args, files) });
  const doc = done.document;
  const one = doc?.elements[0];
  assert.ok(doc && one?.is === 'type');
  assert.deepEqual([one.type, one.form, one.file], ['Store', 'class', 'src/outage.ts']);
  const text = form.write(
    standIn<Parameters<typeof form.write>[0]>({ header: [], id: 'x', name: 'Structure', kind: language.fileKind }),
    doc,
  );
  assert.match(text, /^id: x\nname: "Structure"\nkind: adp\//);
  assert.deepEqual(agent.read(text), doc);
  const checked = (source: string) =>
    checks(standIn<Parameters<typeof checks>[0]>({ text, document: doc, beside: () => Promise.resolve(source) }));
  assert.deepEqual(await checked(SOURCE), []);
  assert.equal((await checked('')).length, 1);
});

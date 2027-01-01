/* The ADP languages (etalii.adp spec 126, story 7, FR-040, SC-005): the copies of the schemas are as their record
   says, every file of an ending is held to the part of its language's schema that it is, no example of those languages
   in the specifications of ADP has a finding (read from the clone of etalii.adp beside this repository, or the folder
   ETALII_ADP names), and what a person changes wrongly in one is found where it is, described and completed. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { ETALII_ADP, fromEtaliiAdp } from '../../../../../../test/unit/etalii-adp';
import type { LanguageOffer, LanguagePosition } from '../../../../ide/ide-language/0.0.1/public';
import type { DataDescribed, DataFinding, DataOffered } from '../../../../libraries/library-language-data/0.0.1/public';
import { work as data } from '../../../../libraries/library-language-data/0.0.1/worker/worker';
import { hasOwnName } from '../../../../../core/platform/kind';
import { HELD, heldAs, heldTo, prepared, schemaNamed } from '../held';
import { said } from '../service/service';
import { named } from '../tool';
import { SCHEMAS, work } from '../worker/worker';

/* what the language answers of a text, as a session asks: its own worker hands over the schemas, the data languages'
   does the work, both in the thread of the test */
async function ask<R>(
  what: 'check' | LanguageOffer,
  address: string,
  text: string,
  position?: LanguagePosition,
): Promise<R | undefined> {
  const request = await said.builtIn?.asked(what, { address, text, uri: `file:///${address}` }, position, {
    ownName: one => hasOwnName(one, KEPT),
    setting: () => Promise.resolve(undefined),
    worker: { ask: async <A>(_tool: string, asked: unknown) => (await work.run(asked)) as A },
  });
  return request === undefined ? undefined : ((await data.run(request)) as R);
}
/* the names other tools keep their documents under */
const KEPT = [
  { stored: '.procedure.ded' },
  { stored: ['component.ded', 'component.tsx'] },
  { stored: '.ded' },
] as const;
const findingsOf = (address: string, text: string): Promise<DataFinding[] | undefined> =>
  ask<DataFinding[]>('check', address, text);

test('the copies of the schemas are as their record says', () => {
  const said = execFileSync(
    process.execPath,
    ['src/tools/languages/language-adp-specifications/0.0.1/schemas/refresh.mjs', '--check'],
    { encoding: 'utf8' },
  );
  assert.match(said, /^5 schemas are as recorded\./);
});

test('a file is held to the part of its language that its ending says, with what that refers to', () => {
  assert.deepEqual(Object.keys(HELD), [...named.serves]);
  const ids = (address: string) => heldTo(address, SCHEMAS)?.all.map(one => (one as { $id: string }).$id);
  for (const [ending, { language, is }] of Object.entries(HELD)) {
    const held = heldTo(`a${ending}`, SCHEMAS);
    assert.equal(held?.schema, heldAs(language), ending);
    const [first, own] = held.all;
    assert.match((first as { $ref: string }).$ref, new RegExp(`/${language}\\.schema\\.json#/\\$defs/${is}$`), ending);
    assert.ok(is in (own as { $defs: object }).$defs, `${language} has ${is}`);
    /* the same answer again, so the one who checks knows the schema it already read */
    assert.equal(heldTo(`folder/B${ending.toUpperCase()}`, SCHEMAS), held, ending);
  }
  /* a definition of a diagram is read with the language its diagram type is specified in */
  assert.equal(
    ids('a.did')?.some(id => id.endsWith('/disl.schema.json')),
    true,
  );
  assert.equal(
    ids('a.dis')?.some(id => id.endsWith('/did.schema.json')),
    false,
  );
  assert.equal(heldTo('a.json', SCHEMAS), undefined);
  assert.equal(heldTo('dis', SCHEMAS), undefined);
});

test('what stands beside a reference holds with it, and what a schema only quotes is left alone', () => {
  assert.deepEqual(prepared({ description: 'An origin.', $ref: '#/$defs/Origin' }), {
    description: 'An origin.',
    allOf: [{ description: 'An origin.' }, { $ref: '#/$defs/Origin' }],
  });
  assert.deepEqual(prepared({ $ref: '#/$defs/Origin', minLength: 3 }), {
    allOf: [{ minLength: 3 }, { $ref: '#/$defs/Origin' }],
  });
  assert.deepEqual(prepared({ $ref: '#/$defs/Origin' }), { $ref: '#/$defs/Origin' });
  assert.deepEqual(prepared({ $id: 'a', $ref: 'b#/$defs/C' }), { $id: 'a', $ref: 'b#/$defs/C' });
  const quoted = { enum: [{ $ref: 'x', type: 'y' }], default: { $ref: 'x', type: 'y' } };
  assert.deepEqual(prepared(quoted), quoted);
  /* a property that is itself called $ref is no reference */
  const named = { properties: { $ref: { type: 'string' }, other: { type: 'number' } } };
  assert.deepEqual(prepared(named), named);
});

test('the schema a text names is read where it stands', () => {
  assert.equal(
    schemaNamed('{\n  "$schema": "https://akmeon.net/disl/schema/0.1/disl.schema.json#/$defs/Specification",\n'),
    'https://akmeon.net/disl/schema/0.1/disl.schema.json#/$defs/Specification',
  );
  assert.equal(schemaNamed('{ "disl": "0.2" }'), undefined);
});

/* every file of the five languages under a folder of etalii.adp, by its path there */
function examplesUnder(folder: string): string[] {
  return readdirSync(join(ETALII_ADP, folder), { recursive: true, encoding: 'utf8' })
    .map(name => `${folder}/${name.replaceAll('\\', '/')}`)
    .filter(name => named.serves.some(ending => name.endsWith(ending)))
    .sort();
}

test('no example of the languages in the specifications of ADP has a finding', async () => {
  const files = examplesUnder('specifications');
  assert.ok(files.length >= 90, `${files.length} files`);
  for (const ending of named.serves) {
    assert.ok(
      files.some(file => file.endsWith(ending)),
      `an example of ${ending}`,
    );
  }
  const wrong: string[] = [];
  for (const file of files) {
    const found = await findingsOf(file, fromEtaliiAdp(file));
    assert.ok(found, `${file} is held to a schema`);
    for (const one of found) {
      wrong.push(`${file}:${one.range.start.line + 1}: ${one.message}`);
    }
  }
  assert.deepEqual(wrong, []);
});

test('nor has a definition of a tool type ADP comes with', async () => {
  const files = examplesUnder('definitions');
  assert.ok(files.length >= 40, `${files.length} files`);
  const wrong: string[] = [];
  for (const file of files) {
    for (const one of (await findingsOf(file, fromEtaliiAdp(file))) ?? []) {
      wrong.push(`${file}:${one.range.start.line + 1}: ${one.message}`);
    }
  }
  assert.deepEqual(wrong, []);
});

const TIMELINE = (): string => fromEtaliiAdp('specifications/did/timeline.did');

test('what is wrong in a file is found where it is, whichever version of its schema it names', async () => {
  const text = TIMELINE();
  assert.deepEqual(await findingsOf('plan.did', text), []);
  /* a key the language does not have */
  const lines = text.split('\n');
  const at = lines.findIndex(line => /^ {2}"[a-z]+":/.test(line));
  assert.ok(at > 0);
  const added = [...lines.slice(0, at), '  "colorful": true,', ...lines.slice(at)].join('\n');
  const found = (await findingsOf('plan.did', added)) ?? [];
  assert.deepEqual(
    found.map(one => [one.range.start.line, one.severity]),
    [[at, 1]],
    JSON.stringify(found),
  );
  assert.match(found[0]?.message ?? '', /colorful/);
  /* the same file under another ending is another language's, and does not fit it */
  assert.ok(((await findingsOf('plan.fbl', text)) ?? []).length > 0);
  /* a text that is no JSON is marked where it breaks */
  const broken = (await findingsOf('plan.did', text.replace('{', '{ "open": [1, 2,'))) ?? [];
  assert.ok(broken.some(one => one.severity === 1));
  /* a file of no language of ADP gets no help */
  assert.equal(await findingsOf('plan.json', text), undefined);
});

test('a key is described by what its language says of it, and the keys of a place are offered', async () => {
  const text = fromEtaliiAdp('specifications/disl/erd.dis');
  const lines = text.split('\n');
  const line = lines.findIndex(one => one.includes('"language"'));
  const described = await ask<DataDescribed | null>('describe', 'erd.dis', text, {
    line,
    character: lines[line]?.indexOf('language') ?? 0,
  });
  assert.ok((described?.contents.value ?? '').length > 20, JSON.stringify(described));
  /* a key whose own text stands beside a reference is described by that text */
  const definition = '{\n  "ded": "0.1",\n  "designer": "etalii/knowledge"\n}\n';
  const origin = await ask<DataDescribed | null>('describe', 'list.ded', definition, { line: 2, character: 5 });
  assert.match(origin?.contents.value ?? '', /The origin of the designer type/);
  /* at the start of a new line among the keys of the specification */
  const open = [...lines.slice(0, line), '  ""', ...lines.slice(line)].join('\n');
  const offered = (await ask<DataOffered[]>('complete', 'erd.dis', open, { line, character: 3 })) ?? [];
  const labels = offered.map(one => one.label);
  assert.ok(labels.length > 3, JSON.stringify(labels));
  assert.ok(!labels.includes('language'), 'a key that is there is not offered again');
});

test('a file another tool keeps under a name of its own is held to a language only where it says that it is of it', async () => {
  const theirs = '{ "rows": [["Open the day", "Passed", ""]], "lastRun": "" }';
  assert.equal(await findingsOf('quality/plan.procedure.ded', theirs), undefined);
  assert.equal(await findingsOf('header/component.ded', '{ "sections": [] }'), undefined);
  assert.ok((await findingsOf('quality/plan.ded', theirs))?.length, 'a name of no other tool is held');
  assert.ok((await findingsOf('quality/plan.procedure.ded', '{ "ded": "0.1" }'))?.length, 'it says it is of DED');
});

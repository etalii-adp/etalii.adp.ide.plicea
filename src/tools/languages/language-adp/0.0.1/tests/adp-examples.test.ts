/* The ADP settings language on the files Plicea comes with (etalii.adp spec 126, SC-005): no .adp of the examples has
   a finding, each that names a kind is held to a schema, and what a person changes wrongly in one is found where it
   is, described and completed. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DataDescribed, DataOffered } from '../../../../libraries/library-language-data/0.0.1/public';
import { kindNamed, schemasOf } from '../schemas';
import { ask, exampleFiles, findingsOf, settingsSchemas } from './support';
import { nth } from '../../../../../core/platform/present';

test('no .adp of the examples has a finding', async () => {
  const files = await exampleFiles();
  assert.ok(files.length > 250, `${files.length} files`);
  let held = 0;
  const wrong: string[] = [];
  for (const { address, text } of files) {
    const found = await findingsOf(address, text);
    if (found === undefined) {
      /* only a file that names no kind is held to nothing */
      assert.equal(kindNamed(text), undefined, address);
      continue;
    }
    held++;
    for (const one of found) {
      wrong.push(`${address}:${one.range.start.line + 1}: ${one.message}`);
    }
  }
  assert.deepEqual(wrong, []);
  assert.ok(held > 250, `${held} files are held to a schema`);
});

test('a file is held to the schema of the kind it names, with what that refers to', () => {
  const all = settingsSchemas();
  const timeline = schemasOf('plan.adp', 'id: a\nname: Plan\nkind: adp/knowledge-timeline@0.0.1\n', all);
  assert.equal(timeline?.schema, 'https://plicea.net/tools/adp/knowledge-timeline/settings-schema.json');
  assert.deepEqual(
    timeline.all.map(one => (one as { $id: string }).$id),
    [
      'https://plicea.net/tools/adp/knowledge-timeline/settings-schema.json',
      'https://plicea.net/tools/adp/tools-settings-common-schema.json',
    ],
  );
  /* the version a file names does not choose the schema, quotes are read, and the same is answered again */
  assert.equal(schemasOf('plan.adp', 'kind: "adp/knowledge-timeline@9.9.9" # old\n', all), timeline);
  /* no kind, a kind no tool has, and a kind that is not at the start of a line */
  assert.equal(schemasOf('graph.adp', 'types:\n  - { name: Region }\n', all), undefined);
  assert.equal(schemasOf('x.adp', 'kind: adp/no-such-tool@0.0.1\n', all), undefined);
  assert.equal(schemasOf('x.adp', 'children:\n  - { id: a, kind: adp/knowledge-timeline }\n', all), undefined);
  /* a person's own file names no kind */
  assert.equal(
    schemasOf('folder/.user.adp', 'view: files\n', all)?.schema,
    'https://plicea.net/tools/adp/user-settings-schema.json',
  );
  assert.equal(schemasOf('my.user.adp', 'view: files\n', all), undefined);
});

const TIMELINE = 'id: 254ll6xynbjob57rdy600pnw4\nname: "Plan"\nkind: adp/knowledge-timeline@0.0.1\nfile: plan.tml\n';

test('what is wrong in an .adp is found where it is', async () => {
  assert.deepEqual(await findingsOf('plan.adp', TIMELINE), []);
  /* an id of another shape is no finding, as Plicea takes any id */
  assert.deepEqual(await findingsOf('plan.adp', TIMELINE.replace('254ll6xynbjob57rdy600pnw4', 'short')), []);
  const found = (await findingsOf('plan.adp', `${TIMELINE.replace('plan.tml', 'plan.txt')}colourful: true\n`)) ?? [];
  const at = (line: number) => found.filter(one => one.range.start.line === line).map(one => one.message);
  assert.equal(at(3).length, 1, JSON.stringify(found));
  assert.match(at(4).join(' '), /colourful/);
  /* a key that is missing, and a value of the wrong type */
  const lacking = (await findingsOf('plan.adp', 'id: a\nkind: adp/knowledge-timeline@0.0.1\nname: 3\n')) ?? [];
  assert.ok(lacking.length >= 1, JSON.stringify(lacking));
  assert.ok(
    lacking.some(one => one.range.start.line === 2),
    JSON.stringify(lacking),
  );
  /* a text that is no YAML is marked where it breaks */
  const broken = (await findingsOf('plan.adp', `${TIMELINE}more: [1, 2\n`)) ?? [];
  assert.ok(broken.length >= 1);
  assert.ok(broken.every(one => one.severity === 1));
});

test('a key is described, and what a place may hold is offered', async () => {
  const described = await ask<DataDescribed | null>('describe', 'plan.adp', TIMELINE, { line: 3, character: 1 });
  assert.match(described?.contents.value ?? '', /The name of its file/);
  const kind = await ask<DataDescribed | null>('describe', 'plan.adp', TIMELINE, { line: 2, character: 1 });
  assert.ok((kind?.contents.value ?? '').length > 10, JSON.stringify(kind));
  const offered = await ask<DataOffered[]>('complete', 'plan.adp', `${TIMELINE}`, {
    line: 4,
    character: 0,
  });
  const labels = (offered ?? []).map(one => one.label);
  assert.ok(labels.includes('icon'), labels.join(' '));
  assert.ok(!labels.includes('file'), 'a key that is there is not offered again');
});

test("a person's own .user.adp is held to what Plicea keeps there", async () => {
  assert.deepEqual(await findingsOf('folder/.user.adp', 'view: files\nshowAllFiles: true\n'), []);
  const found = (await findingsOf('folder/.user.adp', 'view: files\nchildren: []\n')) ?? [];
  assert.equal(found.length, 1, JSON.stringify(found));
  assert.equal(nth(found, 0).range.start.line, 1);
});

/* a key says what it is for itself, or by what it refers to; a schema under `if` only tells two forms apart */
function undescribed(schema: unknown, path: string, into: string[]): void {
  if (Array.isArray(schema)) {
    for (const [at, one] of schema.entries()) {
      undescribed(one, `${path}[${at}]`, into);
    }
    return;
  }
  if (!schema || typeof schema !== 'object') {
    return;
  }
  const { properties } = schema as { properties?: unknown };
  if (properties && typeof properties === 'object' && !Array.isArray(properties)) {
    for (const [key, of] of Object.entries(properties as Record<string, unknown>)) {
      const said = of as { description?: unknown; $ref?: unknown; const?: unknown } | null;
      const names = key === 'kind' && typeof said?.const === 'string';
      if (said && typeof said === 'object' && !said.description && !said.$ref && !names) {
        into.push(`${path}/properties/${key}`);
      }
    }
  }
  for (const [key, of] of Object.entries(schema)) {
    if (key !== 'if' && key !== 'properties') {
      undescribed(of, `${path}/${key}`, into);
    } else if (key === 'properties') {
      for (const [name, one] of Object.entries(of as Record<string, unknown>)) {
        undescribed(one, `${path}/properties/${name}`, into);
      }
    }
  }
}

test('every key of the settings of every kind says what it is for', () => {
  const lacking: string[] = [];
  for (const schema of settingsSchemas()) {
    undescribed(schema, (schema as { $id?: string }).$id ?? '', lacking);
  }
  assert.deepEqual(lacking, []);
});

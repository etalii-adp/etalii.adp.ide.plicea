/* What a person finds a tool by (src/core/platform/kind.ts, ToolDiscovery; Peter, 2026-12-22): what every tool says of itself,
   and how the Structured view of Settings > Tools groups, finds and filters the tools by it
   (src/core/client/portal/settings/structured.ts). */
import './tools-given';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { smallOf, SMALL_WIDTH, toolPictures } from '../../scripts/small-pictures.mjs';
import { categoriesOf, chipsOf, toolGroups } from '../../src/core/client/portal/settings/structured';
import { toolFound, type FoundBy } from '../../src/core/client/portal/settings/tool-words';
import type { SettingRow } from '../../src/core/client/portal/settings/use-fetch';
import { rowFound } from '../../src/core/client/portal/settings/dialog';
import { discoveryOf } from '../../src/core/loader/tool-sets';
import { givenHere } from '../../src/core/loader/loaded';
import type { ToolShared } from '../../src/core/platform/kind';
import { GIVEN, USER_STATEMENTS } from '../../src/core/service/workspace/tools/tools-given';
import { standIn } from '../support/stand-in';
import { PURPOSES } from '../../src/core/platform/kind/wizard';

const NAMED = USER_STATEMENTS.named ?? {};
/* whether a person finds a tool: every one but those that are part of Plicea itself */
const isFound = (said: Partial<ToolShared>): boolean => !said.system && !said.kind?.system;
/* the names, and the letters that stand for one, that keep their capital wherever they stand in what a tool is called */
const NAMES = new Set(
  '.NET ADP AI API BIM C# CSS GLB GeoJSON GraphQL HTML JRXML JSON KQL Kit LilyPond Markdown NATO OSM OWL Overpass PDF PromQL REST RDL SDG SNMP SPARQL SQL SVG Sonar TypeScript USD YAML Vector Graphics Actions'.split(
    ' ',
  ),
);
/* what a person named a tool themselves, capitals and all (Peter, 2026-12-29) */
const NAMED_BY_A_PERSON = new Set(['Tension Graph', 'Values Compass']);
/* the word that ends what a tool is called, where it says of which sort the tool is (etalii.adp's docs/terminology.md) */
const SORTS: Readonly<Record<string, string>> = {
  diagram: 'Diagram',
  graph: 'Diagram',
  designer: 'Designer',
  table: 'Designer',
  editor: 'Editor',
  query: 'Editor',
  file: 'Editor',
};

test('what a tool is called has a capital on its first word and on names alone, and agrees with the sort the tool is of', () => {
  for (const [tool, said] of Object.entries(NAMED)) {
    const label = said.kind?.label ?? said.named?.label ?? said.label ?? '';
    const [, ...words] = label.replace(/[()]/g, '').split(' ');
    for (const word of words) {
      assert.ok(
        !/^[A-Z.]/.test(word) || NAMES.has(word) || NAMED_BY_A_PERSON.has(label),
        `${tool} is called "${label}", with a capital on ${word}`,
      );
    }
    const is = said.kind?.word;
    const sort = is && SORTS[(words.at(-1) ?? '').toLowerCase()];
    assert.ok(!sort || sort === is, `${tool} is called "${label}" and says it is a ${is}`);
  }
});

test('every tool a person finds says what it is for, in one sentence and with keywords', () => {
  const tools = Object.entries(NAMED).filter(([, said]) => isFound(said));
  assert.ok(tools.length > 80, `${tools.length} tools`);
  for (const [tool, { discovery }] of tools) {
    assert.ok(
      discovery,
      `${tool} says nothing a person finds it by (discovery of its tool.ts, docs/tool-statement.md)`,
    );
    assert.ok(Object.hasOwn(PURPOSES, discovery.purpose), `${tool} is for ${discovery.purpose}`);
    assert.match(discovery.about, /^[A-Z].{10,110}\.$/, `${tool} says what it does in one short sentence`);
    assert.ok(discovery.keywords.length >= 2 && discovery.keywords.length <= 8, `${tool} has 2 to 8 keywords`);
    const words = discovery.keywords.map(word => word.toLowerCase());
    assert.equal(new Set(words).size, words.length, `${tool} says a keyword twice`);
    /* the pages carry these words, and no page may hold what test/e2e/clone.mjs refuses */
    assert.doesNotMatch([discovery.about, ...words].join(' '), /mock-?up|example data/i, `${tool} says a refused word`);
  }
  for (const purpose of Object.keys(PURPOSES)) {
    assert.ok(
      tools.some(([, said]) => said.discovery?.purpose === purpose),
      `no tool is for ${purpose}`,
    );
  }
});

test('the pages are told what each tool is found by, and a tool of a package that says it wrongly says nothing', () => {
  const here = givenHere(GIVEN, USER_STATEMENTS, 'local');
  assert.equal(here.discoveries?.['knowledge-mind-map']?.purpose, 'think');
  assert.equal(discoveryOf(undefined), undefined);
  assert.equal(discoveryOf({}), undefined);
  assert.equal(discoveryOf({ discovery: standIn({ purpose: 'think' }) }), undefined);
  assert.deepEqual(discoveryOf({ discovery: standIn({ purpose: 'cook', about: 'Cooks.', keywords: ['pan', 3] }) }), {
    purpose: 'cook',
    about: 'Cooks.',
    keywords: ['pan'],
  });
});

const row = (label: string, foundBy: Partial<FoundBy>, more: Partial<SettingRow> = {}): SettingRow => ({
  key: `tools.${label}`,
  label,
  kind: 'toggle',
  value: true,
  from: 'Default',
  setHere: false,
  clashes: [],
  foundBy: { purpose: '', about: '', keywords: [], ...foundBy },
  ...more,
});
const ROWS = [
  row('Causal loop diagram', { purpose: 'think', word: 'Diagram', ending: '.cld', keywords: ['feedback'] }),
  row('Cooking', { purpose: 'cook', about: 'Plans a meal.' }),
  row('Geo library', { purpose: 'parts', keywords: ['map'] }),
  row('Map view', { purpose: 'map', word: 'Diagram', about: 'Shows layers.' }, { value: false }),
  row('Overpass', { purpose: 'map', keywords: ['places on a map'] }, { panel: [row('Endpoints', {})] }),
  row('Timeline', { purpose: 'think', word: 'Diagram', keywords: ['roadmap'] }),
];
const shape = (sought: string, ...filters: string[]): Record<string, string[]> =>
  Object.fromEntries(
    toolGroups(ROWS, sought, new Set(filters)).map(group => [group.id, group.rows.map(one => one.label)]),
  );

test('the tools are grouped by what they are for, one that says nothing Plicea knows with the others, libraries last', () => {
  assert.deepEqual(
    toolGroups(ROWS, '').map(({ id, rows, on }) => [id, rows.length, on]),
    [
      ['think', 2, 2],
      ['map', 2, 1],
      ['other', 1, 1],
      ['parts', 1, 1],
    ],
  );
});

test('every purpose a tool says has a page below Tools, named by the purpose, and what is no tool is in none', () => {
  const { foundBy, ...places } = row('Tool locations', {});
  assert.ok(foundBy);
  const one = Object.keys(PURPOSES).map(purpose => row(`For ${purpose}`, { purpose }));
  const categories = categoriesOf([places, ...one]);
  assert.deepEqual(
    new Map(categories.map(({ id, name }) => [id, name])),
    new Map(Object.entries(PURPOSES).map(([id, { name }]) => [id, name])),
  );
  assert.ok(categories.every(({ rows }) => rows.length === 1));
  assert.deepEqual(categoriesOf([places]), []);
});

test('a tool is found by its name, keywords, kind, files, sentence, group and settings, the best fit first', () => {
  assert.deepEqual(shape('feedback'), { think: ['Causal loop diagram'] });
  assert.deepEqual(shape('.CLD'), { think: ['Causal loop diagram'] });
  assert.deepEqual(shape('meal'), { other: ['Cooking'] });
  assert.deepEqual(shape('endpoints'), { map: ['Overpass'] });
  assert.deepEqual(shape('decide'), { think: ['Causal loop diagram', 'Timeline'] });
  assert.deepEqual(shape('diagram roadmap'), { think: ['Timeline'] });
  assert.deepEqual(shape('nothing like this'), {});
  /* a name goes before a keyword */
  const rows = [row('Aaa', { purpose: 'map', keywords: ['zone'] }), row('Zone', { purpose: 'map' })];
  assert.deepEqual(
    toolGroups(rows, 'zone')[0]?.rows.map(one => one.label),
    ['Zone', 'Aaa'],
  );
});

test('the filters keep the kinds that are chosen, the tools with settings and those that are off', () => {
  assert.deepEqual(shape('', 'Diagram'), { think: ['Causal loop diagram', 'Timeline'], map: ['Map view'] });
  assert.deepEqual(shape('', 'Diagram', 'off'), { map: ['Map view'] });
  assert.deepEqual(shape('', 'settings'), { map: ['Overpass'] });
  assert.deepEqual(shape('', 'Editor'), {});
});

test('the words of a tool say which was found', () => {
  assert.deepEqual(chipsOf({ purpose: '', about: '', word: 'Diagram', ending: '.cld', keywords: ['loops'] }, 'LOOP'), [
    { word: 'Diagram', hit: false },
    { word: '.cld', hit: false },
    { word: 'loops', hit: true },
  ]);
});

test("the dialog's own field finds a tool by its keywords in the Structured view alone", () => {
  const structured = row('Timeline', { purpose: 'think', keywords: ['roadmap'] });
  const { foundBy, ...standard } = structured;
  assert.ok(foundBy);
  assert.ok(toolFound('roadmap', structured));
  assert.ok(rowFound('roadmap', structured));
  assert.ok(!rowFound('roadmap', standard));
});

test('typing a tag finds the tools that have it, in both views', () => {
  const tag = { name: 'showcase', about: 'This is an example tool.' };
  const tagged = row('Service', { purpose: 'map', keywords: ['api'] }, { tag });
  assert.deepEqual(
    toolGroups([...ROWS, tagged], 'Showcase').map(group => group.rows.map(one => one.label)),
    [['Service']],
  );
  const { foundBy, ...standard } = tagged;
  assert.ok(foundBy);
  assert.ok(rowFound('showcase', standard));
  assert.ok(!rowFound('showcase', { ...standard, tag: undefined }));
});

test('a tool a person finds has a small picture beside each picture of its docs, for the New Project wizard to show (etalii.adp spec 127)', () => {
  const pictures: string[] = toolPictures();
  assert.ok(pictures.length > 70, `${pictures.length} pictures`);
  for (const picture of pictures) {
    const small: string = smallOf(picture);
    assert.ok(existsSync(small), `${picture} has no small picture: run node docs/screenshots/small.mjs`);
    /* WebP, in its extended form, which says its width in three bytes less one */
    const bytes = readFileSync(small);
    assert.equal(bytes.subarray(0, 4).toString('latin1') + bytes.subarray(8, 12).toString('latin1'), 'RIFFWEBP');
    assert.ok(bytes.length < 60_000, `${small} is ${bytes.length} bytes`);
  }
  assert.equal(SMALL_WIDTH, 480);
});

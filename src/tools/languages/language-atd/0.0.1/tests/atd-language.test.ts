/* The ADP tool language (etalii.adp spec 126, story 7, FR-040): the language service of etalii.adp spec 035 is the
   release the lock names, a description is read with its parts, its imports, the grammars and the traces beside it and
   with no description of another tool type, an example of the language has no finding, what a person changes wrongly
   in one is found where it is, and a name is described, completed, led to, listed and renamed across the files of a
   description. The example is the mind map of the specification of ATD, copied to tests/examples/ from etalii.adp at
   commit 6cfc89d08bba138eee78a9607f705e8da8c1104a (specifications/atd/mindmap.atd, mindmap.notation.atd and
   mindmap.trace.json, never edited here). */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import type { LanguageOffer, LanguagePosition } from '../../../../ide/ide-language/0.0.1/public';
import { isDescription, namedIn, originOf, readWith, type AtdAsked } from '../asked';
import { said } from '../service/service';
import { work } from '../worker/worker';
import { leading, nth } from '../../../../../core/platform/present';

const HERE = 'src/tools/languages/language-atd/0.0.1';
const example = (name: string): string => readFileSync(join(HERE, 'tests/examples', name), 'utf8');
const ROOT = example('mindmap.atd');
const NOTATION = example('mindmap.notation.atd');
const FOLDER: Readonly<Record<string, string>> = {
  'mindmap.atd': ROOT,
  'mindmap.notation.atd': NOTATION,
  'mindmap.trace.json': example('mindmap.trace.json'),
  /* a description of another tool type, and a file no description names */
  'notes.atd': 'atd 0.1\neditor example/notes version "0.1.0" {\n  label "Notes"\n}\n',
  'readme.md': '# Mind map\n',
};
const uriOf = (name: string): string => `file:///project/tools/mind%20map/${name}`;

interface Found {
  readonly code: string;
  readonly message: string;
  readonly severity: number;
  readonly range: { readonly start: LanguagePosition; readonly end: LanguagePosition };
}
/* what the language answers of a file of a folder, as a session asks: the service says what the worker is asked, with
   the files beside it, and the worker answers in the thread of the test */
interface Asked<R> {
  answer: R;
  asked: AtdAsked;
}
async function ask(
  what: 'check' | LanguageOffer,
  name: string,
  text: string,
  folder: Readonly<Record<string, string>> = FOLDER,
  position?: LanguagePosition,
  more?: Readonly<Record<string, unknown>>,
): Promise<Asked<unknown>> {
  const asked = (await said.builtIn?.asked(
    what,
    { address: `tools/mind map/${name}`, text, uri: uriOf(name) },
    position,
    {
      setting: () => Promise.resolve(undefined),
      settingsSchemas: () => [],
      names: at => Promise.resolve(at === 'tools/mind map' ? Object.keys(folder) : []),
      text: address => Promise.resolve(folder[address.replace('tools/mind map/', '')]),
    },
    more,
  )) as AtdAsked;
  return { answer: await work.run(asked), asked };
}
/* the place of the first time a text stands in another, after so many of its letters */
function placeIn(text: string, find: string, after = 0): LanguagePosition {
  const lines = text.split('\n');
  const line = lines.findIndex(one => one.includes(find));
  assert.notEqual(line, -1, find);
  return { line, character: nth(lines, line).indexOf(find) + after };
}

test('the language service is the release the lock names', () => {
  const lock = JSON.parse(readFileSync(join(HERE, 'server/atd-lsp.lock'), 'utf8')) as {
    release: string;
    sha256: string;
  };
  assert.match(lock.sha256, /^[0-9a-f]{64}$/);
  assert.equal(readFileSync(join(HERE, 'server/.release'), 'utf8').trim(), `${lock.release} ${lock.sha256}`);
  const glue = readFileSync(join(HERE, 'server/glue.js'), 'utf8');
  assert.match(glue, /export function start\(bytes\)/);
  assert.doesNotMatch(glue, /\brequire\(|__dirname/);
});

test('a description is read with its root, its parts and what they name, and with no other tool type', () => {
  assert.equal(originOf(ROOT), 'freeplane/mindmap');
  assert.equal(originOf(NOTATION), 'freeplane/mindmap');
  assert.equal(originOf('atd 0.1\n'), undefined);
  const descriptions = Object.fromEntries(Object.entries(FOLDER).filter(([name]) => isDescription(name)));
  const { 'mindmap.notation.atd': _, ...others } = descriptions;
  assert.deepEqual(readWith(NOTATION, others), ['mindmap.atd']);
  /* one a description names in quotes is read with it, whatever tool type it says it is of */
  assert.deepEqual(readWith(`${NOTATION}\n// see "notes.atd"\n`, others), ['mindmap.atd', 'notes.atd']);
  /* all of them where the text names no origin: more than are needed, never fewer */
  assert.deepEqual(readWith('atd 0.1\n', others), ['mindmap.atd', 'notes.atd']);
  assert.deepEqual(
    namedIn(['grammar "turtle.lark"'], ['mindmap.atd'], ['turtle.lark', 'other.lark', 'mindmap.trace.json', 'a.atd']),
    ['turtle.lark', 'mindmap.trace.json'],
  );
});

test('an example of the language has no finding, read with the files beside it', async () => {
  const root = (await ask('check', 'mindmap.atd', ROOT)) as Asked<Found[]>;
  assert.deepEqual(root.answer, []);
  assert.deepEqual(Object.keys(root.asked.beside), ['mindmap.notation.atd', 'mindmap.trace.json']);
  const part = (await ask('check', 'mindmap.notation.atd', NOTATION)) as Asked<Found[]>;
  assert.deepEqual(part.answer, []);
  assert.deepEqual(Object.keys(part.asked.beside), ['mindmap.atd', 'mindmap.trace.json']);
});

test('what is wrong in a description is found where it is, and what it imports is read from beside it', async () => {
  const wrong = ROOT.replace('    element Node {', '    elemen Node {');
  const { answer } = (await ask('check', 'mindmap.atd', wrong)) as Asked<Found[]>;
  assert.equal(answer.length, 1);
  const [found] = leading(answer, 1);
  assert.equal(found.code, 'ATD1001');
  assert.equal(found.severity, 1);
  assert.match(found.message, /^Found `elemen` where /);
  assert.deepEqual(found.range.start, placeIn(wrong, 'elemen Node'));
  /* put right, it is clean again */
  assert.deepEqual(((await ask('check', 'mindmap.atd', ROOT)) as Asked<Found[]>).answer, []);
  /* with nothing beside it, what it imports is not there */
  const alone = (await ask('check', 'mindmap.atd', ROOT, { 'mindmap.atd': ROOT })) as Asked<Found[]>;
  assert.deepEqual(
    alone.answer.map(one => one.code),
    ['ATD2009'],
  );
  assert.match(nth(alone.answer, 0).message, /mindmap\.notation\.atd/);
});

test('a name is described, completed, led to, listed and renamed across the files of a description', async () => {
  /* the element type the notation draws, in the part: defined in the root */
  const at = placeIn(NOTATION, 'node Node {', 'node N'.length);
  const where = { uri: uriOf('mindmap.atd'), start: placeIn(ROOT, 'element Node {', 'element '.length) };

  const described = (await ask('describe', 'mindmap.notation.atd', NOTATION, FOLDER, at)) as Asked<{
    contents: { value: string };
  }>;
  assert.match(described.answer.contents.value, /element type Node/);
  assert.match(described.answer.contents.value, /A topic in the map\./);

  const defined = (await ask('definition', 'mindmap.notation.atd', NOTATION, FOLDER, at)) as Asked<{
    uri: string;
    range: { start: LanguagePosition };
  }>;
  assert.deepEqual({ uri: defined.answer.uri, start: defined.answer.range.start }, where);

  const uses = (await ask('uses', 'mindmap.notation.atd', NOTATION, FOLDER, at, {
    context: { includeDeclaration: true },
  })) as Asked<Array<{ uri: string }>>;
  const files = new Set(uses.answer.map(one => one.uri));
  assert.deepEqual([...files].sort(), [uriOf('mindmap.atd'), uriOf('mindmap.notation.atd')]);

  const renamed = (await ask('rename', 'mindmap.notation.atd', NOTATION, FOLDER, at, { newName: 'Topic' })) as Asked<{
    changes: Record<string, Array<{ newText: string }>>;
  }>;
  assert.deepEqual(Object.keys(renamed.answer.changes).sort(), [uriOf('mindmap.atd'), uriOf('mindmap.notation.atd')]);
  assert.equal(
    Object.values(renamed.answer.changes).flat().length,
    uses.answer.length,
    'every use is given the new name',
  );
  assert.ok(
    Object.values(renamed.answer.changes)
      .flat()
      .every(one => one.newText === 'Topic'),
  );

  const completed = (await ask('complete', 'mindmap.notation.atd', NOTATION, FOLDER, at)) as Asked<{
    items: Array<{ label: string }>;
  }>;
  assert.ok(completed.answer.items.some(one => one.label === 'Node'));
});

test('what it is asked that it does not answer is refused', () => {
  assert.throws(() => work.run({ do: 'schemas' }), /asked something it does not answer/);
});

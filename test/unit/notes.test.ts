/* The free notes of a diagram (src/core/platform/notes): what adds, moves and changes one, how a text keeps them, what
   the Problems say of them and how a collaboration shares them; and that every tool whose agent adds notes keeps them in
   its file, reads them again, finds nothing wrong with them and shares each as something of its own. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  NOTE_COLORS,
  NOTE_SIZE,
  type Noted,
  noteMark,
  noteMarked,
  placeOver,
  withNoteAdded,
  withNoteChanged,
  withoutNotes,
} from '../../src/core/platform/notes/notes';
import { noteLine } from '../../src/core/platform/notes/notes-as-lines';
import { notesInText } from '../../src/core/platform/notes/notes-in-text';
import { notesFound } from '../../src/core/platform/service/notes/checks';
import { sharedWithNotes } from '../../src/core/platform/service/notes/collaborate';
import type {
  JsonKind,
  PartsKind,
  SharedForm,
  SharedObject,
  SharingKit,
} from '../../src/core/platform/service/sharing';
import {
  emptyDocument,
  readDocument,
  textFormOf,
  writeDocument,
  type AdpDocument,
} from '../../src/core/loader/documents';
import { userTools } from '../../src/core/loader/set';
import { newShortGuid } from '../../src/core/platform/ids';
import { nth, present } from '../../src/core/platform/present';
import { standIn } from '../support/stand-in';

const at = new Date('2026-12-31T09:00:00Z');

test('a note is added, changed within its sizes and taken away, and the notes given stay as they were', () => {
  const none: [] = [];
  const { notes, id } = withNoteAdded(none, { x: 120.4, y: -200.6 }, { text: 'Hello', author: 'Peter', addedAt: at });
  assert.equal(none.length, 0);
  assert.deepEqual(notes, [
    {
      id,
      text: 'Hello',
      colour: NOTE_COLORS[0],
      x: 120,
      y: -201,
      ...NOTE_SIZE.fresh,
      author: 'Peter',
      addedAt: at.toISOString(),
    },
  ]);
  const [note] = withNoteChanged(notes, id, { text: 'One\r\nTwo', colour: 'blue', width: 5, height: 5000 });
  assert.deepEqual(
    [note?.text, note?.colour, note?.width, note?.height],
    ['One\nTwo', 'blue', NOTE_SIZE.least.width, NOTE_SIZE.most],
  );
  assert.equal(nth(notes, 0).text, 'Hello');
  assert.deepEqual(withoutNotes(notes, [id]), []);
  assert.equal(noteMarked(noteMark(id)), id);
  assert.equal(noteMarked(id), undefined);
});

test('a new note without a place lies over no other', () => {
  const first = placeOver([]);
  const { notes } = withNoteAdded([], first);
  const second = placeOver(notes);
  assert.ok(second.x >= first.x + NOTE_SIZE.fresh.width);
  assert.equal(second.y, first.y);
});

test('a text keeps its notes as comments at its end, and is what it was without them', () => {
  const { notes } = withNoteAdded([], { x: 1, y: 2 }, { text: 'a -- b\n"c" --> d', addedAt: at });
  for (const [form, text] of [
    [notesInText('#'), 'on: push\n# note: this is a remark\njobs: {}\n'],
    [notesInText('#'), 'on: push\r\njobs: {}\r\n'],
    [notesInText('<!--', '-->'), '<molecule/>\n'],
  ] as const) {
    const noted = form.with(text, notes);
    assert.ok(noted.startsWith(text), 'the text itself stays');
    assert.deepEqual(form.of(noted), notes);
    assert.equal(form.with(noted, []), text);
    assert.equal(form.with(noted, notes), noted, 'written again it is the same');
  }
  const xml = notesInText('<!--', '-->').with('', notes);
  assert.equal(xml.replace(/^\s*<!--|-->\s*$/g, '').includes('--'), false, 'no two dashes inside a comment of XML');
});

test('a note is one line of YAML, whatever its text holds', () => {
  const { notes } = withNoteAdded([], { x: 1, y: -2 }, { text: 'a: "b"\n- c # d', author: 'P: Q', addedAt: at });
  const line = noteLine(nth(notes, 0));
  assert.equal(line.includes('\n'), false);
  assert.match(line, /^ {2}- \{ id: .*, text: "a: \\"b\\"\\n- c # d", colour: yellow, x: 1, y: -2, .*\}$/);
});

test('the problems say what is wrong with a note', () => {
  const { notes } = withNoteAdded([], { x: 1, y: 2 }, { addedAt: at });
  const note = nth(notes, 0);
  assert.deepEqual(notesFound(undefined), []);
  assert.deepEqual(notesFound(notes), []);
  const found = notesFound([{ ...note, colour: 'pink', width: 5 }, note]).join('\n');
  assert.match(found, /notes\[0\]\.colour/);
  assert.match(found, /notes\[0\]\.width/);
  assert.match(found, new RegExp(note.id), 'an id that two carry');
});

/* what a tool says of how its document is shared, as it says it to a collaboration */
type Said = JsonKind<object, SharedObject> | PartsKind<object>;
/* the form a collaboration would make is what the tool said itself */
const saidOf = (kind: unknown): SharedForm => kind as SharedForm;
const told = (form: unknown): Said => form as Said;
const kit = standIn<SharingKit>({
  jsonForm: (kind: unknown) => saidOf(kind),
  partsForm: (kind: unknown) => saidOf(kind),
  textForm: () => standIn<SharedForm>({}),
  canvasForm: () => standIn<SharedForm>({}),
  sourceForm: () => standIn<SharedForm>({}),
  ordersOf: (ids: readonly string[], was: ReadonlyMap<string, number>) => {
    let next = Math.max(0, ...was.values());
    return ids.map(id => was.get(id) ?? ++next);
  },
});
/* a document given to the others and made again of what they got */
function sharedAndBack(said: Said, doc: object): { back: object; objects: readonly string[] } {
  if ('partsOf' in said) {
    const parts = said.partsOf(doc);
    return { back: said.docOf(parts), objects: parts.map(part => part.key) };
  }
  const { objects } = said.sharedOf(doc);
  const got = objects.map(object =>
    present(said.lines.objectOf(said.lines.lineOf(object)), `${said.kind}: ${said.lines.lineOf(object)}`),
  );
  return { back: said.docOf({ objects: got }), objects: got.map(object => object.id) };
}

test('a line that is no whole note is none', () => {
  const said = sharedWithNotes(given =>
    given.jsonForm<object, SharedObject>(
      standIn<JsonKind<object, SharedObject>>({
        lines: { lineOf: () => '', objectOf: () => undefined },
        sharedOf: () => ({ objects: [] }),
        docOf: () => ({}),
      }),
    ),
  );
  const { lines } = (said as (given: SharingKit) => unknown)(kit) as JsonKind<object, SharedObject>;
  const { notes } = withNoteAdded([], { x: 1, y: 2 }, { addedAt: at });
  const whole = { ...nth(notes, 0), id: `note.${nth(notes, 0).id}` };
  assert.deepEqual(lines.objectOf(JSON.stringify(whole)), whole);
  for (const wrong of [{ x: '1' }, { more: 1 }, { text: null }, { id: 'note.a b' }]) {
    assert.equal(lines.objectOf(JSON.stringify({ ...whole, ...wrong })), undefined, JSON.stringify(wrong));
  }
});

/* every kind whose agent adds free notes, by its type: that is every tool made with withNotes, and not one whose notes
   are elements that arrows lead to, as a project structure */
const { agents = {}, starters, kinds, reads, checks = {}, collaborate } = userTools();
const NOTING = kinds.filter(kind =>
  agents[`adp/${kind.name}`]?.functions.some(fn => fn.name === 'add_note' && fn.description.includes('free note')),
);
const forms = collaborate.map(one => told(typeof one === 'function' ? one(kit) : one));

test('every diagram that has notes keeps them in its file, reads them, finds nothing wrong and shares them', async () => {
  assert.ok(NOTING.length > 0);
  for (const kind of NOTING) {
    const type = `adp/${kind.name}`;
    const agent = present(agents[type], type);
    const run = (name: string, doc: unknown, args: Record<string, unknown>) =>
      present(
        agent.functions.find(fn => fn.name === name),
        name,
      ).run(doc, args);
    const started = starters[kind.name]?.newExampleFile('Example') ?? emptyDocument(`${type}@0.0.1`);
    const before = typeof started === 'string' ? started : agent.write(agent.read(textOf(type, started)));
    const added = run('add_note', agent.read(before), {
      text: 'One\n**two** -- "three"',
      colour: 'blue',
      x: 5,
      y: -300,
    });
    const id = present(/id (\S+?)\)/.exec(added.said)?.[1], `${type}: ${added.said}`);
    const text = agent.write(present(added.document, type));
    const again = agent.read(text);
    assert.match(agent.describe(again), new RegExp(`- id ${id}, blue, at 5, -300, .*added by Agent: .*three`), type);
    assert.equal(agent.write(again), text, `${type}: written again it is the same`);

    /* the file of the document, as the page and the Problems read it */
    const document = kind.text ? undefined : documentOf(type, text);
    if (document !== undefined) {
      assert.equal(reads[kind.name]?.(document), undefined, `${type}: its page reads it`);
    }
    const found = await checks[kind.name]?.({ text, document });
    assert.deepEqual(
      (found ?? []).filter(one => JSON.stringify(one).includes('notes')),
      [],
      type,
    );

    const said = forms.find(one => one.kind === kind.name);
    if (document && said && ('partsOf' in said || 'docOf' in said) && (document as Noted).notes) {
      const { back, objects } = sharedAndBack(said, document);
      assert.deepEqual((back as Noted).notes, (document as Noted).notes, `${type}: shared`);
      assert.ok(
        objects.some(one => one.includes(id)),
        `${type}: a note is an object of its own`,
      );
    }
    const gone = run('remove_note', run('change_note', again, { note: id, text: 'Other' }).document, { note: id });
    /* a text whose last line had no end has one once it had a note */
    assert.equal(
      agent.write(present(gone.document, type)).trimEnd(),
      before.trimEnd(),
      `${type}: without the note it is what it was`,
    );
  }
});
/* the text of the file of a document a new item starts with, and what a page reads of it: of an .adp of its own, of YAML
   or of JSON */
const own = (type: string): boolean => type in userTools().forms && !textFormOf(`${type}@0.0.1`);
function textOf(type: string, document: unknown): string {
  if (own(type)) {
    const identity = { header: [], id: newShortGuid(), name: 'Example', kind: `${type}@0.0.1` };
    return writeDocument(identity, document as AdpDocument);
  }
  const form = textFormOf(`${type}@0.0.1`);
  return form ? form.write(document as AdpDocument) : JSON.stringify(document, null, 2) + '\n';
}
function documentOf(type: string, text: string): unknown {
  if (own(type)) {
    const read = readDocument(text);
    assert.ok(!('error' in read), JSON.stringify(read));
    return read.document;
  }
  const form = textFormOf(`${type}@0.0.1`);
  return form ? form.read(text) : JSON.parse(text);
}

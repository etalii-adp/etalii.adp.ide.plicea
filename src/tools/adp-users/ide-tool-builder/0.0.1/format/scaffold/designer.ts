/* The code a new designer starts with: a document that is a list of entries, a page that shows and changes them, and
   the parts every tool has of them. It is whole and it works, so that what a person or an agent changes of it can be
   checked, tested and tried out from the first change on. */
import type { Texts } from '../work';
import { STYLE, TEMPLATE, VIEW } from './designer-page';

const DOCUMENT = `/* What @NAME@ keeps of an item: its entries, in the order they are shown. */
export interface Entry {
  id: string;
  name: string;
  about?: string;
}
export interface ToolDocument {
  entries: Entry[];
}

export const emptyDocument = (): ToolDocument => ({ entries: [] });

export const isToolDocument = (value: unknown): value is ToolDocument =>
  typeof value === 'object' && value !== null && Array.isArray((value as ToolDocument).entries);
`;

const EDITS = `/* What changes a document of @NAME@: the page and the agent make every change with these, so that both do the same. */
import { newShortGuid } from @'../../../../../core/platform/ids';
import type { Entry, ToolDocument } from @'../document';

/** Adds an entry, and answers it. */
export function addEntry(doc: ToolDocument, name: string, about = '', id: string = newShortGuid()): Entry {
  const entry: Entry = { id, name: name.trim() || 'New entry', ...(about.trim() ? { about: about.trim() } : {}) };
  doc.entries.push(entry);
  return entry;
}
/** Gives an entry another name or says something else of it; one that is gone stays gone. */
export function setEntry(doc: ToolDocument, id: string, change: { name?: string; about?: string }): void {
  const entry = doc.entries.find(one => one.id === id);
  if (!entry) {
    return;
  }
  if (change.name !== undefined) {
    entry.name = change.name.trim() || entry.name;
  }
  if (change.about !== undefined) {
    if (change.about.trim()) {
      entry.about = change.about.trim();
    } else {
      delete entry.about;
    }
  }
}
/** Takes an entry away. */
export function removeEntry(doc: ToolDocument, id: string): void {
  doc.entries = doc.entries.filter(one => one.id !== id);
}
/** Puts an entry before the one that has a place, counted from 0. */
export function moveEntry(doc: ToolDocument, id: string, to: number): void {
  const at = doc.entries.findIndex(one => one.id === id);
  if (at >= 0) {
    doc.entries.splice(Math.max(0, to), 0, ...doc.entries.splice(at, 1));
  }
}
`;

const FINDINGS = `/* What is wrong with a document of @NAME@: what keeps the tool from reading it, and what a person has to put right. */
import {
  document as documentOf,
  first,
  list,
  maybe,
  needed,
  object,
  text,
} from @'../../../../../core/platform/client/reading';
import type { ToolDocument } from @'../document';

/** What keeps the tool from reading a document, or nothing. */
export const readsDocument = documentOf(held =>
  needed(
    held.entries,
    'entries',
    list(
      object((entry, at) =>
        first(
          needed(entry.id, at + '.id', text),
          needed(entry.name, at + '.name', text),
          maybe(entry.about, at + '.about', text),
        ),
      ),
    ),
  ),
);

/** What is wrong with a document that can be read, each in a sentence. */
export function findingsOf(doc: ToolDocument): string[] {
  const seen = new Set<string>();
  return doc.entries.flatMap((entry, at) => {
    const found = entry.name.trim() ? [] : ['Entry ' + (at + 1) + ' has no name.'];
    if (seen.has(entry.id)) {
      found.push('"' + entry.name + '" has the id of another entry.');
    }
    seen.add(entry.id);
    return found;
  });
}
`;

const STARTER = `/* What a new item of @NAME@ starts with: a small document that shows what the tool is for where a person adds it, and
   an empty one where the agent adds it, to fill it itself. */
import { emptyDocument, type ToolDocument } from @'../document';
import { addEntry } from @'../format/edits';

export const newExampleFile = (_name: string): ToolDocument => {
  const doc = emptyDocument();
  addEntry(doc, 'First entry', 'What this entry is about.');
  addEntry(doc, 'Second entry');
  return doc;
};
export const newEmptyFile = (_name: string): ToolDocument => emptyDocument();
`;

const COLLABORATE = `/* How @NAME@ is shared by a collaboration: each entry a part of its own, so that two people who change two entries keep
   both changes. */
import type { Sharing } from @'../../../../../ide/ide-collaboration/0.0.1/public';
import { form as disk } from @'../../disk/disk';
import { emptyDocument, isToolDocument, type Entry, type ToolDocument } from @'../../document';

export const form: Sharing = kit =>
  kit.partsForm<ToolDocument>({
    kind: '@SHORT@',
    fileKind: 'adp/@TOOL@@@VERSION@',
    called: @Q_NAME@,
    isDocument: isToolDocument,
    empty: emptyDocument,
    partsOf: doc => doc.entries.map(value => ({ list: 'entries', key: value.id, value })),
    docOf: parts => ({ entries: parts.map(part => part.value as Entry) }),
    text: disk.text,
  });
`;

const AGENT = `/* What @NAME@ offers the agent: the document in words, and the functions that change it as a person does on the page.
   Each parameter has a type and a description, and withMeta gives each function its title and what calling it does. */
import { nth } from @'../../../../../../core/platform/present';
import type { AgentForm, AgentFunction } from @'../../../../../../core/platform/service/agent';
import {
  agentFunction,
  copyOf,
  namedIn,
  numberArg,
  textArg,
  withMeta,
} from @'../../../../../../core/platform/service/agent-kit';
import { form } from @'../../disk/disk';
import type { Entry, ToolDocument } from @'../../document';
import { addEntry, moveEntry, removeEntry, setEntry } from @'../../format/edits';
import { findingsOf } from @'../../format/findings';

const ENTRY = { type: 'string', description: 'The entry, by its name or its id.' } as const;
const NAME = { type: 'string', description: 'What the entry is called.' } as const;
const ABOUT = { type: 'string', description: 'What the entry is about, in a sentence or two.' } as const;

const entryOf = (doc: ToolDocument, named: string): Entry =>
  nth(
    doc.entries,
    namedIn(
      doc.entries,
      named,
      'entry',
      one => one.id,
      one => one.name,
      'entries',
    ),
  );

/** The document in words, for the agent: its entries, and what is wrong in it. */
export function describe(doc: ToolDocument): string {
  const entries = doc.entries.map(one => '- "' + one.name + '" (id ' + one.id + ')' + (one.about ? ': ' + one.about : ''));
  return ['Entries (' + doc.entries.length + '):', ...entries, ...findingsOf(doc).map(one => 'Wrong: ' + one)].join('\\n');
}

const functions: ReadonlyArray<AgentFunction<ToolDocument>> = [
  agentFunction('add_entry', 'Adds an entry at the end.', { name: NAME, about: ABOUT }, ['name'], (before, args) => {
    const document = copyOf(before);
    const { id, name } = addEntry(document, textArg(args, 'name'), textArg(args, 'about', true));
    return { document, said: 'Added "' + name + '" (id ' + id + ').', label: 'Add Entry' };
  }),
  agentFunction(
    'set_entry',
    'Gives an entry another name or says something else of it. What is left out stays as it is.',
    { entry: ENTRY, name: NAME, about: ABOUT },
    ['entry'],
    (before, args) => {
      const document = copyOf(before);
      const { id } = entryOf(document, textArg(args, 'entry'));
      setEntry(document, id, {
        ...(args.name === undefined ? {} : { name: textArg(args, 'name') }),
        ...(args.about === undefined ? {} : { about: textArg(args, 'about', true) }),
      });
      return { document, said: 'Changed it: "' + entryOf(document, id).name + '".', label: 'Change Entry' };
    },
  ),
  agentFunction(
    'move_entry',
    'Moves an entry to another place in the list.',
    { entry: ENTRY, to: { type: 'integer', minimum: 1, description: 'The place it gets, counted from 1.' } },
    ['entry', 'to'],
    (before, args) => {
      const document = copyOf(before);
      const { id, name } = entryOf(document, textArg(args, 'entry'));
      moveEntry(document, id, (numberArg(args, 'to', true) ?? 1) - 1);
      return { document, said: 'Moved "' + name + '".', label: 'Move Entry' };
    },
  ),
  agentFunction('remove_entry', 'Removes an entry.', { entry: ENTRY }, ['entry'], (before, args) => {
    const document = copyOf(before);
    const { id, name } = entryOf(document, textArg(args, 'entry'));
    removeEntry(document, id);
    return { document, said: 'Removed "' + name + '".', label: 'Remove Entry' };
  }),
];

export const agent: AgentForm<ToolDocument> = {
  name: '@SHORT@',
  about: @Q_ABOUT@,
  read: source => form.text.read(source) as ToolDocument,
  write: (doc, was) => form.text.write(doc, was),
  describe,
  functions: withMeta(functions, {
    add_entry: {
      title: 'Add an entry',
      effect: { does: 'adds' },
      examples: [{ name: 'First entry', about: 'What it is about.' }],
    },
    set_entry: {
      title: 'Change an entry',
      effect: { does: 'changes' },
      examples: [{ entry: 'First entry', name: 'Start' }],
    },
    move_entry: { title: 'Move an entry', effect: { does: 'changes' }, examples: [{ entry: 'First entry', to: 2 }] },
    remove_entry: { title: 'Remove an entry', effect: { does: 'removes' }, examples: [{ entry: 'First entry' }] },
  }),
};
`;

const TEST = `/* What a document of @NAME@ does: it is read back as it was written, its changes, its faults and the agent's functions. */
import assert from @'node:assert/strict';
import { test } from @'node:test';
import { form } from @'../disk/disk';
import { newExampleFile } from @'../disk/starter';
import { emptyDocument } from @'../document';
import { addEntry, moveEntry, removeEntry, setEntry } from @'../format/edits';
import { findingsOf, readsDocument } from @'../format/findings';
import { agent } from @'../service/agent/agent';

test('what a new one starts with is read back as it was written, and nothing is wrong with it', () => {
  const doc = newExampleFile('Example');
  assert.deepEqual(form.text.read(form.text.write(doc)), doc);
  assert.equal(readsDocument(doc), undefined);
  assert.deepEqual(findingsOf(doc), []);
});

test('entries are added, changed, moved and removed', () => {
  const doc = emptyDocument();
  const one = addEntry(doc, 'One');
  const two = addEntry(doc, 'Two', 'The second');
  setEntry(doc, one.id, { name: 'First', about: 'Now the first' });
  assert.equal(doc.entries[0]?.about, 'Now the first');
  moveEntry(doc, two.id, 0);
  assert.deepEqual(
    doc.entries.map(entry => entry.name),
    ['Two', 'First'],
  );
  removeEntry(doc, two.id);
  assert.deepEqual(
    doc.entries.map(entry => entry.name),
    ['First'],
  );
});

test('two entries with one id are a fault', () => {
  const doc = emptyDocument();
  addEntry(doc, 'One', '', 'same');
  addEntry(doc, 'Two', '', 'same');
  assert.equal(findingsOf(doc).length, 1);
});

test('the agent adds an entry, and is told what is there', () => {
  const add = agent.functions.find(one => one.name === 'add_entry');
  const done = add?.run(emptyDocument(), { name: 'By the agent' });
  assert.ok(done?.document);
  assert.match(agent.describe(done.document), /By the agent/);
});
`;

/** The files of a designer, by their paths, with what is said of the tool left as words between @. */
export const DESIGNER: Texts = {
  'document.ts': DOCUMENT,
  'format/edits.ts': EDITS,
  'format/findings.ts': FINDINGS,
  'disk/starter.ts': STARTER,
  'client/opened.ts': VIEW,
  'client/opened.tsx': TEMPLATE,
  'client/view.css': STYLE,
  'service/collaborate/collaborate.ts': COLLABORATE,
  'service/agent/agent.ts': AGENT,
  'tests/@TOOL@.test.ts': TEST,
};

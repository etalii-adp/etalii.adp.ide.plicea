/* What the service of a new diagram starts with, and its tests: how it is shared, the functions of the agent, and what
   its document does. */
import type { Texts } from '../work';

const COLLABORATE = `/* How @NAME@ is shared by a collaboration: each thing and each relation a part of its own, so that two people who change
   two of them keep both changes. */
import type { Sharing } from @'../../../../../ide/ide-collaboration/0.0.1/public';
import { form as disk } from @'../../disk/disk';
import { emptyDocument, isToolDocument, type Relation, type Thing, type ToolDocument } from @'../../document';

export const form: Sharing = kit =>
  kit.partsForm<ToolDocument>({
    kind: '@SHORT@',
    fileKind: 'adp/@TOOL@@@VERSION@',
    called: @Q_NAME@,
    isDocument: isToolDocument,
    empty: emptyDocument,
    partsOf: doc => [
      ...doc.things.map(value => ({ list: 'things', key: value.id, value })),
      ...doc.relations.map(value => ({ list: 'relations', key: value.id, value })),
    ],
    docOf: parts => {
      const things = parts.filter(one => one.list === 'things').map(one => one.value as Thing);
      const there = new Set(things.map(one => one.id));
      return {
        things,
        /* a relation whose thing somebody else removed goes with it */
        relations: parts
          .filter(one => one.list === 'relations')
          .map(one => one.value as Relation)
          .filter(one => there.has(one.from) && there.has(one.to)),
      };
    },
    text: disk.text,
  });
`;

const AGENT = `/* What @NAME@ offers the agent: the diagram in words, and the functions that change it as a person does on the canvas.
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
import type { Thing, ToolDocument } from @'../../document';
import { addThing, relate, removeThing, setThing, unrelate } from @'../../format/edits';
import { findingsOf } from @'../../format/findings';

const THING = { type: 'string', description: 'The thing, by its name or its id.' } as const;
const NAME = { type: 'string', description: 'What the thing is called.' } as const;
const ABOUT = { type: 'string', description: 'What the thing is, in a sentence or two.' } as const;
const X = { type: 'number', minimum: 0, description: 'How far it is from the left, in pixels; things are 160 wide.' } as const;
const Y = { type: 'number', minimum: 0, description: 'How far it is from the top, in pixels; things are 56 high.' } as const;

const thingOf = (doc: ToolDocument, named: string): Thing =>
  nth(
    doc.things,
    namedIn(
      doc.things,
      named,
      'thing',
      one => one.id,
      one => one.name,
    ),
  );

/** The document in words, for the agent: its things, how they are related, and what is wrong in it. */
export function describe(doc: ToolDocument): string {
  const names = new Map(doc.things.map(one => [one.id, one.name]));
  return [
    'Things (' + doc.things.length + '):',
    ...doc.things.map(
      one =>
        '- "' + one.name + '" (id ' + one.id + ') at ' + one.x + ', ' + one.y + (one.about ? ': ' + one.about : ''),
    ),
    'Relations (' + doc.relations.length + '):',
    ...doc.relations.map(
      one =>
        '- "' + (names.get(one.from) ?? one.from) + '" ' + (one.says ?? 'leads to') + ' "' + (names.get(one.to) ?? one.to) + '"',
    ),
    ...findingsOf(doc).map(one => 'Wrong: ' + one),
  ].join('\\n');
}

const functions: ReadonlyArray<AgentFunction<ToolDocument>> = [
  agentFunction(
    'add_thing',
    'Adds a thing to the canvas, at a free place where no place is given.',
    { name: NAME, about: ABOUT, x: X, y: Y },
    ['name'],
    (before, args) => {
      const document = copyOf(before);
      const [x, y] = [numberArg(args, 'x'), numberArg(args, 'y')];
      const { id, name } = addThing(document, textArg(args, 'name'), {
        about: textArg(args, 'about', true),
        ...(x === undefined || y === undefined ? {} : { at: { x, y } }),
      });
      return { document, said: 'Added "' + name + '" (id ' + id + ').', label: 'Add Thing' };
    },
  ),
  agentFunction(
    'set_thing',
    'Changes the name, the text or the place of a thing. What is left out stays as it is.',
    { thing: THING, name: NAME, about: ABOUT, x: X, y: Y },
    ['thing'],
    (before, args) => {
      const document = copyOf(before);
      const { id } = thingOf(document, textArg(args, 'thing'));
      setThing(document, id, {
        ...(args.name === undefined ? {} : { name: textArg(args, 'name') }),
        ...(args.about === undefined ? {} : { about: textArg(args, 'about', true) }),
        ...(args.x === undefined ? {} : { x: numberArg(args, 'x') }),
        ...(args.y === undefined ? {} : { y: numberArg(args, 'y') }),
      });
      return { document, said: 'Changed it: "' + thingOf(document, id).name + '".', label: 'Change Thing' };
    },
  ),
  agentFunction('remove_thing', 'Removes a thing with its relations.', { thing: THING }, ['thing'], (before, args) => {
    const document = copyOf(before);
    const { id, name } = thingOf(document, textArg(args, 'thing'));
    removeThing(document, id);
    return { document, said: 'Removed "' + name + '".', label: 'Remove Thing' };
  }),
  agentFunction(
    'relate',
    'Draws a relation from a thing to another, or changes what the relation that is there says.',
    {
      from: THING,
      to: THING,
      says: { type: 'string', description: 'What the relation says, in a few words, as "leads to".' },
    },
    ['from', 'to'],
    (before, args) => {
      const document = copyOf(before);
      const [from, to] = [thingOf(document, textArg(args, 'from')), thingOf(document, textArg(args, 'to'))];
      if (!relate(document, from.id, to.id, textArg(args, 'says', true))) {
        throw new Error('A thing is related to another thing, and not to itself.');
      }
      return { document, said: 'Related "' + from.name + '" to "' + to.name + '".', label: 'Relate' };
    },
  ),
  agentFunction(
    'unrelate',
    'Removes the relation from a thing to another.',
    { from: THING, to: THING },
    ['from', 'to'],
    (before, args) => {
      const document = copyOf(before);
      const [from, to] = [thingOf(document, textArg(args, 'from')), thingOf(document, textArg(args, 'to'))];
      unrelate(document, from.id, to.id);
      return { document, said: '"' + from.name + '" does not lead to "' + to.name + '".', label: 'Remove Relation' };
    },
  ),
];

export const agent: AgentForm<ToolDocument> = {
  name: '@SHORT@',
  about: @Q_ABOUT@,
  read: source => form.text.read(source) as ToolDocument,
  write: (doc, was) => form.text.write(doc, was),
  describe,
  functions: withMeta(functions, {
    add_thing: { title: 'Add a thing', effect: { does: 'adds' }, examples: [{ name: 'First thing' }] },
    set_thing: {
      title: 'Change a thing',
      effect: { does: 'changes' },
      examples: [{ thing: 'First thing', name: 'Start', x: 60, y: 60 }],
    },
    remove_thing: { title: 'Remove a thing', effect: { does: 'removes' }, examples: [{ thing: 'First thing' }] },
    relate: {
      title: 'Relate two things',
      effect: { does: 'adds', repeatable: true },
      examples: [{ from: 'First thing', to: 'Second thing', says: 'leads to' }],
    },
    unrelate: {
      title: 'Remove a relation',
      effect: { does: 'removes' },
      examples: [{ from: 'First thing', to: 'Second thing' }],
    },
  }),
};
`;

const TEST = `/* What a document of @NAME@ does: it is read back as it was written, its changes, its faults and the agent's functions. */
import assert from @'node:assert/strict';
import { test } from @'node:test';
import { linesOf } from @'../client/opened';
import { form } from @'../disk/disk';
import { newExampleFile } from @'../disk/starter';
import { emptyDocument } from @'../document';
import { addThing, relate, removeThing, setThing } from @'../format/edits';
import { findingsOf, readsDocument } from @'../format/findings';
import { agent } from @'../service/agent/agent';

test('what a new one starts with is read back as it was written, and nothing is wrong with it', () => {
  const doc = newExampleFile('Example');
  assert.deepEqual(form.text.read(form.text.write(doc)), doc);
  assert.equal(readsDocument(doc), undefined);
  assert.deepEqual(findingsOf(doc), []);
});

test('things are added at free places, related, changed and removed with their relations', () => {
  const doc = emptyDocument();
  const [one, other] = [addThing(doc, 'One'), addThing(doc, 'Other')];
  assert.notDeepEqual([one.x, one.y], [other.x, other.y]);
  relate(doc, one.id, other.id, 'needs');
  relate(doc, one.id, other.id);
  relate(doc, one.id, one.id);
  assert.deepEqual(
    doc.relations.map(relation => relation.says),
    ['needs'],
  );
  assert.equal(linesOf(doc).length, 1);
  setThing(doc, one.id, { name: 'First', x: -5 });
  assert.equal(doc.things[0]?.x, 0);
  removeThing(doc, other.id);
  assert.deepEqual(doc.relations, []);
});

test('a relation to a thing that is not there is a fault', () => {
  const doc = emptyDocument();
  const one = addThing(doc, 'One');
  doc.relations.push({ id: 'r', from: one.id, to: 'gone' });
  assert.equal(findingsOf(doc).length, 1);
});

test('the agent adds and relates things, and is told what is there', () => {
  const run = (name: string, doc = emptyDocument(), args = {}): ReturnType<typeof emptyDocument> => {
    const done = agent.functions.find(one => one.name === name)?.run(doc, args);
    assert.ok(done?.document);
    return done.document;
  };
  const both = run('add_thing', run('add_thing', emptyDocument(), { name: 'One' }), { name: 'Other' });
  const doc = run('relate', both, { from: 'One', to: 'Other', says: 'needs' });
  assert.match(agent.describe(doc), /"One" needs "Other"/);
});
`;

export const DIAGRAM_SERVICE: Texts = {
  'service/collaborate/collaborate.ts': COLLABORATE,
  'service/agent/agent.ts': AGENT,
  'tests/@TOOL@.test.ts': TEST,
};

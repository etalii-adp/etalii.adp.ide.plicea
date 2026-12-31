/* What the canvas of a project's structure offers the agent a person set (library-project-structure, agent.ts): the canvas in words, and
   the functions that put C# types on it, read from the file that declares each, shapes, patterns, notes and relations,
   change them and take them away, each answering a new document and refusing in words what the tool refuses. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { userTools } from '../../../../../core/loader/set';
import type { StructureDocument } from '../../../../libraries/library-project-structure/0.0.1/public';
import { agent } from '../service/service';
import { nth, present } from '../../../../../core/platform/present';

const READS = userTools().reads;
const SOURCES: Readonly<Record<string, string>> = {
  'Feeder.cs': '\uFEFFnamespace Atlas; public class Feeder { public int Length; }',
  'Losses/Models.cs': 'namespace Atlas.Losses; public interface ILossModel { } public class Resistive : ILossModel { }',
};
const files = {
  bytes: (path: string): Promise<Uint8Array> =>
    path in SOURCES
      ? Promise.resolve(new TextEncoder().encode(SOURCES[path]))
      : Promise.reject(new Error('it is not there')),
};
/* as the program runs a function: what it prepares first, then the function itself */
async function run(doc: StructureDocument, name: string, args: Record<string, unknown>) {
  const one = agent.functions.find(fn => fn.name === name);
  assert.ok(one, name);
  const before = structuredClone(doc);
  const prepared: unknown = one.prepares ? await one.prepares(doc, args, files) : undefined;
  const done = one.run(doc, args, { prepared });
  assert.deepEqual(doc, before, `${name} changed the document it was given`);
  if (done.document) {
    assert.equal(
      present(READS['code-dotnet-project-structure'], "READS['code-dotnet-project-structure']")(done.document),
      undefined,
    );
  }
  return { said: done.said, doc: done.document ?? doc };
}
const start = () =>
  run({ elements: [], relations: [] }, 'add_types', {
    types: [
      { type: 'Feeder', file: './Feeder.cs' },
      { type: 'Atlas.Losses.ILossModel', file: 'Losses/Models.cs', shown_as: 'pattern/strategy' },
      { type: 'Resistive', file: 'Losses\\Models.cs', x: 900, y: 40 },
      { type: 'Nobody', file: 'Feeder.cs' },
      { type: 'Lost', file: 'Lost.cs' },
      { type: 'Out', file: '../Out.cs' },
    ],
  });

test('types are added from the files that declare them, and one that is not there is refused alone', async () => {
  const { doc, said } = await start();
  assert.deepEqual(
    doc.elements.map(one => one.is === 'type' && [one.type, one.form, one.file, one.figure, one.x]),
    [
      ['Atlas.Feeder', 'class', 'Feeder.cs', undefined, 0],
      ['Atlas.Losses.ILossModel', 'interface', 'Losses/Models.cs', 'pattern/strategy', 280],
      ['Atlas.Losses.Resistive', 'class', 'Losses/Models.cs', undefined, 900],
    ],
  );
  assert.match(said, /Added 3 types/);
  assert.match(said, /no type "Nobody": it declares Atlas\.Feeder/);
  assert.match(said, /Lost\.cs could not be read/);
  assert.match(said, /no C# file at or below/);
  await assert.rejects(run(doc, 'add_types', { types: [{ type: 'Nobody', file: 'Feeder.cs' }] }), /Nobody/);
});

test('elements are linked at the roles of a pattern, and a relation is changed and taken away', async () => {
  const { doc: types } = await start();
  const { doc, said } = await run(types, 'add_relations', {
    relations: [
      { from: 'Resistive', to: 'ILossModel', to_anchor: 'strategy-1', label: 'implements' },
      { from: 'Feeder', to: 'ILossModel', to_anchor: 'nowhere' },
      { from: 'Feeder', to: 'Feeder' },
    ],
  });
  assert.equal(doc.relations.length, 1);
  assert.equal(nth(doc.relations, 0).toAnchor, 'strategy-1');
  assert.match(said, /Drew 1 relation\./);
  assert.match(agent.describe(doc), /- "Resistive" to "ILossModel" \(at strategy-1\), "implements"/);
  const changed = await run(doc, 'change_relation', { from: 'Resistive', to: 'ILossModel', label: '', to_anchor: '' });
  assert.deepEqual(Object.keys(nth(changed.doc.relations, 0)).sort(), ['from', 'id', 'to']);
  await assert.rejects(
    run(doc, 'change_relation', { from: 'Resistive', to: 'ILossModel', to_anchor: 'x' }),
    /no anchor/,
  );
  await assert.rejects(run(doc, 'change_relation', { relation: nth(doc.relations, 0).id }), /Say what to change/);
  assert.equal((await run(doc, 'remove_relation', { relation: nth(doc.relations, 0).id })).doc.relations.length, 0);
  assert.equal((await run(doc, 'remove_elements', { elements: ['ILossModel'] })).doc.relations.length, 0);
});

test('shapes, patterns and notes are added and changed, each only as it can be', async () => {
  const { doc: types } = await start();
  const shaped = (await run(types, 'add_figure', { visual: 'flowchart/decision', label: 'Too hot?', x: 10, y: 20 }))
    .doc;
  const noted = (await run(shaped, 'add_note', { text: '# Read me', colour: 'teal' })).doc;
  assert.deepEqual(
    noted.elements.slice(3).map(one => one.is),
    ['figure', 'note'],
  );
  await assert.rejects(run(noted, 'add_figure', { visual: 'pattern/none' }), /list_visuals/);
  await assert.rejects(run(noted, 'add_note', {}), /either text or document/);
  await assert.rejects(run(noted, 'add_note', { document: 'notes.md' }), /no id/);
  const typed = (await run(noted, 'change_element', { element: 'ILossModel', as_source: true, x: 5 })).doc;
  const [, second] = typed.elements;
  assert.ok(second?.is === 'type' && second.figure === undefined && second.x === 5);
  assert.match((await run(noted, 'change_element', { element: 'Too hot?', label: 'Cold?' })).said, /says "Cold\?"/);
  await assert.rejects(run(noted, 'change_element', { element: 'Feeder', label: 'Other' }), /what its source calls it/);
  await assert.rejects(run(noted, 'change_element', { element: 'Feeder', text: 'Other' }), /Only a note/);
  await assert.rejects(run(noted, 'change_element', { element: 'Feeder' }), /Say what to change/);
});

test('a type that moved to another file is pointed at it, and keeps its place', async () => {
  const { doc } = await start();
  const old: StructureDocument = structuredClone(doc);
  const feeder = nth(old.elements, 0);
  assert.ok(feeder.is === 'type');
  feeder.file = 'Old.cs';
  const moved = nth((await run(old, 'change_type_file', { element: 'Feeder', file: 'Feeder.cs' })).doc.elements, 0);
  assert.ok(moved.is === 'type');
  assert.deepEqual([moved.file, moved.x], ['Feeder.cs', feeder.x]);
  await assert.rejects(
    run(old, 'change_type_file', { element: 'Feeder', file: 'Losses/Models.cs' }),
    /no type "Feeder"/,
  );
});

test('the visuals are listed with what each anchor means, and what the file holds is read', async () => {
  const { said } = await run({ elements: [], relations: [] }, 'list_visuals', { group: 'pattern' });
  assert.match(said, /pattern\/observer: Observer\..*left \(Subject\).*observer-1 \(An observer\)/);
  assert.doesNotMatch(said, /flowchart/);
  assert.deepEqual(agent.read(''), { elements: [], relations: [] });
  assert.throws(() => agent.read('{"nodes":[]}'), /has elements/);
});

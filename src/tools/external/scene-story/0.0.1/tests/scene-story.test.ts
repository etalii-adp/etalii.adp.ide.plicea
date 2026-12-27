/* The Scene Story: a new story says only that it names no scene, its checks read the scene it names beside it, the
   agent tells a story by its functions and the file stays YAML that says what it is, and the story of the Riverside
   substation in the Atlas example has nothing wrong in it. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { present } from '../../../../../core/platform/present';
import type { Finding } from '../../../../../core/platform/service/statement';
import { form } from '../disk/disk';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import type { StoryDocument } from '../document';
import { agent } from '../service/agent/agent';
import { checks as checked } from '../service/checks/checks';

const checks = async (file: Parameters<typeof checked>[0]): Promise<string[]> =>
  (await checked(file)).map(one => (typeof one === 'string' ? one : (one as Finding).message));
const SCENE =
  '#usda 1.0\n\ndef Xform "World"\n{\n    def Cube "Pump"\n    {\n    }\n\n    def Camera "Overview"\n    {\n    }\n}\n';
const run = (doc: StoryDocument, name: string, args: Record<string, unknown>): StoryDocument => {
  const done = present(
    agent.functions.find(one => one.name === name),
    name,
  ).run(doc, args, {}) as { document?: StoryDocument };
  return present(done.document, name);
};

test('a new story says that it names no scene, and its checks read the scene it names', async () => {
  for (const document of [newExampleFile(), newEmptyFile()]) {
    assert.deepEqual(await checks({ text: '', document }), [
      'The story names no scene: say which USD scene it is about',
    ]);
  }
  const doc = run(run(newEmptyFile(), 'set_scene', { scene: 'plant.usda' }), 'add_shot', {
    name: 'Arrival',
    camera: '/World/Pump',
  });
  const beside = (path: string): Promise<string | undefined> =>
    Promise.resolve(path === 'plant.usda' ? SCENE : undefined);
  assert.deepEqual(await checks({ text: '', document: doc, beside }), [
    'The shot "Arrival" looks through /World/Pump, which is no camera',
  ]);
  assert.deepEqual(await checks({ text: '', document: { ...doc, scene: 'gone.usda' }, beside }), [
    'The scene gone.usda is not there, or is no text',
  ]);
  assert.deepEqual(await checks({ text: '', document: doc }), []);
});

test('the agent tells a story by its functions, and refuses what does not fit', () => {
  assert.equal(agent.name, 'scene_story');
  let doc = run(newEmptyFile(), 'set_scene', { scene: 'plant.usda' });
  doc = run(doc, 'add_shot', { name: 'Arrival', seconds: 5, camera: '/World/Overview', caption: 'The plant.' });
  doc = run(doc, 'add_shot', { name: 'Pump', from: 0, to: 48 });
  doc = run(doc, 'add_shot', { name: 'Gate', after: 'Arrival' });
  doc = run(doc, 'move_shot', { shot: 'Gate', place: 3 });
  doc = run(doc, 'add_interaction', { name: 'Open the pump', on: '/World/Pump', does: 'go', shot: 'Pump' });
  doc = run(doc, 'add_interaction', { name: 'Ask', on: '/World/Pump', does: 'say', text: 'Pump 3.' });
  doc = run(doc, 'add_effect', { name: 'Hot', kind: 'smoke', on: '/World/Pump', color: '#FF0000', shots: ['Pump'] });
  doc = run(doc, 'change_effect', { effect: 'Hot', kind: 'glow', size: 2, shots: [] });
  doc = run(doc, 'change_interaction', { interaction: 'Ask', does: 'go', shot: 'Arrival' });
  doc = run(doc, 'change_shot', { shot: 'Pump', seconds: 8, caption: 'It runs.' });
  doc = run(doc, 'remove_shot', { shot: 'Gate' });
  assert.deepEqual(
    doc.shots.map(shot => [shot.name, shot.seconds, shot.caption]),
    [
      ['Arrival', 5, 'The plant.'],
      ['Pump', 8, 'It runs.'],
    ],
  );
  assert.deepEqual(
    doc.interactions.map(one => [one.does, one.shot, one.text]),
    [
      ['go', doc.shots[1]?.id, undefined],
      ['go', doc.shots[0]?.id, undefined],
    ],
  );
  assert.deepEqual(
    doc.effects.map(one => [one.kind, one.color, one.size, one.shots]),
    [['glow', '#ff0000', 2, undefined]],
  );
  const said = agent.describe(doc);
  assert.match(said, /2\. "Pump" \(id \w{25}, from 5 s for 8 s, through no camera of the scene, time codes 0 to 48/);
  assert.match(said, /a click on \/World\/Pump goes to the shot "Pump"/);
  assert.doesNotMatch(said, /What is wrong/);
  for (const [name, args, why] of [
    ['add_shot', { name: 'Odd', seconds: 0 }, /seconds is a number from 0.1/],
    ['add_shot', { name: 'Odd', to: 4 }, /says the one it runs from as well/],
    ['add_interaction', { name: 'Odd', on: 'Pump', does: 'go', shot: 'Pump' }, /on is the path of a prim/],
    ['add_interaction', { name: 'Odd', on: '/World/Pump', does: 'go', shot: 'None' }, /shot/],
    ['add_effect', { name: 'Odd', kind: 'fire', on: '/World/Pump' }, /kind is one of smoke, sparks, glow, pulse/],
    ['set_scene', { scene: '../plant.usda' }, /in the folder of the story or under it/],
  ] as const) {
    assert.throws(() => run(doc, name, args), why);
  }
  /* the file is YAML that says what it is, an entry to a line, and is read back as it was written */
  const was = 'id: 1ed7zg1kzwnaw511br7rhzwsr\nname: "Tour"\nkind: adp/scene-story@0.0.1\nstory: 1\nscene: ""\n';
  const text = agent.write(doc, was);
  assert.match(
    text,
    /^id: 1ed7zg1kzwnaw511br7rhzwsr\nname: "Tour"\nkind: adp\/scene-story@0\.0\.1\nstory: 1\nscene: "plant\.usda"\nshots:\n {2}- \{ id: /,
  );
  assert.deepEqual(agent.read(text), doc);
  assert.equal(agent.write(doc, text), text);
  assert.deepEqual((form.read(text) as { document?: StoryDocument }).document, doc);
});

test('the story of the Riverside substation in the Atlas example has nothing wrong in it', async () => {
  const folder = 'examples/atlas-platform/digital-twin/';
  const text = readFileSync(`${folder}morning-round.adp`, 'utf8');
  const doc = agent.read(text);
  assert.equal(doc.shots.length, 4);
  assert.deepEqual(
    await checks({
      text,
      document: doc,
      beside: path => Promise.resolve(readFileSync(folder + path, 'utf8')),
    }),
    [],
  );
});

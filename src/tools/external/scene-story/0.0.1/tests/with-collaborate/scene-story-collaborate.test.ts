/* A Scene Story shared with others (spec 102): its shots, interactions and effects as objects with ids and the scene
   it names one object more, a shot whose caption changed the only object that changes, two shots added by two people
   both kept, and a story whose ids cannot be shared given new ones, with what named a shot naming it still. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ordersOf, sharedFormOf } from '../../../../../base/collaborate/0.0.1/service/public';
import { changeOf } from '../../../../../ide/ide-collaboration/0.0.1/public';
import {
  STORY_LINES,
  addShot,
  storyDocOf,
  storyFindings,
  storyNeedsIds,
  storySharedOf,
} from '../../../../../libraries/library-scene/0.0.1/public';
import type { StoryDocument } from '../../document';

const A = '1ed7zg1kzwnaw511br7rhzwsr';
const B = '2ed7zg1kzwnaw511br7rhzwsr';
const C = '3ed7zg1kzwnaw511br7rhzwsr';
const D = '4ed7zg1kzwnaw511br7rhzwsr';
const told = (): StoryDocument => ({
  story: 1,
  scene: 'plant.usda',
  shots: [
    { id: A, name: 'Arrival', camera: '/World/Overview', seconds: 4, caption: 'The plant.' },
    { id: B, name: 'Pump', from: 0, to: 48, seconds: 6 },
  ],
  interactions: [{ id: C, name: 'Open the pump', on: '/World/Pump', does: 'go', shot: B }],
  effects: [{ id: D, name: 'Hot', kind: 'smoke', on: '/World/Pump', color: '#ff0000', size: 2, shots: [B] }],
});
const sharedOf = (doc: StoryDocument, before?: ReturnType<typeof storySharedOf>) =>
  storySharedOf(ordersOf, doc, before);

test('a story is its objects and back, and one whose ids cannot be shared gets new ones', () => {
  assert.equal(sharedFormOf('scene-story')?.fileKind, 'adp/scene-story@0.0.1');
  const shared = sharedOf(told());
  assert.deepEqual(storyDocOf(shared), told());
  assert.deepEqual(
    shared.objects.map(object => object.id),
    ['d.story', `s.${A}`, `s.${B}`, `i.${C}`, `e.${D}`],
  );
  for (const object of shared.objects) {
    assert.deepEqual(STORY_LINES.objectOf(STORY_LINES.lineOf(object)), object);
  }
  assert.equal(storyNeedsIds(told()), false);
  const odd = told();
  odd.shots[1] = { ...odd.shots[1], id: 'pump', name: 'Pump', seconds: 6 };
  odd.interactions[0] = {
    ...odd.interactions[0],
    id: C,
    name: 'Open the pump',
    on: '/World/Pump',
    does: 'go',
    shot: 'pump',
  };
  odd.effects[0] = { ...odd.effects[0], id: A, name: 'Hot', kind: 'smoke', on: '/World/Pump', shots: ['pump'] };
  assert.equal(storyNeedsIds(odd), true);
  const given = storyDocOf(sharedOf(odd));
  assert.equal(storyNeedsIds(given), false);
  assert.deepEqual([given.interactions[0]?.shot, given.effects[0]?.shots], [given.shots[1]?.id, [given.shots[1]?.id]]);
  assert.deepEqual(storyFindings(given), []);
  assert.equal(STORY_LINES.objectOf(`{"id":"s.${A}","t":"s","order":0}`), undefined);
  assert.equal(STORY_LINES.objectOf(`{"id":"s.${A}","t":"s","order":0,"name":"A","seconds":"long"}`), undefined);
  assert.equal(STORY_LINES.objectOf('{"id":"s.short","t":"s","order":0,"name":"A"}'), undefined);
  assert.equal(STORY_LINES.objectOf('{"id":"d.other","t":"d","order":0,"story":1}'), undefined);
});

test('a shot whose caption changed is the only object that changes, and two shots added by two people both stay', () => {
  const before = sharedOf(told());
  const said = told();
  said.shots[0] = { ...said.shots[0], id: A, name: 'Arrival', seconds: 4, caption: 'The plant at dawn.' };
  assert.deepEqual(
    changeOf(before, sharedOf(said, before), STORY_LINES).set.map(object => object.id),
    [`s.${A}`],
  );
  const moved = told();
  moved.scene = 'yard.usda';
  assert.deepEqual(
    changeOf(before, sharedOf(moved, before), STORY_LINES).set.map(object => object.id),
    ['d.story'],
  );
  const one = told();
  addShot(one, { name: 'Gate' });
  const other = told();
  addShot(other, { name: 'Roof' }, A);
  const added = [sharedOf(one, before), sharedOf(other, before)].flatMap(
    shared => changeOf(before, shared, STORY_LINES).set,
  );
  assert.deepEqual(added.map(object => (object as { name?: string }).name).sort(), ['Gate', 'Roof']);
  const both = storyDocOf({ objects: [...before.objects, ...added] });
  assert.deepEqual(
    both.shots.map(shot => shot.name),
    ['Arrival', 'Roof', 'Pump', 'Gate'],
  );
});

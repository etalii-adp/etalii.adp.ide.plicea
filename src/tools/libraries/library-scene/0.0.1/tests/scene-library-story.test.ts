/* The story of a scene: its storyline is the shots one after the other, each at its time codes; an interaction is found
   by the prim that is clicked or one it is under; an effect is drawn in the shots it names; taking a shot away takes
   what names it along; and what is wrong with a story is said, with the scene it is about where that is known. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isShortGuid } from '../../../../../core/platform/ids';
import { present } from '../../../../../core/platform/present';
import { sceneKnown } from '../backend/describe-story';
import { STORYLINE } from '../client/adapters/story-adapter/story-sheets';
import { storyAdapter } from '../client/adapters/story-adapter';
import {
  addEffect,
  addInteraction,
  addShot,
  drawnIn,
  emptyStory,
  entryOf,
  interactionOn,
  keyed,
  lengthOf,
  moveShot,
  removeEntries,
  showingAt,
  startOf,
  storyOf,
  type StoryDocument,
} from '../story/document';
import { findingsOf } from '../story/findings';
import { insideOf } from '../../../../../../test/support/stand-in';

const SCENE = `#usda 1.0
(
    endTimeCode = 48
    startTimeCode = 0
    timeCodesPerSecond = 24
)

def Xform "World"
{
    def Xform "Pump"
    {
        double3 xformOp:translate.timeSamples = {
            0: (0, 0, 0),
            48: (2, 0, 0),
        }
        uniform token[] xformOpOrder = ["xformOp:translate"]

        def Cube "Housing"
        {
        }
    }

    def Camera "Overview"
    {
    }
}
`;
const idOf = (key: string): string => present(keyed(key), key).id;
function told(): { doc: StoryDocument; arrival: string; pump: string } {
  const doc = emptyStory();
  doc.scene = 'plant.usda';
  const arrival = idOf(addShot(doc, { name: 'Arrival', seconds: 4, camera: '/World/Overview' }));
  const pump = idOf(addShot(doc, { name: 'Pump', seconds: 6, from: 0, to: 48 }));
  return { doc, arrival, pump };
}

test('the storyline is the shots one after the other, each at its time codes', () => {
  const { doc, arrival, pump } = told();
  assert.ok(isShortGuid(arrival) && isShortGuid(pump));
  assert.equal(lengthOf(doc), 10);
  assert.deepEqual([startOf(doc, arrival), startOf(doc, pump), startOf(doc, 'none')], [0, 4, undefined]);
  assert.equal(showingAt(doc, 1)?.shot.id, arrival);
  assert.equal(showingAt(doc, 1)?.code, undefined);
  const half = present(showingAt(doc, 7), 'the shot at 7 s');
  assert.deepEqual([half.shot.id, half.index, half.share, half.code], [pump, 1, 0.5, 24]);
  /* the end of the storyline is the end of its last shot */
  assert.equal(showingAt(doc, 10)?.code, 48);
  assert.equal(showingAt(emptyStory(), 0), undefined);
  /* a shot is added after another, and moved */
  const between = idOf(addShot(doc, { name: 'Gate' }, arrival));
  assert.deepEqual(
    doc.shots.map(shot => shot.id),
    [arrival, between, pump],
  );
  assert.equal(moveShot(doc, between, 1), true);
  assert.equal(moveShot(doc, between, 1), false);
  assert.deepEqual(
    doc.shots.map(shot => shot.name),
    ['Arrival', 'Pump', 'Gate'],
  );
});

test('a click is answered by the interaction of the prim or of one it is under, and an effect is drawn in its shots', () => {
  const { doc, arrival, pump } = told();
  const opens = idOf(addInteraction(doc, { name: 'Open the pump', on: '/World/Pump', does: 'go', shot: pump }));
  assert.equal(interactionOn(doc, '/World/Pump/Housing')?.id, opens);
  assert.equal(interactionOn(doc, '/World/Pump')?.id, opens);
  assert.equal(interactionOn(doc, '/World/Pumphouse'), undefined);
  const smoke = idOf(addEffect(doc, { kind: 'smoke', on: '/World/Pump', shots: [pump] }));
  const effect = present(doc.effects[0], 'the effect');
  assert.equal(effect.name, 'Smoke 1');
  assert.deepEqual(
    [drawnIn(effect, doc.shots[0]), drawnIn(effect, doc.shots[1]), drawnIn(effect, undefined)],
    [false, true, false],
  );
  assert.equal(entryOf(doc, `effects/${smoke}`), effect);
  assert.equal(entryOf(doc, '/World/Pump'), undefined);
  assert.deepEqual(findingsOf(doc, sceneKnown(SCENE)), []);
  /* a shot that is taken away takes what named it along */
  removeEntries(doc, [`shots/${pump}`]);
  assert.equal(doc.interactions[0]?.shot, undefined);
  assert.equal(doc.effects[0]?.shots, undefined);
  assert.deepEqual(
    findingsOf(doc).map(one => one.message),
    ['The interaction "Open the pump" goes to a shot and names none'],
  );
  assert.equal(startOf(doc, arrival), 0);
});

test('what is wrong with a story is said, with the scene it names where that is known', () => {
  assert.deepEqual(
    findingsOf(emptyStory()).map(one => one.message),
    ['The story names no scene: say which USD scene it is about'],
  );
  const doc = storyOf({
    scene: '../plant.usda',
    shots: [
      { id: 'a', name: 'Arrival', seconds: 0, camera: '/World/Pump' },
      { id: 'a', name: 'Late', seconds: 3, camera: '/World/Gone', from: 12, to: 96 },
    ],
    interactions: [{ id: 'b', name: 'Says', on: 'Pump', does: 'say' }],
    effects: [{ id: 'c', name: 'Fire', kind: 'fire', on: '/World/Pump', color: 'red', size: 0, shots: ['z'] }],
    notes: 'kept',
  });
  assert.equal(insideOf<{ notes: string }>(doc).notes, 'kept');
  assert.deepEqual(
    findingsOf(doc, sceneKnown(SCENE)).map(one => one.message),
    [
      'The scene "../plant.usda" is not a file in the folder of the story or under it',
      'The id "a" is used twice',
      'The shot "Arrival" is shown for 0 seconds: it is 0.1 to 3600',
      'The shot "Arrival" looks through /World/Pump, which is no camera',
      'The shot "Late" names the prim /World/Gone, which the scene does not have',
      'The shot "Late" runs to time code 96, and the scene moves from 0 to 48',
      'The interaction "Says" names "Pump", which is no path of a prim: a path starts with /',
      'The interaction "Says" says a text and has none',
      'The effect "Fire" is "fire": it is one of smoke, sparks, glow, pulse',
      'The effect "Fire" has the colour "red": a colour is written as #rrggbb',
      'The effect "Fire" has the size 0: it is above 0 and 100 at most',
      'The effect "Fire" is drawn in a shot the story does not have',
    ],
  );
});

test('on the page a click on a prim does what its interaction says, and the outline, the summary and the Toolbox follow the story', () => {
  const { doc, pump } = told();
  addInteraction(doc, { name: 'Open the pump', on: '/World/Pump', does: 'go', shot: pump });
  addInteraction(doc, { name: 'Ask', on: '/World/Overview', does: 'say', text: 'The camera at the gate.' });
  addEffect(doc, { kind: 'pulse', on: '/World/Pump' });
  const read = storyAdapter.read(JSON.stringify(doc));
  assert.equal(storyAdapter.unreadable(read), undefined);
  const clicked = present(storyAdapter.pressed, 'pressed');
  assert.deepEqual(clicked(read, '/World/Pump/Housing'), { moment: { clip: STORYLINE, seconds: 4 } });
  assert.deepEqual(clicked(read, '/World/Overview'), { says: 'The camera at the gate.' });
  /* a click on what has no interaction selects nothing, and a row of the outline is selected as ever */
  assert.deepEqual(clicked(read, '/World'), {});
  assert.equal(clicked(read, `shots/${pump}`), undefined);
  assert.deepEqual(
    storyAdapter.sections(read).map(section => [section.label, section.rows.map(row => `${row.name} (${row.note})`)]),
    [
      ['Storyline', ['Arrival (4 s, Overview)', 'Pump (6 s)']],
      ['Interactions', ['Open the pump (on Pump)', 'Ask (on Overview)']],
      ['Effects', ['Pulse 1 (Pulse at Pump)']],
    ],
  );
  assert.equal(storyAdapter.summary(read), 'plant.usda: 2 shots (10 s), 2 interactions, 1 effect');
  /* the Toolbox adds a shot after the one that is selected, and what is selected is taken away */
  const added = storyAdapter.add(JSON.stringify(doc), 'shot', [`shots/${doc.shots[0]?.id}`]);
  const after = storyAdapter.read(added.text).doc;
  assert.deepEqual(
    [after.shots.length, after.shots[1]?.name, after.shots[1]?.camera],
    [3, 'Shot 3', '/World/Overview'],
  );
  assert.deepEqual(added.keys, [`shots/${after.shots[1]?.id}`]);
  assert.equal(storyAdapter.read(storyAdapter.remove(added.text, added.keys)).doc.shots.length, 2);
  assert.equal(storyAdapter.read('{').error !== undefined, true);
});

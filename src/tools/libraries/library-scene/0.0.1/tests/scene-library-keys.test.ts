/* What moves in a USD scene: a key is what a prim is at a time, written among the time samples of the layer. Setting a
   key, changing it, taking it away and making a prim stand still are each a change of those lines alone; a prim that
   moves is placed at a time; a layer gets an end of its time with its first key; and the agent does the same. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { present } from '../../../../../core/platform/present';
import { usdAgent } from '../service/agent/agent';
import { holdStill, keyPlace, keyTimes, placePrim, removeKey, setKey, stillPlace, unkeyPlace } from '../usd/edit';
import { metaOf, type UsdLayer, type UsdPrim } from '../usd/read';
import { readUsd } from '../usd/read-usd';
import { codeAfter, timingOf, transformOf } from '../usd/xform';
import { LAYER } from './samples';

const prim = (layer: UsdLayer, path: string): UsdPrim => present(layer.byPath.get(path), path);
const placedAt = (text: string, path: string, time?: number) => transformOf(prim(readUsd(text), path), time).simple;
/* the lines of a text that another has nowhere */
const linesAdded = (before: string, after: string): string[] => {
  const had = new Set(before.split('\n'));
  return after.split('\n').filter(line => !had.has(line));
};

test('a first key makes a prim move over time, as it stood, and the other lines stay as they were', () => {
  const keyed = keyPlace(LAYER, '/World/Crate', 12).text;
  assert.deepEqual(readUsd(keyed).findings, []);
  /* the lines of the drone, which moves already, are among those the layer had */
  assert.deepEqual(linesAdded(LAYER, keyed), [
    '            12: (1, 0.5, 0),',
    '        uniform token[] xformOpOrder = ["xformOp:translate", "xformOp:rotateXYZ", "xformOp:scale"]',
    '        float3 xformOp:rotateXYZ.timeSamples = {',
    '            12: (0, 0, 0),',
    '        float3 xformOp:scale.timeSamples = {',
    '            12: (1, 1, 1),',
  ]);
  assert.equal(keyed.split('\n').length, LAYER.split('\n').length + 8);
  assert.ok(keyed.includes('# the yard, as it was surveyed'));
  assert.deepEqual(transformOf(prim(readUsd(keyed), '/World/Crate')).times, [12]);
  assert.deepEqual(placedAt(keyed, '/World/Crate', 30), {
    translate: [1, 0.5, 0],
    rotate: [0, 0, 0],
    scale: [1, 1, 1],
  });
});

test('a prim that moves is placed at a time, which sets a key of what was given there and of nothing else', () => {
  assert.throws(() => placePrim(LAYER, '/World/Drone', { translate: [1, 1, 1] }), /moves over time: say the time/);
  const placed = placePrim(LAYER, '/World/Drone', { translate: [2, 5, 0] }, 24).text;
  assert.deepEqual(linesAdded(LAYER, placed), ['            24: (2, 5, 0),']);
  assert.deepEqual(keyTimes(prim(readUsd(placed), '/World/Drone'), 'xformOp:translate'), [0, 24, 48]);
  assert.deepEqual(placedAt(placed, '/World/Drone', 12)?.translate, [1, 3.5, 0]);
  /* at a time that has a key, the key is changed */
  const again = placePrim(placed, '/World/Drone', { translate: [2, 3, 0] }, 24).text;
  assert.deepEqual(keyTimes(prim(readUsd(again), '/World/Drone'), 'xformOp:translate'), [0, 24, 48]);
  assert.deepEqual(placedAt(again, '/World/Drone', 24)?.translate, [2, 3, 0]);
  /* what does not move of it is written as one value */
  const turned = placePrim(again, '/World/Drone', { rotate: [0, 90, 0] }, 24).text;
  assert.deepEqual(linesAdded(again, turned), [
    '        uniform token[] xformOpOrder = ["xformOp:translate", "xformOp:rotateXYZ"]',
    '        float3 xformOp:rotateXYZ = (0, 90, 0)',
  ]);
  assert.deepEqual(readUsd(turned).findings, []);
});

test('a key is taken away, and with its last key a property says one value again', () => {
  const one = removeKey(LAYER, '/World/Drone', 'xformOp:translate', 48).text;
  assert.deepEqual(keyTimes(prim(readUsd(one), '/World/Drone'), 'xformOp:translate'), [0]);
  const none = removeKey(one, '/World/Drone', 'xformOp:translate', 0).text;
  assert.deepEqual(linesAdded(one, none), ['        double3 xformOp:translate = (0, 2, 0)']);
  assert.deepEqual(transformOf(prim(readUsd(none), '/World/Drone')).times, []);
  assert.throws(() => removeKey(LAYER, '/World/Drone', 'xformOp:translate', 7), /has no key at 7/);
  assert.throws(() => unkeyPlace(LAYER, '/World/Crate', 0), /"Crate" has no key at 0/);
  assert.deepEqual(
    keyTimes(prim(readUsd(unkeyPlace(LAYER, '/World/Drone', 48).text), '/World/Drone'), 'xformOp:translate'),
    [0],
  );
});

test('a prim that moves is made to stand still, as it is at a time', () => {
  const still = stillPlace(LAYER, '/World/Drone', 12).text;
  assert.deepEqual(linesAdded(LAYER, still), ['        double3 xformOp:translate = (1, 2, 0)']);
  assert.equal(still.split('\n').length, LAYER.split('\n').length - 3);
  assert.equal(holdStill(LAYER, '/World/Crate', 'xformOp:translate', 3).text, LAYER);
});

test('any property of numbers takes a key, and one that is no number is left to the text', () => {
  const grown = setKey(LAYER, '/World/Crate', { type: 'double', name: 'size' }, 0, 1).text;
  const more = setKey(grown, '/World/Crate', { type: 'double', name: 'size' }, 24, 3).text;
  assert.deepEqual(linesAdded(LAYER, more), [
    '        double size.timeSamples = {',
    '            0: 1,',
    '            24: 3,',
  ]);
  assert.deepEqual(readUsd(more).findings, []);
  const shown = LAYER.replace(
    '        double size = 1',
    '        token visibility.timeSamples = {\n            0: "inherited",\n        }',
  );
  assert.throws(
    () => setKey(shown, '/World/Crate', { type: 'token', name: 'visibility' }, 5, 1),
    /are no numbers: change them in the text/,
  );
  assert.throws(() => setKey(LAYER, '/World/Crate', { type: 'double', name: 'size' }, Number.NaN, 1), /a time/);
});

test('a layer that says no end of its time gets one with its first key, and one that says it keeps it', () => {
  const bare = '#usda 1.0\n\ndef Sphere "Ball"\n{\n}\n';
  assert.deepEqual(timingOf(readUsd(bare)), { start: 0, end: 0, perSecond: 24, moves: false });
  const keyed = keyPlace(bare, '/Ball', 0, { translate: [0, 1, 0] }).text;
  const layer = readUsd(keyed);
  assert.deepEqual(layer.findings, []);
  assert.deepEqual(timingOf(layer), { start: 0, end: 48, perSecond: 24, moves: true });
  assert.equal(codeAfter(timingOf(layer), 0.5), 12);
  assert.equal(metaOf(readUsd(keyPlace(LAYER, '/World/Crate', 96).text).metadata, 'endTimeCode')?.value, 48);
});

test('the agent sets a key of a prim, places a prim that moves at a time and takes a key away', () => {
  const fn = (name: string) =>
    present(
      usdAgent.functions.find(one => one.name === name),
      name,
    );
  const run = (text: string, name: string, args: Record<string, unknown>): string => {
    const done = fn(name).run(usdAgent.read(text), args, {}) as { document?: string };
    return done.document ?? text;
  };
  let text = run(LAYER, 'set_key', { prim: '/World/Crate', time: 0 });
  text = run(text, 'set_key', { prim: '/World/Crate', time: 48, position: [1, 3, 0], rotation: [0, 180, 0] });
  assert.deepEqual(readUsd(text).findings, []);
  assert.deepEqual(placedAt(text, '/World/Crate', 24), {
    translate: [1, 1.75, 0],
    rotate: [0, 90, 0],
    scale: [1, 1, 1],
  });
  text = run(text, 'place_prim', { prim: '/World/Crate', time: 24, position: [5, 5, 5] });
  assert.deepEqual(transformOf(prim(readUsd(text), '/World/Crate')).times, [0, 24, 48]);
  text = run(text, 'remove_key', { prim: '/World/Crate', time: 24 });
  assert.deepEqual(keyTimes(prim(readUsd(text), '/World/Crate'), 'xformOp:translate'), [0, 48]);
  text = run(text, 'remove_key', { prim: '/World/Crate' });
  assert.deepEqual(transformOf(prim(readUsd(text), '/World/Crate')).times, []);
  assert.deepEqual(placedAt(text, '/World/Crate')?.translate, [1, 0.5, 0]);
  assert.throws(() => run(LAYER, 'set_key', { prim: '/World/Crate' }), /time is a time code/);
  assert.throws(() => run(LAYER, 'place_prim', { prim: '/World/Drone', position: [0, 0, 0] }), /say the time/);
  assert.match(usdAgent.describe(usdAgent.read(LAYER)), /\/World\/Drone.*moves over time, with keys at 0, 48/);
});

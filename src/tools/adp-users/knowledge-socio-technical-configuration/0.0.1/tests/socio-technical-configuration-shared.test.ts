/* A socio-technical configuration as a collaboration shares it (service/collaborate/objects.ts): each part an object of
   its own, written as a line that reads back as itself. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  type ConfigObject,
  configDocOf,
  configNeedsIds,
  configOfLine,
  configSharedOf,
  lineOfConfig,
} from '../service/collaborate/objects';
import { newExampleFile } from '../disk/starter';
import { setElement, setText } from '../format/operations';
import { nth } from '../../../../../core/platform/present';

/* the order of a list, as collaborate numbers it: what kept its id keeps its number, and what is new goes after */
const ordersOf = (ids: readonly string[], was: ReadonlyMap<string, number>): number[] => {
  let next = Math.max(0, ...was.values());
  return ids.map(id => was.get(id) ?? ++next);
};

test('a configuration is shared as its objects, each a line that reads back as itself, and made again of them', () => {
  const doc = newExampleFile();
  setText(doc, 't.0', 'icon', 'flag');
  const shared = configSharedOf(ordersOf, doc);
  for (const object of shared.objects) {
    assert.deepEqual(configOfLine(lineOfConfig(object)), object);
  }
  assert.deepEqual(configDocOf(shared), doc);
  const before = new Set(shared.objects.map(lineOfConfig));
  setElement(doc, 0, { state: 'needed' });
  const after = configSharedOf(ordersOf, doc, shared).objects.map(lineOfConfig);
  assert.equal(after.filter(line => !before.has(line)).length, 1, 'an element that changes is one object that changes');
});

test('a line that is no object of the configuration is refused', () => {
  const { objects } = configSharedOf(ordersOf, newExampleFile());
  const line = (t: ConfigObject['t']): string => {
    const found = objects.find(object => object.t === t);
    assert.ok(found);
    return lineOfConfig(found);
  };
  for (const wrong of [
    line('t').replace('"name"', '"title"'),
    line('t').replace(/"color":"\w+"/, '"color":"mauve"'),
    line('e').replace(/"state":"\w+"/, '"state":"broken"'),
    line('e').replace(/"topics":\[[^\]]*\]/, '"topics":"all"'),
    line('s').replace('"t":"s"', '"t":"r"'),
    'not json',
  ]) {
    assert.equal(configOfLine(wrong), undefined, wrong);
  }
});

test('a configuration whose ids cannot be shared is given ids before, and what named a topic names it still', () => {
  const doc = newExampleFile();
  assert.ok(!configNeedsIds(doc));
  const old = nth(doc.topics, 0).id;
  nth(doc.topics, 0).id = 'no id';
  for (const element of doc.elements) {
    element.topics = element.topics.map(id => (id === old ? 'no id' : id));
  }
  assert.ok(configNeedsIds(doc));
  const again = configDocOf(configSharedOf(ordersOf, doc));
  assert.ok(nth(again.elements, 0).topics.includes(nth(again.topics, 0).id));
});

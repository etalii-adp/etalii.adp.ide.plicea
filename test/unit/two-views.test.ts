/* One tool in two views (etalii.adp spec 110, FR-032, T070): the page hands its host to a tool where it calls one,
   and what a tool keeps of a view it keeps per view, so one document shown in two places keeps a selection in each.
   The page shows one document area at a time, so this is held here rather than by two tabs side by side. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import './no-page';
import { perView, toolBy } from '../../src/core/client/common/tool/parts';
import type { Item, ToolHost } from '../../src/core/client/common/tool/kit';
import { standIn } from '../support/stand-in';

const area = (): HTMLElement => standIn<HTMLElement>();
const item = { id: 'flow', name: 'Flow', kind: 'flow' } as unknown as Item;

test('what a tool keeps of a view is kept for each view on its own', () => {
  const views = perView(() => ({ picked: '' }));
  const left = area();
  const right = area();
  views(left).picked = 'n.1';
  views(right).picked = 'n.2';
  assert.equal(views(left).picked, 'n.1');
  assert.equal(views(right).picked, 'n.2');
  assert.equal(views(area()).picked, '', 'a view that is new starts without one');
});

test('a tool is handed the host it is called with, and is made once for each host', () => {
  const made: ToolHost[] = [];
  const drawn: Array<[HTMLElement, ToolHost]> = [];
  const tool = toolBy(host => {
    made.push(host);
    return (where, _item, given) => drawn.push([where, given]);
  });
  const one = standIn<ToolHost>();
  const other = standIn<ToolHost>();
  const left = area();
  const right = area();
  tool(left, item, one);
  tool(right, item, one);
  tool(left, item, other);
  assert.deepEqual(made, [one, other]);
  assert.deepEqual(drawn, [
    [left, one],
    [right, one],
    [left, other],
  ]);
});

/* The controls of the Properties without a page: the parts of a long option's name, and where a searched list stands. */
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import '../../../../../../test/support/no-page';
import { standIn } from '../../../../../../test/support/stand-in';
import type { PropStepper } from '../../../../../core/client/portal/tool/kit';
import { leafOf, pathOf, popAt, useStepper } from '../client/window-shared';

const was = { innerWidth: globalThis.innerWidth, innerHeight: globalThis.innerHeight };
afterEach(() => {
  Object.assign(globalThis, was);
});
const button = (left: number, top: number, width: number): Element =>
  standIn<Element>({ getBoundingClientRect: () => ({ left, top, width, bottom: top + 20 }) });

test('an option of a long list is shown by its last part, with the parts before it under it', () => {
  const name = 'Military Combatant / Surface Combatant / Battleship (CLBB--)';
  assert.equal(leafOf(name), 'Battleship (CLBB--)');
  assert.equal(pathOf(name), 'Military Combatant / Surface Combatant');
  assert.equal(leafOf('Either/or'), 'Either/or');
  assert.equal(pathOf('Either/or'), '');
});

test('a searched list stands under its button, over it where there is no room, and never past the window', () => {
  Object.assign(globalThis, { innerWidth: 1000, innerHeight: 800 });
  assert.equal(popAt(null), '');
  assert.equal(popAt(button(100, 100, 300)), 'left:100px;width:300px;max-height:672px;top:122px');
  /* as wide as is needed to read it, and moved left where that leads past the window */
  assert.match(popAt(button(950, 100, 40)), /^left:776px;width:220px;/);
  assert.equal(popAt(button(100, 700, 300)), 'left:100px;width:300px;max-height:692px;bottom:102px');
});

test('a stepper goes through what it can be, stops at both ends, and begins at the near end from anything else', () => {
  const set: string[] = [];
  const stepper = (now: string): ReturnType<typeof useStepper> =>
    useStepper({
      control: standIn<PropStepper>({ stepper: now, among: ['S', 'M', 'L'], set: (to: string) => void set.push(to) }),
      label: 'Size',
    });
  stepper('M').go(1);
  stepper('M').go(-1);
  stepper('L').go(1);
  stepper('S').go(-1);
  assert.deepEqual(set, ['L', 'S']);
  set.length = 0;
  stepper('XL').go(1);
  stepper('XL').go(-1);
  assert.deepEqual(set, ['S', 'L']);
});

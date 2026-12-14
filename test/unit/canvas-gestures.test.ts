/* What the mouse does on every canvas is one map (src/core/client/common/tool/shared/gestures.ts), set on the Canvas page
   of the Settings dialog at any level (Peter, 2026-12-14): a left drag on the empty canvas frames by default, the right
   button moves the canvas and a right click that did not move opens the menu, Shift or Ctrl adds to the selection, and
   the wheel zooms. Every canvas reads it at the moment of a gesture; no canvas turns the wheel or tells the button that
   moves it by itself. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, test } from 'node:test';
import {
  addsToSelection,
  applyGestures,
  DEFAULT_GESTURES,
  framesOnEmpty,
  GESTURES,
  moveButton,
  movesFromAnywhere,
  wheelTurn,
} from '../../src/core/client/common/tool/shared/gestures';
import {
  CANVAS_ADDS,
  CANVAS_LEFT_DRAG,
  CANVAS_MOVE_BUTTON,
  CANVAS_WHEEL,
  levelledValueRefused,
} from '../../src/core/storage/rules';

const keys = { shiftKey: false, ctrlKey: false, metaKey: false, altKey: false };
const press = (button: number, held: Partial<typeof keys> = {}): PointerEvent =>
  ({ ...keys, ...held, button }) as unknown as PointerEvent;
const wheel = (deltaY: number, held: Partial<typeof keys> = {}, deltaX = 0): WheelEvent =>
  ({ ...keys, ...held, deltaY, deltaX, deltaMode: 0 }) as unknown as WheelEvent;

afterEach(() => applyGestures({}));

test('the defaults: a left drag frames, the right button moves, Shift or Ctrl adds, the wheel zooms', () => {
  applyGestures({});
  assert.deepEqual({ ...GESTURES }, { ...DEFAULT_GESTURES });
  assert.deepEqual(DEFAULT_GESTURES, {
    leftDrag: 'frame',
    moveButton: 'right',
    wheel: 'zoom',
    adds: 'shift-or-ctrl',
  });
  assert.equal(framesOnEmpty(press(0), false), true);
  assert.equal(framesOnEmpty(press(0), true), false, 'Space held moves');
  assert.equal(movesFromAnywhere(press(2), false), true);
  assert.equal(movesFromAnywhere(press(1), false), false, 'not the middle button (Peter, 2026-12-14)');
  assert.equal(movesFromAnywhere(press(0), true), true);
  assert.equal(addsToSelection(press(0, { shiftKey: true })), true);
  assert.equal(addsToSelection(press(0, { ctrlKey: true })), true);
  assert.equal(addsToSelection(press(0, { metaKey: true })), true);
  assert.equal(addsToSelection(press(0)), false);
  assert.equal(wheelTurn(wheel(-100)).does, 'zoom');
});

test('what a level sets takes the place of the default, and a value that is no choice is passed over', () => {
  applyGestures({ leftDrag: 'move', moveButton: 'middle', wheel: 'move', adds: 'ctrl' });
  assert.equal(framesOnEmpty(press(0), false), false);
  assert.equal(framesOnEmpty(press(0, { shiftKey: true }), false), true, 'Shift draws the frame then');
  assert.equal(moveButton(), 1);
  assert.equal(movesFromAnywhere(press(2), false), false);
  assert.equal(addsToSelection(press(0, { shiftKey: true })), false);
  assert.equal(addsToSelection(press(0, { ctrlKey: true })), true);
  applyGestures({ leftDrag: 'sideways', moveButton: 3, wheel: true });
  assert.deepEqual({ ...GESTURES }, { ...DEFAULT_GESTURES });
});

test('the wheel: the tool’s own gesture on Ctrl where it zooms, and on Alt where it moves the canvas', () => {
  assert.equal(wheelTurn(wheel(-100, { ctrlKey: true }), true).does, 'own');
  assert.equal(wheelTurn(wheel(-100, { ctrlKey: true }), false).does, 'zoom');
  const zoomedIn = wheelTurn(wheel(-100));
  assert.ok(zoomedIn.does === 'zoom' && zoomedIn.factor > 1);
  applyGestures({ wheel: 'move' });
  assert.deepEqual(wheelTurn(wheel(30)), { does: 'move', dx: 0, dy: -30 });
  assert.deepEqual(wheelTurn(wheel(30, { shiftKey: true })), { does: 'move', dx: -30, dy: 0 });
  assert.equal(wheelTurn(wheel(30, { ctrlKey: true }), true).does, 'zoom');
  assert.equal(wheelTurn(wheel(30, { altKey: true }), true).does, 'own');
  assert.equal(wheelTurn(wheel(30, { altKey: true }), false).does, 'move');
});

test('a value of a canvas setting is one of its choices, as the program checks it before a level keeps it', () => {
  assert.equal(levelledValueRefused(CANVAS_LEFT_DRAG, 'frame'), '');
  assert.equal(levelledValueRefused(CANVAS_LEFT_DRAG, 'move'), '');
  assert.equal(levelledValueRefused(CANVAS_MOVE_BUTTON, 'right'), '');
  assert.equal(levelledValueRefused(CANVAS_WHEEL, 'zoom'), '');
  assert.equal(levelledValueRefused(CANVAS_ADDS, 'shift'), '');
  assert.notEqual(levelledValueRefused(CANVAS_LEFT_DRAG, 'pan'), '');
  assert.notEqual(levelledValueRefused(CANVAS_MOVE_BUTTON, 2), '');
  assert.notEqual(levelledValueRefused(CANVAS_WHEEL, true), '');
  assert.notEqual(levelledValueRefused(CANVAS_ADDS, 'alt'), '');
});

const files = (folder: string): string[] =>
  readdirSync(folder).flatMap(name => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) return name === 'node_modules' ? [] : files(path);
    return /\.(ts|tsx)$/.test(name) && !/\.generated\./.test(name) ? [path] : [];
  });

test('no canvas turns the wheel or tells the button that moves it by itself', () => {
  const found: string[] = [];
  for (const file of files('src')) {
    if (/tool[\\/]shared[\\/](zoom|gestures)\.ts$/.test(file)) continue;
    const lines = readFileSync(file, 'utf8').split(/\r?\n/);
    lines.forEach((line, at) => {
      if (/\bwheelFactor\b/.test(line)) found.push(`${file}:${at + 1} reads the wheel itself: use wheelTurn`);
      if (/\.button\s*[!=]==?\s*[12]\b/.test(line))
        found.push(`${file}:${at + 1} names a button that moves the canvas: use movesFromAnywhere or moveButton`);
    });
  }
  assert.deepEqual(found, []);
});

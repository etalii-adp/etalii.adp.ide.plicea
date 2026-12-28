/* What the mouse does on every canvas is one map (src/core/client/portal/tool/kit/controls/gestures.ts), set on the Canvas page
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
} from '../../src/core/client/portal/tool/kit/controls/gestures';
import {
  CANVAS_ADDS,
  CANVAS_LEFT_DRAG,
  CANVAS_MOVE_BUTTON,
  CANVAS_WHEEL,
  levelledValueRefused,
} from '../../src/core/storage/rules';
import { standIn } from '../support/stand-in';

const keys = { shiftKey: false, ctrlKey: false, metaKey: false, altKey: false };
const press = (button: number, held: Partial<typeof keys> = {}): PointerEvent =>
  standIn<PointerEvent>({ ...keys, ...held, button });
const wheel = (deltaY: number, held: Partial<typeof keys> = {}, deltaX = 0): WheelEvent =>
  standIn<WheelEvent>({ ...keys, ...held, deltaY, deltaX, deltaMode: 0 });

afterEach(() => {
  applyGestures({});
});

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

const files = (folder: string, kind = /\.(ts|tsx)$/): string[] =>
  readdirSync(folder).flatMap(name => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) {
      return name === 'node_modules' ? [] : files(path, kind);
    }
    return kind.test(name) && !name.includes('.generated.') ? [path] : [];
  });

test('no canvas turns the wheel or tells the button that moves it by itself', () => {
  const found: string[] = [];
  for (const file of files('src')) {
    if (/tool[\\/]kit[\\/]controls[\\/](zoom|gestures)\.ts$/.test(file)) {
      continue;
    }
    const lines = readFileSync(file, 'utf8').split(/\r?\n/);
    lines.forEach((line, at) => {
      if (/\bwheelFactor\b/.test(line)) {
        found.push(`${file}:${at + 1} reads the wheel itself: use wheelTurn`);
      }
      if (/\.button\s*[!=]==?\s*[12]\b/.test(line)) {
        found.push(`${file}:${at + 1} names a button that moves the canvas: use movesFromAnywhere or moveButton`);
      }
    });
  }
  assert.deepEqual(found, []);
});

/* A click beside everything selects nothing, on every canvas (Peter, 2026-12-15): one piece, besideEverything
   (select.ts), that Surface, the canvas of a level and a map hand their presses on the ground to. */
test('a click on the ground of a canvas selects nothing; a press that moves, adds or is on an element does not', async () => {
  const { besideEverything } = await import('../../src/core/client/portal/tool/kit/controls/select');
  const heard = new Map<string, (event: unknown) => void>();
  const real = { add: globalThis.addEventListener, remove: globalThis.removeEventListener };
  Object.assign(globalThis, {
    addEventListener: (type: string, listener: (event: unknown) => void) => heard.set(type, listener),
    removeEventListener: (type: string) => heard.delete(type),
  });
  try {
    const ground = { closest: () => null };
    const element = { closest: () => ({}) };
    const Element = (globalThis as { Element?: unknown }).Element;
    (globalThis as { Element?: unknown }).Element ??= function Element() {
      /* only its prototype is asked for */
    };
    const ElementOf = (globalThis as { Element: { prototype: object } }).Element;
    const on = (target: object): object => Object.assign(Object.create(ElementOf.prototype) as object, target);
    const pressed = (target: object, held: Partial<typeof keys> = {}, button = 0): PointerEvent =>
      standIn<PointerEvent>({
        ...keys,
        ...held,
        button,
        pointerId: 1,
        clientX: 10,
        clientY: 10,
        target: on(target),
      });
    let unpicked = 0;
    const unpick = (): void => void unpicked++;
    besideEverything(pressed(ground), unpick);
    heard.get('pointerup')?.({ pointerId: 1, clientX: 11, clientY: 10 });
    assert.equal(unpicked, 1, 'a click on the ground');
    assert.equal(heard.size, 0, 'it stops listening once let go');
    besideEverything(pressed(ground), unpick);
    heard.get('pointerup')?.({ pointerId: 1, clientX: 60, clientY: 10 });
    assert.equal(unpicked, 1, 'a press that moved is no click');
    besideEverything(pressed(element), unpick);
    besideEverything(pressed(ground, { shiftKey: true }), unpick);
    besideEverything(pressed(ground, {}, 2), unpick);
    assert.equal(heard.size, 0, 'a press on an element, with Shift held or with the right button is no click beside');
    if (!Element) {
      delete (globalThis as { Element?: unknown }).Element;
    }
  } finally {
    Object.assign(globalThis, { addEventListener: real.add, removeEventListener: real.remove });
  }
});

test('every canvas hands its presses on the ground to besideEverything', () => {
  const found: string[] = [];
  for (const file of files('src')) {
    const text = readFileSync(file, 'utf8');
    /* a canvas: it frames or moves on its ground (gestures.ts), or is a map's ground */
    if (/[\\/]controls[\\/](gestures|select)\.tsx?$/.test(file)) {
      continue;
    }
    if (!/framesOnEmpty\(|class="gm-move"/.test(text)) {
      continue;
    }
    if (!text.includes('besideEverything(')) {
      found.push(`${file} has a canvas whose ground does not select nothing`);
    }
  }
  assert.deepEqual(found, []);
  /* every tool drawn on a Surface says what selects nothing there: unpick is no optional property */
  const surface = readFileSync('src/core/client/portal/tool/kit/surface.tsx', 'utf8');
  assert.match(surface, /\n  unpick: \(\) => void;/);
  /* Scribbles finds what is under the pointer itself, and a click where nothing is selects nothing */
  const scribbles = readFileSync(
    'src/tools/adp-users/knowledge-scribbles/0.0.1/client/opened/use-scribbles/scribbles-move.ts',
    'utf8',
  );
  assert.match(scribbles, /if \(on \|\| selected\.length\) \{\s*select\(on \? \[on\] : \[\]\);\s*\}/);
  assert.deepEqual(found, []);
});

/* A map is moved by itself, never scrolled (Peter, 2026-12-15): with overflow hidden, showing a symbol placed at the
   edge of the map scrolled the map's box by a few pixels, after which the map, its buttons and every symbol placed
   stood off from the pointer. Its box clips what goes past its edge, and a tool that scrolls to what it shows (reveal)
   scrolls nothing at or around a box that clips. */
test('a map clips what goes past its edge, and nothing is scrolled to what is on it', () => {
  const map = readFileSync('src/tools/adp-users/analysis-map/0.0.1/client/view.css', 'utf8');
  assert.match(map, /\.gm-map \{[^}]*overflow: clip;/);
  const parts = readFileSync('src/core/client/portal/tool/parts.ts', 'utf8');
  const reveal = parts.slice(
    parts.indexOf('export const reveal'),
    parts.indexOf('\n};\n', parts.indexOf('export const reveal')),
  );
  assert.match(reveal, /overflowX === 'clip' \|\| style\.overflowY === 'clip'\) \{\s*return;\s*\}/);
  assert.doesNotMatch(reveal, /scrollIntoView/);
  const found = files('src').filter(
    file => readFileSync(file, 'utf8').includes('.scrollIntoView(') && /library-geo|analysis-map|data-gis/.test(file),
  );
  assert.deepEqual(found, [], 'a map or what draws on it scrolls itself into view');
});

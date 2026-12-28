/* Every keyboard shortcut works where the focus is, the same way everywhere (Peter, 2026-12-19: "Standardize instead
   of patch"). The keys of a command are written once, in KEYS of src/core/client/portal/keys.ts, which the Keymap of
   the Settings dialog changes; a menu line carries them as its `shortcut`, and the one dispatcher of keys.ts
   (listenKeys) runs the line of the menu of what has the focus. A part of the page with keys of its own is a scope
   (`ref={keyScope(...)}`), never a keydown listener of the window of its own. These tests hold the sources to that, and
   the dispatcher's reading of a key press to what the Keymap writes. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { COMMAND_NAMES, DEFAULT_KEYS } from '../../src/core/client/portal/keys/default-keys';
import { pressed, pressesOf, runKeyed, shownKeys } from '../../src/core/client/portal/keys';
import { standIn } from '../support/stand-in';

const files = (folder: string): string[] =>
  readdirSync(folder).flatMap(name => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) {
      return name === 'node_modules' ? [] : files(path);
    }
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
const sources = files('src').map(file => ({ file: file.replaceAll('\\', '/'), text: readFileSync(file, 'utf8') }));

test('no menu line writes its keys itself: each one takes them from KEYS', () => {
  const found: string[] = [];
  for (const { file, text } of sources) {
    text.split(/\r?\n/).forEach((line, at) => {
      if (/\bshortcut:\s*['"`]/.test(line)) {
        found.push(`${file}:${at + 1} ${line.trim()}`);
      }
    });
  }
  assert.deepEqual(found, []);
});

/* The keydown listeners of the window or the document there may be, each for a reason that is no command: the
   dispatcher itself, a popup or a dialog that has the keys while it is open, a gesture that Escape gives up, a key
   held down, and the pages that are no IDE (the splash and the wizard). */
const LISTENERS: Record<string, string> = {
  'src/core/client/portal/keys.ts': 'the dispatcher',
  'src/core/client/portal/dialogs/popups.ts': 'a popup that is open',
  'src/core/client/portal/ide/app/browser.ts': "keeps the browser from its own use of the IDE's keys",
  'src/tools/adp-users/knowledge-causal-loop-visualization/0.0.1/format/flow-page/template.ts':
    'a page of its own, no IDE',
  'src/core/client/portal/tool/kit/controls/select/held-select.ts': 'Shift and Space held, Escape of a drag',
  'src/tools/adp-users/document-image/0.0.1/client/stage-class.ts': 'Space held, which moves the canvas',
  'src/core/client/splash/splash.ts': 'the splash, no IDE',
  'src/core/client/wizard/start/wizard-turns.ts': 'the wizard, no IDE',
  'src/tools/libraries/library-geo/0.0.1/client/use-map-plane/plane-features.ts': 'a shape being drawn',
  'src/tools/ide/ide-toolbox/0.0.1/client/window.ts': 'a drag from the toolbox',
  'src/tools/adp-users/data-gis-nvg/0.0.1/client/opened.ts': 'a symbol armed to be placed',
  'src/tools/adp-users/knowledge-designer/0.0.1/client/opened/use-editor-popup.ts': 'a popup of a cell',
  'src/tools/adp-users/requirements-hierarchical-designer/0.0.1/client/surface/surface/use-hierarchy-surface/hierarchy-state.ts':
    'a panel that is open',
  'src/tools/adp-users/requirements-hierarchical-designer/0.0.1/client/surface/fields/options-editor.ts': 'a popup',
  'src/tools/adp-users/requirements-hierarchical-designer/0.0.1/client/surface/lists/note-list.ts': 'a popup',
  'src/tools/adp-users/requirements-hierarchical-designer/0.0.1/client/surface/dialogs/confirm-dialog.ts': 'a dialog',
};
test('no part of the page listens to the keys of the window but the dispatcher and what has them for a while', () => {
  const found = sources
    .filter(({ text }) => /addEventListener\(\s*['"]keydown['"]/.test(text))
    .map(({ file }) => file)
    .filter(file => !(file in LISTENERS));
  assert.deepEqual(found, []);
});

test('no tool compares a key press with the keys of a command written by hand', () => {
  const found: string[] = [];
  for (const { file, text } of sources) {
    if (/\/keys(\.ts$|\/)/.test(file)) {
      continue;
    }
    text.split(/\r?\n/).forEach((line, at) => {
      if (/(event\.key\s*===\s*|case\s+)'(Delete|F2|F6|F11)'/.test(line)) {
        found.push(`${file}:${at + 1} ${line.trim()}`);
      }
      if (/pressed\([^,]+,\s*['"`]/.test(line)) {
        found.push(`${file}:${at + 1} ${line.trim()}`);
      }
    });
  }
  assert.deepEqual(found, []);
});

test('every command of the Keymap has a name and keys that read', () => {
  for (const [command, keys] of Object.entries(DEFAULT_KEYS)) {
    assert.ok(COMMAND_NAMES[command as keyof typeof DEFAULT_KEYS], command);
    assert.ok(pressesOf(keys).length > 0 && pressesOf(keys).every(press => press.length > 0), command);
  }
});

/* a key press as a browser gives it */
const press = (
  key: string,
  held: { ctrl?: boolean; shift?: boolean; alt?: boolean; meta?: boolean } = {},
  code = '',
): KeyboardEvent =>
  standIn<KeyboardEvent>({
    key,
    code,
    ctrlKey: !!held.ctrl,
    shiftKey: !!held.shift,
    altKey: !!held.alt,
    metaKey: !!held.meta,
  });

test("a press is a command's with exactly the keys it names held down", () => {
  assert.ok(pressed(press('ArrowUp', { alt: true, shift: true }), 'Alt+Shift+Up'));
  assert.ok(!pressed(press('ArrowUp', { alt: true }), 'Alt+Shift+Up'));
  assert.ok(!pressed(press('ArrowUp', { ctrl: true, shift: true }), 'Ctrl+Up'));
  assert.ok(pressed(press('z', { meta: true }), 'Ctrl+Z'), 'Command is Ctrl');
  assert.ok(pressed(press('Z', { ctrl: true, shift: true }), 'Ctrl+Y, Ctrl+Shift+Z'), 'one of several');
  assert.ok(pressed(press('Delete'), 'Del'));
  assert.ok(pressed(press('F2'), 'F2') && !pressed(press('F2', { shift: true }), 'F2'));
  assert.ok(pressed(press('ç', { alt: true }, 'KeyC'), 'Alt+C'), 'a letter is also the key at its place');
  assert.ok(pressed(press('+', { shift: true }), '+, ='), 'a sign is the same with Shift');
  assert.ok(pressed(press('+', { ctrl: true }), 'Ctrl++'));
  assert.ok(pressed(press(' '), 'Space') && pressed(press('Escape'), 'Esc'));
  assert.ok(pressed(press('F10', { shift: true }), 'Shift+F10, ContextMenu'));
});

test('a menu shows the first keys of a command', () => {
  assert.equal(shownKeys('Ctrl+Y, Ctrl+Shift+Z'), 'Ctrl+Y');
  assert.equal(shownKeys('Ctrl++'), 'Ctrl++');
  assert.equal(shownKeys(undefined), '');
});

test('the line of a menu whose keys were pressed runs, and one that is out of use leaves the key to others', () => {
  const ran: string[] = [];
  const lines = [
    { label: 'Commit', shortcut: 'Ctrl+K', disabled: 'No local changes', action: () => ran.push('commit') },
    '-' as const,
    { label: 'More', submenu: [{ label: 'Rename', shortcut: 'F2', action: () => ran.push('rename') }] },
    { label: 'Search', shortcut: 'Shift Shift', action: () => ran.push('search') },
  ];
  assert.equal(runKeyed(lines, press('k', { ctrl: true })), false);
  assert.equal(runKeyed(lines, press('F2')), true);
  assert.equal(runKeyed(lines, 'Shift Shift'), true);
  assert.deepEqual(ran, ['rename', 'search']);
});

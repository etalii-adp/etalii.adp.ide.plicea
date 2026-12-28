/* The desktop app's commands are in the menus of the IDE and the administration portal where the page runs in the app,
   and nowhere in a browser (src/core/client/portal/ide/app/app.ts, Peter 2026-12-07: the app's own ⋮ menu is gone). */
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import type { MenuEntry, MenuItem } from '../../src/core/client/portal/dialogs/popups';
import { inApp, withApp } from '../../src/core/client/portal/ide/app/app';
import { says, type Portal } from '../../src/core/client/portal/ide/window/portal';
import { standIn } from '../support/stand-in';
import { present } from '../../src/core/platform/present';

const shell = (): Record<string, MenuEntry[]> => ({
  File: [{ label: 'New Item' }, { label: 'Open Project' }, '-', { label: 'Close Project' }],
  View: [{ label: 'Full Screen' }],
  Help: [{ label: 'Getting Started' }, { label: 'About Plicea' }],
});
const labels = (entries: MenuEntry[]): string[] =>
  entries.map(entry => (entry === '-' ? '-' : entry && 'label' in entry ? entry.label : '?'));
const holder = globalThis as { window?: { pliceaApp?: unknown } };
const ran: string[] = [];
const inTheApp = (): void => {
  holder.window = { pliceaApp: { platform: 'win32', run: (command: string) => ran.push(command) } };
};

afterEach(() => {
  delete holder.window;
  ran.length = 0;
});

test('in a browser the menus are the shell’s alone', () => {
  holder.window = {};
  says(standIn<Portal>());
  assert.equal(inApp(), false);
  assert.deepEqual(withApp(shell()), shell());
});

test('in the app the IDE’s menus have the app’s commands, each where the shell has its like', () => {
  inTheApp();
  says(standIn<Portal>());
  const menus = withApp(shell());
  assert.deepEqual(labels(present(menus.File, 'menus.File')), [
    'New Item',
    'Open Project',
    'Open Folder',
    'Restart Program',
    '-',
    'Close Project',
    '-',
    'Open Administration Portal',
    'Open in Browser',
    '-',
    'Exit',
  ]);
  assert.deepEqual(labels(present(menus.View, 'menus.View')), ['Full Screen', '-', 'Reload Page', 'Developer Tools']);
  assert.deepEqual(labels(present(menus.Help, 'menus.Help')), [
    'Start Code and Addresses',
    'Program Output',
    '-',
    'Getting Started',
    'Check for Updates',
    'About Plicea',
    '-',
    'Source and Issues',
  ]);
  (present(menus.File, 'menus.File')[2] as MenuItem).action?.();
  assert.deepEqual(ran, ['openFolder']);
});

test('the administration portal has its own Open User Portal, and no entry that opens itself', () => {
  inTheApp();
  says(standIn<Portal>({ administration: {} }));
  const file = labels(present(withApp(shell()).File, 'withApp(shell()).File'));
  assert.ok(!file.includes('Open Administration Portal'));
  assert.ok(file.includes('Open Folder') && file.includes('Exit'));
});

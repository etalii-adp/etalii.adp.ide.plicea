/* A newer version of the desktop app shows as a solid green button (Peter, 2026-12-14) beside the settings button, as a
   JetBrains IDE shows its own (Peter, 2026-12-08), whose menu fetches the new version, opens what is new in it, holds
   the options and puts it off (src/core/client/portal/ide/app/app-updates.ts). */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, test } from 'node:test';
import type { MenuEntry, MenuItem } from '../../src/core/client/portal/dialogs/popups';
import type { UpdateState } from '../../src/core/client/portal/ide/app/app';
import { updateLabel, updateMenu } from '../../src/core/client/portal/ide/app/app-update-menu';
import { nth } from '../../src/core/platform/present';

const holder = globalThis as { window?: { pliceaApp?: unknown } };
const ran: string[] = [];
const state = (more: Partial<UpdateState>): UpdateState => ({
  state: 'available',
  current: '0.1.3-preview.5',
  version: '0.1.3-preview.6',
  url: 'https://github.com/etalii-adp/etalii.adp.ide.plicea/releases/tag/v0.1.3-preview.6',
  preview: true,
  installs: true,
  ...more,
});
const lines = (entries: MenuEntry[]): MenuItem[] =>
  entries.filter((entry): entry is MenuItem => !!entry && entry !== '-' && 'label' in entry);

afterEach(() => {
  delete holder.window;
  ran.length = 0;
});

test('the button says what can be done with the new version, and is not there without one', () => {
  assert.equal(updateLabel(state({})), 'Update Plicea');
  assert.equal(updateLabel(state({ state: 'downloading', percent: 42 })), 'Downloading 42%');
  assert.equal(updateLabel(state({ state: 'ready' })), 'Restart to Update');
  assert.equal(updateLabel(state({ state: 'none', version: undefined })), '');
  assert.equal(updateLabel(state({ state: 'checking', version: undefined })), '');
  assert.equal(updateLabel(undefined), '');
});

test('its menu starts with what is done with the new version, from the version one has to the new one', () => {
  holder.window = { pliceaApp: { platform: 'win32', run: (command: string) => ran.push(command) } };
  const settings: string[] = [];
  const menu = lines(
    updateMenu(state({}), { settings: () => settings.push('updates'), later: () => undefined, skip: () => undefined }),
  );
  assert.deepEqual(
    menu.map(line => line.label),
    ['Download Update', "What's New", 'Options', 'Remind Me Later'],
  );
  assert.equal(nth(menu, 0).sub, '0.1.3-preview.5 → 0.1.3-preview.6');
  assert.equal(nth(menu, 0).primary, true);
  assert.ok(
    menu.every(line => !line.label.endsWith('…')),
    'a line of the menu ends in an ellipsis',
  );
  nth(menu, 0).action?.();
  nth(menu, 1).action?.();
  assert.deepEqual(ran, ['installUpdate', 'whatsNew']);
  const options = lines(nth(menu, 2).submenu ?? []);
  assert.deepEqual(
    options.map(line => line.label),
    ['Skip This Update', 'Configure Updates'],
  );
  nth(options, 1).action?.();
  assert.deepEqual(settings, ['updates']);
  const skipped: string[] = [];
  nth(
    lines(
      nth(
        lines(
          updateMenu(state({}), {
            settings: () => undefined,
            later: () => undefined,
            skip: () => skipped.push('skip'),
          }),
        ),
        2,
      ).submenu ?? [],
    ),
    0,
  ).action?.();
  assert.deepEqual(skipped, ['skip']);
});

test('while it is downloaded the first line says how far, and once it is in it restarts to put it in place', () => {
  const downloading = nth(
    lines(
      updateMenu(state({ state: 'downloading', percent: 30 }), {
        settings: () => undefined,
        later: () => undefined,
        skip: () => undefined,
      }),
    ),
    0,
  );
  assert.equal(downloading.label, 'Downloading Update');
  assert.ok(downloading.disabled);
  const ready = nth(
    lines(
      updateMenu(state({ state: 'ready' }), {
        settings: () => undefined,
        later: () => undefined,
        skip: () => undefined,
      }),
    ),
    0,
  );
  assert.equal(ready.label, 'Restart to Update');
  assert.equal(ready.primary, true);
});

/* every state of the button is filled with the success green of both themes, never the accent's blue (Peter, 2026-12-14) */
test('the update button is solid green in both themes', () => {
  const css = readFileSync('src/core/client/portal/ide/css/shell.css', 'utf8');
  const tokens = readFileSync('src/core/client/portal/css/tokens.css', 'utf8');
  const rule = /#w-update \{([^}]*)\}/.exec(css)?.[1] ?? '';
  assert.match(rule, /background: var\(--success\)/);
  assert.match(rule, /color: var\(--on-success\)/);
  assert.doesNotMatch(css.slice(css.indexOf('#w-update {')), /#w-update[^{]*\{[^}]*--accent/);
  const dark = tokens.slice(0, tokens.indexOf("[data-theme='light']"));
  const light = tokens.slice(tokens.indexOf("[data-theme='light']"));
  assert.match(dark, /--success: #/);
  assert.match(dark, /--on-success: #/);
  assert.match(light, /--success: #/);
});

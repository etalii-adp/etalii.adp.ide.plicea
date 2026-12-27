/* What a browser kept under the names the pages had before Plicea was named (src/core/storage/local.ts): moved under
   Plicea's by the first page that loads, where a name of Plicea's that is kept already wins, and the former names
   removed either way. */
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { FORMERLY_UNDER, moveFormerNames } from '../../src/core/storage/local';
import { standIn } from '../support/stand-in';

/* a storage as a browser has one */
const store = (entries: Record<string, string>): Storage & { kept: Map<string, string> } => {
  const kept = new Map(Object.entries(entries));
  return standIn<Storage & { kept: Map<string, string> }>({
    kept,
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
    clear: () => {
      kept.clear();
    },
    key: (at: number) => [...kept.keys()][at] ?? null,
    get length() {
      return kept.size;
    },
  });
};
const browser = globalThis as { localStorage?: Storage; sessionStorage?: Storage };
afterEach(() => {
  delete browser.localStorage;
  delete browser.sessionStorage;
});

test("what was kept under the former names is kept under Plicea's, and nothing under the former ones", () => {
  assert.equal(FORMERLY_UNDER, 'adp-hosted-');
  const local = store({
    'adp-hosted-prefs': '{"theme":"light"}',
    'adp-hosted-layout-ide': '{"docks":{},"active":{}}',
    'adp-hosted-admin-session': 'token-a',
    'adp-hosted-copied': '{"of":"scribbles"}',
    'adp-ide-anim': '1',
  });
  const tab = store({ 'adp-hosted-project': 'p1', 'adp-hosted-session': 'token-t' });
  browser.localStorage = local;
  browser.sessionStorage = tab;
  moveFormerNames();
  assert.deepEqual(Object.fromEntries(local.kept), {
    'plicea-prefs': '{"theme":"light"}',
    'plicea-layout-ide': '{"docks":{},"active":{}}',
    'plicea-admin-session': 'token-a',
    'plicea-copied': '{"of":"scribbles"}',
    'adp-ide-anim': '1',
  });
  assert.deepEqual(Object.fromEntries(tab.kept), { 'plicea-project': 'p1', 'plicea-session': 'token-t' });
});

test("a name of Plicea's that is kept already wins, and a browser that keeps nothing changes nothing", () => {
  const local = store({ 'adp-hosted-prefs': '{"theme":"light"}', 'plicea-prefs': '{"theme":"dark"}' });
  browser.localStorage = local;
  moveFormerNames();
  assert.deepEqual(Object.fromEntries(local.kept), { 'plicea-prefs': '{"theme":"dark"}' });
  delete browser.localStorage;
  assert.doesNotThrow(() => {
    moveFormerNames();
  });
});

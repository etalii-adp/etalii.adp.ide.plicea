/* What was copied (src/core/storage/local.ts, spec 100, research R15): kept in the memory of the window and in the local
   storage of the browser, so that another tab of the browser pastes it; a browser that keeps nothing, or keeps what
   is no such thing, changes nothing: the window remembers what it copied itself. */
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { copied } from '../../src/core/storage/local/session-kept';
import { standIn } from '../support/stand-in';
import { leading } from '../../src/core/platform/present';

/* a local storage as a browser has one, and one that refuses */
const store = (): Storage & { kept: Map<string, string> } => {
  const kept = new Map<string, string>();
  return standIn<Storage & { kept: Map<string, string> }>({
    kept,
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
    clear: () => {
      kept.clear();
    },
    key: () => null,
    length: 0,
  });
};
const refuses = (): Storage =>
  new Proxy(standIn<Storage>(), {
    get: () => () => {
      throw new Error('the browser keeps nothing');
    },
  });
const browser = globalThis as { localStorage?: Storage };
afterEach(() => {
  delete browser.localStorage;
  copied.set({ of: 'none', from: '', lines: [] });
});

test('what was copied is read back as it was kept, by what it is of, and what is of something else is nothing', () => {
  browser.localStorage = store();
  assert.equal(copied.get('scribbles'), null);
  copied.set({ of: 'scribbles', from: 'doc1', lines: ['  - { id: a }', '  - { id: b }'] });
  assert.deepEqual(copied.get('scribbles'), {
    of: 'scribbles',
    from: 'doc1',
    lines: ['  - { id: a }', '  - { id: b }'],
  });
  assert.equal(copied.get('tables'), null);
  /* how often it was pasted, and into what, is kept with it */
  copied.set({ of: 'scribbles', from: 'doc1', lines: ['  - { id: a }'], into: 'doc2', times: 2 });
  assert.deepEqual(copied.get('scribbles'), {
    of: 'scribbles',
    from: 'doc1',
    lines: ['  - { id: a }'],
    into: 'doc2',
    times: 2,
  });
});

test('another tab of the browser reads what this one copied: it is in the local storage, and what is there wins', () => {
  const kept = store();
  browser.localStorage = kept;
  copied.set({ of: 'scribbles', from: 'doc1', lines: ['one'] });
  assert.equal(kept.kept.size, 1);
  /* another tab copied since */
  const [key] = leading([...kept.kept.keys()], 1);
  kept.kept.set(key, JSON.stringify({ of: 'scribbles', from: 'doc9', lines: ['other'] }));
  assert.deepEqual(copied.get('scribbles'), { of: 'scribbles', from: 'doc9', lines: ['other'] });
});

test('a browser that keeps nothing, or keeps what is no such thing, changes nothing: the window remembers what it copied', () => {
  /* no local storage at all */
  copied.set({ of: 'scribbles', from: 'doc1', lines: ['one'] });
  assert.deepEqual(copied.get('scribbles'), { of: 'scribbles', from: 'doc1', lines: ['one'] });
  /* one that refuses to be read and written */
  browser.localStorage = refuses();
  copied.set({ of: 'scribbles', from: 'doc1', lines: ['two'] });
  assert.deepEqual(copied.get('scribbles'), { of: 'scribbles', from: 'doc1', lines: ['two'] });
  /* one that holds what is no such thing: no JSON, another shape, lines that are no texts */
  const kept = store();
  browser.localStorage = kept;
  copied.set({ of: 'scribbles', from: 'doc1', lines: ['three'] });
  const [key] = leading([...kept.kept.keys()], 1);
  for (const other of ['{', 'null', '7', '{"of":"scribbles"}', '{"of":"scribbles","from":"a","lines":[1]}', '[]']) {
    kept.kept.set(key, other);
    assert.deepEqual(copied.get('scribbles'), { of: 'scribbles', from: 'doc1', lines: ['three'] }, other);
  }
});

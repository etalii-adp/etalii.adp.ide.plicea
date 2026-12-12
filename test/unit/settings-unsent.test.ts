/* A change of the settings that the storage was asked to keep, on a page that went away before it answered, as one
   that is reloaded right after its Settings dialog closed (src/core/storage/stores/identity.ts): the next page sends
   the browser's copy again rather than take the storage's older one in its place, and takes the storage's copy once
   nothing is left unsent. */
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { personal } from '../../src/core/storage/local';
import { IdentityStore } from '../../src/core/storage/stores/identity';
import type { Link } from '../../src/core/storage/link';

const store = (): Storage => {
  const kept = new Map<string, string>();
  return {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
    clear: () => kept.clear(),
    key: (at: number) => [...kept.keys()][at] ?? null,
    get length() {
      return kept.size;
    },
  };
};
const browser = globalThis as { localStorage?: Storage };
afterEach(() => delete browser.localStorage);

const OLD = { theme: '', fontSize: '', density: '', update: '', pushRejected: '', values: {} };
const SET = ['wss://relay.example.org'];

/* a storage that keeps the settings it is sent once `answers` says so, and has the old ones until then */
function storage(answers: boolean) {
  const sent: unknown[] = [];
  let kept: unknown = OLD;
  const link = {
    listen: () => {},
    call: (method: { name: string }, request: { settings?: unknown }) => {
      if (method.name === 'Read')
        return Promise.resolve({ signedIn: true, providers: [], ways: [], accounts: [], settings: kept });
      sent.push(request.settings);
      if (!answers) return new Promise(() => {});
      kept = request.settings;
      return Promise.resolve({});
    },
  } as unknown as Link;
  return { link, sent };
}

test('a change the storage never answered is sent again by the next page, not taken back', async () => {
  browser.localStorage = store();
  const first = storage(false);
  const before = new IdentityStore(first.link);
  await before.load();
  personal.set({ collaborate: { relays: SET, stun: [] } });
  assert.equal(first.sent.length, 1, 'the change is sent to the storage');

  /* the page is reloaded before the storage answered: the next one reads the storage's older settings */
  const next = storage(true);
  await new IdentityStore(next.link).load();
  assert.deepEqual(personal.get().collaborate?.relays, SET, 'the relays are not kept as set');
  assert.equal(next.sent.length, 1, 'the next page sends the change again');
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(personal.unsent(), false, 'once the storage answered, nothing is left unsent');
});

test("with nothing left unsent, the storage's copy wins", async () => {
  browser.localStorage = store();
  personal.set({ collaborate: { relays: SET, stun: [] } });
  const next = storage(true);
  await new IdentityStore(next.link).load();
  assert.equal(personal.get().collaborate, undefined, "the browser's copy stays over the storage's");
  assert.equal(next.sent.length, 0);
});

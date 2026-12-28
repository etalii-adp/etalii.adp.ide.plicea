/* A change of the settings that the storage was asked to keep, on a page that went away before it answered, as one
   that is reloaded right after its Settings dialog closed (src/core/storage/stores/identity.ts): the next page sends
   the browser's copy again rather than take the storage's older one in its place, and takes the storage's copy once
   nothing is left unsent. */
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { create, toBinary } from '@bufbuild/protobuf';
import { IdentityChangesSchema, SettingsSchema } from '../../src/core/storage/gen/adp/storage/v1/identity_pb';
import { personal } from '../../src/core/storage/local';
import { IdentityStore } from '../../src/core/storage/stores/identity';
import type { Link } from '../../src/core/storage/link';
import { standIn } from '../support/stand-in';
import { nth } from '../../src/core/platform/present';

const store = (): Storage => {
  const kept = new Map<string, string>();
  return {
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
  };
};
const browser = globalThis as { localStorage?: Storage };
afterEach(() => delete browser.localStorage);

const OLD = { theme: '', fontSize: '', density: '', update: '', pushRejected: '', values: {} };
const SET = ['wss://relay.example.org'];

/* a storage that keeps the settings it is sent once `answers` says so, and has the old ones until then; as the service
   does, it tells the pages of the account of the settings it kept before it answers the one that sent them */
function storage(answers: boolean) {
  const sent: unknown[] = [];
  let kept: unknown = OLD;
  let told: ((event: { changes: Uint8Array }) => void) | undefined;
  const link = standIn<Link>({
    listen: (_store: string, _project: string, apply: typeof told) => (told = apply),
    call: (method: { name: string }, request: { settings?: Record<string, unknown> }) => {
      if (method.name === 'Read') {
        return Promise.resolve({ signedIn: true, providers: [], ways: [], accounts: [], settings: kept });
      }
      sent.push(request.settings);
      if (!answers) {
        return new Promise(() => undefined);
      }
      kept = request.settings;
      const settings = create(SettingsSchema, request.settings);
      told?.({ changes: toBinary(IdentityChangesSchema, create(IdentityChangesSchema, { settings })) });
      return Promise.resolve({});
    },
  });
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

test('a change the storage tells of while the page waits for its answer is not sent again', async () => {
  browser.localStorage = store();
  const one = storage(true);
  await new IdentityStore(one.link).load();
  personal.set({ collaborate: { relays: SET, stun: [] } });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(one.sent.length, 1, 'the page sent its settings more than once');
  assert.deepEqual(personal.get().collaborate?.relays, SET);
  assert.equal(personal.unsent(), false);
});

test('two changes right after each other: what the storage tells of the first does not undo the second', async () => {
  browser.localStorage = store();
  let told: ((event: { changes: Uint8Array }) => void) | undefined;
  const answers: Array<() => void> = [];
  const link = standIn<Link>({
    listen: (_store: string, _project: string, apply: typeof told) => (told = apply),
    call: (method: { name: string }) =>
      method.name === 'Read'
        ? Promise.resolve({ signedIn: true, providers: [], ways: [], accounts: [], settings: OLD })
        : new Promise<object>(done =>
            answers.push(() => {
              done({});
            }),
          ),
  });
  const tells = (theme: string): void => {
    const settings = create(SettingsSchema, { ...OLD, theme });
    told?.({ changes: toBinary(IdentityChangesSchema, create(IdentityChangesSchema, { settings })) });
  };
  const turn = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 0));
  await new IdentityStore(link).load();
  personal.set({ theme: 'light' });
  personal.set({ theme: 'dark' });
  tells('light');
  assert.equal(personal.get().theme, 'dark', 'the first theme came back');
  nth(answers, 0)();
  await turn();
  assert.equal(personal.get().theme, 'dark');
  tells('dark');
  /* a change made in another window after it, told before this page has its answer, is the one that holds */
  tells('light');
  assert.equal(personal.get().theme, 'dark');
  nth(answers, 1)();
  await turn();
  assert.equal(personal.get().theme, 'light', 'the change of the other window was lost');
  assert.equal(personal.unsent(), false);
  /* with nothing on its way, what is told is taken at once */
  tells('dark');
  assert.equal(personal.get().theme, 'dark');
});

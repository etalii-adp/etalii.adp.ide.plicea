/* The messages of a collaboration (spec 102, contracts/protocol.md): the checks refuse what is not a message of the
   protocol, and their fields are the contract's tables, field for field (FR-036, FR-047). */
import { leading, nth, present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { fromEtaliiAdp } from './etalii-adp';
import { test } from 'node:test';
import {
  GUEST_MESSAGES,
  HOST_MESSAGES,
  MAX_MESSAGE_BYTES,
  fieldsOf,
  guestMessage,
  hostMessage,
  otherVersion,
} from '../../src/core/storage/collaborate/protocol';

const CONTRACT = fromEtaliiAdp('specs/102-hosted-scribbles-collaborate/contracts/protocol.md');

/* the rows of a table of the contract under a heading: each type with the fields its row names, leaving aside what is
   between brackets, which says more of a field */
function table(heading: string): Map<string, string[]> {
  const part = nth(nth(CONTRACT.split(`## ${heading}`), 1).split('\n## '), 0);
  const rows = new Map<string, string[]>();
  for (const line of part.split('\n').filter(l => l.startsWith('| `') && !l.startsWith('| `t` |'))) {
    const [, types, fields] = leading(
      line.split('|').map(cell => cell.trim()),
      3,
    );
    const names = (text: string): string[] =>
      [...text.replace(/\([^)]*\)/g, '').matchAll(/`([a-z]+)`/g)].map(m => nth(m, 1));
    for (const type of names(types)) {
      rows.set(type, names(fields));
    }
  }
  return rows;
}

/* the messages a guest looks at more with, which the contract names in a section of their own */
const LOOKS = 'What a guest looks at';

test('every message of the contract is checked, with the fields its row names and no other', () => {
  const looks = table(LOOKS);
  assert.deepEqual([...looks.keys()], ['ask', 'answer']);
  for (const [heading, checks] of [
    ['Guest → host', GUEST_MESSAGES],
    ['Host → guest', HOST_MESSAGES],
  ] as const) {
    /* the findings of the checks came later, in a section of their own (etalii.adp spec 124) */
    const rows = new Map([...table(heading), ...(checks === HOST_MESSAGES ? table('The findings of the checks') : [])]);
    for (const [type, fields] of looks) {
      if (type in checks) {
        rows.set(type, fields);
      }
    }
    assert.deepEqual([...rows.keys()].sort(), Object.keys(checks).sort(), heading);
    for (const [type, fields] of rows) {
      const own = present(fieldsOf(checks[type as keyof typeof checks]), 'the one asked of FIELDS').filter(
        f => f !== 'v' && f !== 't',
      );
      assert.deepEqual(own.sort(), fields.sort(), `${heading}: ${type}`);
    }
  }
});

test('a guest message is taken where it is one, and dropped otherwise', () => {
  assert.ok(guestMessage({ v: 1, t: 'join', link: 'abc', name: 'Ana' }));
  assert.ok(guestMessage({ v: 1, t: 'presence', pointer: { x: 1, y: 2 } }));
  assert.ok(guestMessage({ v: 1, t: 'presence', pointer: null, selection: ['a', 'b'] }));
  assert.ok(guestMessage({ v: 1, t: 'patch', id: 3, patch: { set: ['  - { }'], remove: [], label: 'Stroke' } }));
  /* not the protocol's */
  assert.equal(guestMessage({ v: 1, t: 'read', item: 'x' }), undefined);
  assert.equal(guestMessage({ v: 1, t: 'welcome' }), undefined);
  assert.equal(guestMessage('join'), undefined);
  assert.equal(guestMessage(null), undefined);
  /* a field too many, too few, of a wrong type, another version */
  assert.equal(guestMessage({ v: 1, t: 'undo', document: 'x' }), undefined);
  assert.equal(guestMessage({ v: 1, t: 'join', link: 'abc' }), undefined);
  assert.equal(guestMessage({ v: 1, t: 'patch', id: -1, patch: { set: [], remove: [], label: '' } }), undefined);
  assert.equal(guestMessage({ v: 1, t: 'presence', pointer: { x: 'a', y: 2 } }), undefined);
  assert.equal(guestMessage({ v: 1, t: 'presence', view: { x: 0, y: 0, zoom: 0 } }), undefined);
  assert.equal(guestMessage({ v: 2, t: 'undo' }), undefined);
  assert.ok(otherVersion({ v: 2, t: 'undo' }));
  assert.ok(!otherVersion({ v: 1, t: 'undo' }));
});

test('a short name is one to twenty characters, not only spaces', () => {
  const join = (name: unknown) => guestMessage({ v: 1, t: 'join', link: 'abc', name });
  assert.ok(join('A'));
  assert.ok(join('Twenty characters ok'));
  assert.ok(join('Zoë 🦊'));
  assert.equal(join(''), undefined);
  assert.equal(join('   '), undefined);
  assert.equal(join('Twenty-one characters'), undefined);
  assert.equal(join(7), undefined);
});

test('a message over 2 MB is dropped', () => {
  const big = 'x'.repeat(MAX_MESSAGE_BYTES);
  assert.equal(
    guestMessage({ v: 1, t: 'patch', id: 1, patch: { set: [big], remove: [], label: 'Stroke' } }),
    undefined,
  );
  assert.equal(hostMessage({ v: 1, t: 'trail', trail: [{ name: big, kind: 'k' }] }), undefined);
});

test('a host message is taken where it is one', () => {
  assert.ok(hostMessage({ v: 1, t: 'ended', why: 'stopped' }));
  assert.ok(hostMessage({ v: 1, t: 'refused', code: 'link', message: 'This link is not valid.' }));
  assert.equal(hostMessage({ v: 1, t: 'ended', why: 'bored' }), undefined);
  assert.equal(hostMessage({ v: 1, t: 'join', link: 'x', name: 'y' }), undefined);
});

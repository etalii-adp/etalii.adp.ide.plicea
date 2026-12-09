/* How a collaboration connects (spec 102, T025, FR-044, research R11): a relay of one's own that the page's address
   names first, then what the person set, then what the deployment set, then the defaults; the signalling relays go
   into the links, so that the guests meet the host there, and the STUN and TURN servers do not. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { connectingFor, connectingOf, sharedViewFor } from '../../src/core/client/common/collaborate/session';
import { DEFAULT_STUN } from '../../src/core/storage/collaborate/channel';

const VIEW = 'https://etalii.net/adp/experiment/hosting/collaborate/';

test('with nothing set, the public relays and the default STUN servers, and no TURN server', () => {
  assert.deepEqual(connectingFor(''), { stun: [...DEFAULT_STUN] });
});

test("the person's settings win over the deployment's, and each empty one leaves the next in place", () => {
  const deployed = {
    relays: ['wss://relay.company.example'],
    stun: ['stun:stun.company.example:3478'],
    turn: { url: 'turn:turn.company.example:3478', username: 'company', credential: 'c' },
  };
  assert.deepEqual(connectingFor('', undefined, deployed), {
    relays: ['wss://relay.company.example'],
    stun: ['stun:stun.company.example:3478'],
    turn: { urls: 'turn:turn.company.example:3478', username: 'company', credential: 'c' },
  });
  const person = { relays: [], stun: ['stun:mine.example:3478'], turn: { url: 'turns:mine.example:5349' } };
  assert.deepEqual(connectingFor('', person, deployed), {
    relays: ['wss://relay.company.example'],
    stun: ['stun:mine.example:3478'],
    turn: { urls: 'turns:mine.example:5349' },
  });
});

test("a relay of one's own that the address names takes the place of everything", () => {
  const own = connectingFor('?collaborate-relay=ws%3A%2F%2F127.0.0.1%3A4000', { relays: ['wss://other.example'] });
  assert.deepEqual(own, { ownRelays: ['ws://127.0.0.1:4000'], stun: [] });
});

test('a link carries the signalling relays of its host, and its guest connects through them', () => {
  const view = sharedViewFor(VIEW, connectingFor('', { relays: ['wss://a.example', 'wss://b.example'] }));
  assert.equal(new URL(view).searchParams.get('collaborate-relays'), 'wss://a.example,wss://b.example');
  assert.deepEqual(connectingOf(new URL(view).search), {
    relays: ['wss://a.example', 'wss://b.example'],
    stun: [...DEFAULT_STUN],
  });
  /* the TURN server and its credential stay the host's */
  const withTurn = sharedViewFor(VIEW, connectingFor('', { turn: { url: 'turn:t.example', credential: 'secret' } }));
  assert.equal(withTurn, VIEW);
  /* what is no relay is not taken from an address */
  assert.equal(connectingOf('?collaborate-relays=javascript:alert(1),https://x.example'), undefined);
});

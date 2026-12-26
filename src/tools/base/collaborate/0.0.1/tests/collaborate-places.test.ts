/* Where several documents are shared together, as an area with what is under it: the shared view of a guest says who
   looks at which document, which the Explorer shows beside its item, and the document a page that follows another is
   to open when that one moves to another (Peter, 2026-12-09). */
import '../../../../../../test/support/with-test-tools';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GuestPresence } from '../client/guest';
import type { Item } from '../../../../../core/client/common/ide/types';
import type { Participant } from '../../../../ide/ide-collaboration/0.0.1/client/public';
import { standIn } from '../../../../../../test/support/stand-in';

const person = (id: string, name: string): Participant => ({
  id,
  name,
  avatar: { figure: 'fox', colour: 'blue' },
  access: 'edit',
  state: 'here',
});
const item = (id: string) => ({ id, name: id, kind: 'note', parent: null }) as unknown as Item;

function guest(scoped: boolean) {
  const sent: unknown[] = [];
  const presence = new GuestPresence(
    standIn<ConstructorParameters<typeof GuestPresence>[0]>({
      you: 'anaaaaaaaa',
      access: 'edit',
      scoped,
      doing: (doing: unknown) => void sent.push(doing),
    }),
  );
  presence.roster([person('hostaaaaaa', 'Host'), person('anaaaaaaaa', 'Ana'), person('boaaaaaaaa', 'Bo')]);
  return { presence, sent, collaborate: presence.collaborate, following: presence.whereabouts };
}

test('the others are placed by the document each looks at, without this page itself', () => {
  const { presence, following } = guest(true);
  presence.presence('hostaaaaaa', { doc: 'doc1aaaaaa' });
  presence.presence('boaaaaaaaa', { doc: 'doc1aaaaaa', pointer: { x: 1, y: 2 } });
  presence.presence('anaaaaaaaa', { doc: 'doc2aaaaaa' });
  const places = following.places();
  assert.deepEqual(
    places.get('doc1aaaaaa')?.map(one => one.name),
    ['Host', 'Bo'],
  );
  assert.equal(places.get('doc2aaaaaa'), undefined);
  /* nobody moved: the same map, so the Explorer is not drawn again */
  presence.presence('boaaaaaaaa', { pointer: { x: 3, y: 4 } });
  assert.equal(following.places(), places);
  presence.presence('boaaaaaaaa', { doc: 'doc2aaaaaa' });
  assert.notEqual(following.places(), places);
  assert.deepEqual(
    following
      .places()
      .get('doc2aaaaaa')
      ?.map(one => one.name),
    ['Bo'],
  );
});

test('a page that follows another is led to the document that one looks at, and nowhere while it shows it', () => {
  const { presence, collaborate, following } = guest(true);
  presence.presence('hostaaaaaa', { doc: 'doc1aaaaaa' });
  assert.equal(following.leads(item('doc1aaaaaa')), undefined, 'nobody is followed');
  collaborate.follow(item('doc1aaaaaa'), 'hostaaaaaa');
  assert.equal(following.leads(item('doc1aaaaaa')), undefined);
  presence.presence('hostaaaaaa', { doc: 'doc2aaaaaa' });
  assert.equal(following.leads(item('doc1aaaaaa')), 'doc2aaaaaa');
  collaborate.follow(item('doc1aaaaaa'), null);
  assert.equal(following.leads(item('doc1aaaaaa')), undefined);
});

test('where one document is shared, nobody is placed and nobody leads', () => {
  const { presence, collaborate, following } = guest(false);
  presence.presence('hostaaaaaa', { doc: 'doc1aaaaaa' });
  collaborate.follow(item('doc2aaaaaa'), 'hostaaaaaa');
  assert.equal(following.places().size, 0);
  assert.equal(following.leads(item('doc2aaaaaa')), undefined);
});

/* A guest whose page has no tool for what is shared (spec 102): the page is told which kinds it lacks before anything of
   them is shown or asked for, asks the host for their tools once the person agreed, and then for what is shared anew. */
import '../../../../../../test/support/with-test-tools';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { form as noteForm } from '../../../../../../test/support/tools/test-note/0.0.1/service/collaborate/collaborate';
import { GuestCollaboration, HostCollaboration } from '../../../../ide/ide-collaboration/0.0.1/client/public';
import { TOOL } from '../../../../ide/ide-collaboration/0.0.1/public';
import { Room, settle } from '../../../../../../test/support/for-tools';
import type { Item, SharedPage } from '../../../../../core/client/portal/tool/kit';
import { standIn } from '../../../../../../test/support/stand-in';
import { answered } from '../client/asks';

async function hosting() {
  const room = new Room();
  const asked: string[] = [];
  const host = HostCollaboration.open(
    room.join(),
    {
      form: noteForm,
      drawing: () => ({
        identity: { header: [], id: 'sket0000', name: 'Sketch', kind: 'adp/test-note@0.0.1' },
        drawing: { objects: [{ id: 'aaaaaaaaaa', text: 'a' }] },
      }),
      write: () => Promise.resolve(undefined),
      trail: () => [{ name: 'Sketch', kind: 'test-note' }],
      tools: () => [{ kind: 'test-note', version: '0.1.0' }],
      asked: name => {
        asked.push(name);
        return Promise.resolve('the tool');
      },
    },
    'Peter',
  );
  await host.ready;
  return { room, host, asked, link: host.addLink().code };
}
/* a guest whose page has the tool of the note only once it took it in */
function guest({ room, host, link }: Awaited<ReturnType<typeof hosting>>, asks = true) {
  const has = { tool: false };
  const told = { lacking: [] as unknown[], shown: 0, refused: [] as string[] };
  const collaboration = new GuestCollaboration(
    room.join(),
    host.hostKey,
    kind => (has.tool && kind === 'test-note' ? noteForm : undefined),
    {
      drawing: () => void told.shown++,
      refused: (_code, message) => void told.refused.push(message),
      ...(asks ? { lacks: lacking => void told.lacking.push(...lacking) } : {}),
    },
  );
  collaboration.join(link, 'Ana');
  return { collaboration, told, has };
}

test('a page is told what it lacks with the version the host runs, and nothing is asked or shown before it goes on', async () => {
  const at = await hosting();
  const { collaboration, told, has } = guest(at);
  await settle();
  assert.deepEqual(told, { lacking: [{ kind: 'test-note', version: '0.1.0' }], shown: 0, refused: [] });
  assert.deepEqual(at.asked, []);
  /* a change of the host meanwhile neither shows nor asks again */
  const changed = { id: 'aaaaaaaaaa', text: 'b' };
  await at.host.hostChanged({ objects: [changed] }, 'Change');
  await settle();
  assert.equal(told.shown, 0);
  assert.equal(await collaboration.ask(TOOL, '{}'), 'the tool');
  has.tool = true;
  collaboration.again();
  await settle();
  assert.equal(told.lacking.length, 1);
  assert.ok(told.shown);
  assert.deepEqual(told.refused, []);
});

test('a page that goes on without the tool, or takes none in, is refused as before', async () => {
  const at = await hosting();
  const without = guest(at);
  await settle();
  without.collaboration.again();
  const older = guest(at, false);
  await settle();
  for (const { told } of [without, older]) {
    assert.equal(told.shown, 0);
    assert.deepEqual(told.refused, ['This link shares a kind of document this version of Plicea cannot show.']);
  }
});

test('the host answers with the tool of the item that is shared, whatever kind a guest names', async () => {
  const item = standIn<Item>({ kind: 'test-note' });
  const asked: string[] = [];
  const page = standIn<SharedPage>({
    toolSent: (kind: string) => {
      asked.push(kind);
      return Promise.resolve('[]');
    },
  });
  const shares = { form: noteForm, doc: {} };
  assert.equal(await answered(page, item, shares, TOOL, '{"kind":"another"}'), '[]');
  assert.deepEqual(asked, ['test-note']);
  await assert.rejects(answered(standIn<SharedPage>({}), item, shares, TOOL, '{}'), /does not share that/);
});

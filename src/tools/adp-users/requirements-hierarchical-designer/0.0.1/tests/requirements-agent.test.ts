/* What the Hierarchical requirement designer offers the agent (service/agent/agent.ts), Link (service/items/items.ts)
   and the Problems (service/checks/checks.ts): the document in words, the functions that change it as the designer's
   own operations do, each answering a new text and refusing a mistake in words before anything changes; its entries
   as Link lists them, with the id a linked one shares kept on the file's line of links; and what is found wrong with
   the file, at its lines. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readBody } from '../format/read-body';
import { agent } from '../service/agent/agent';
import { checks } from '../service/checks/checks';
import { items } from '../service/items/items';
import { userTools } from '../../../../../core/loader/set';
import { WEB_SHOP, WEB_SHOP_REGISTRATION } from './requirements-example';
import { present } from '../../../../../core/platform/present';
import { standIn } from '../../../../../../test/support/stand-in';

const run = (doc: string, name: string, args: Record<string, unknown>) => {
  const one = agent.functions.find(fn => fn.name === name);
  assert.ok(one, name);
  return one.run(doc, args);
};
const entry = (text: string, number: string) => readBody(text).entries.find(one => one.number === number);

test('every function says what it does, and the agent reads a document as its hierarchy', () => {
  assert.deepEqual(
    agent.functions.map(one => one.name),
    [
      'add_item',
      'add_requirement',
      'change_entry',
      'move_entry',
      'remove_entry',
      'add_assessment',
      'resolve_assessment',
      'remove_assessment',
      'read_lists',
      'add_list_member',
      'change_list_member',
      'remove_list_member',
      'store_filter',
      'rename_filter',
      'remove_filter',
    ],
  );
  for (const one of agent.functions) {
    assert.ok(one.meta?.title && one.meta.effect, one.name);
  }
  assert.ok(Object.values(userTools().agents ?? {}).includes(agent as never));
  const described = agent.describe(WEB_SHOP);
  assert.match(described, /^Web shop holds 6 items and 11 requirements\./);
  assert.ok(
    described.includes(
      '- ITEM-0001 Storefront #customer\n  What a customer sees and does in the shop.\n  - REQ-0001 A customer finds',
    ),
  );
});

test('the agent adds, changes, moves and takes away entries, and the text it was given stays', () => {
  const item = run(WEB_SHOP, 'add_item', { title: 'Returns' });
  assert.equal(item.said, 'Added the item ITEM-0008 "Returns".');
  assert.equal(entry(present(item.document, 'item.document'), 'ITEM-0008')?.parent, null);
  const added = run(WEB_SHOP, 'add_requirement', {
    into: 'ITEM-0002',
    title: 'Refunds in 5 days',
    category: 'functional',
    state: 'proposed',
    tags: ['money'],
  });
  const refunds = present(
    entry(present(added.document, 'added.document'), 'REQ-0014'),
    "entry(present(added.document, 'added.document'), 'REQ-0014')",
  );
  assert.deepEqual(
    [refunds.parent?.number, refunds.title, refunds.category, refunds.state, refunds.tags],
    ['ITEM-0002', 'Refunds in 5 days', 'functional', 'proposed', ['money']],
  );
  const changed = run(WEB_SHOP, 'change_entry', { entry: 'REQ-0001', title: 'Find', state: 'done' });
  assert.deepEqual(
    [
      present(
        entry(present(changed.document, 'changed.document'), 'REQ-0001'),
        "entry(present(changed.document, 'changed.document'), 'REQ...",
      ).title,
      present(
        entry(present(changed.document, 'changed.document'), 'REQ-0001'),
        "entry(present(changed.document, 'changed.document'), 'REQ...",
      ).state,
    ],
    ['Find', 'done'],
  );
  const moved = run(WEB_SHOP, 'move_entry', { entry: 'REQ-0001', into: 'ITEM-0002' });
  assert.equal(
    present(
      entry(present(moved.document, 'moved.document'), 'REQ-0001'),
      "entry(present(moved.document, 'moved.document'), 'REQ-0001')",
    ).parent?.number,
    'ITEM-0002',
  );
  const removed = run(WEB_SHOP, 'remove_entry', { entry: 'ITEM-0006' });
  assert.equal(entry(present(removed.document, 'removed.document'), 'ITEM-0006'), undefined);
  const asked = run(WEB_SHOP, 'add_assessment', { entry: 'REQ-0001', kind: 'Question', text: 'Why?' });
  assert.equal(readBody(present(asked.document, 'asked.document')).assessments.length, 5);
  assert.equal(readBody(WEB_SHOP).entries.length, 17);
});

test('a mistake is answered in words before anything changes', () => {
  assert.throws(() => run(WEB_SHOP, 'add_requirement', { into: 'REQ-0001', title: 'x' }), /holds nothing/);
  assert.throws(() => run(WEB_SHOP, 'change_entry', { entry: 'REQ-0099', title: 'x' }), /No entry has the number/);
  assert.throws(() => run(WEB_SHOP, 'add_assessment', { entry: 'REQ-0001', kind: 'Rant', text: 'x' }), /no kind of/);
  assert.throws(() => run(WEB_SHOP, 'add_item', {}), /title/);
  assert.throws(() => run(WEB_SHOP, 'add_item', { title: 'A', tags: ['two words'] }), /one word/);
});

test('Link lists the numbered entries with the items above each, and a linked entry keeps its number', () => {
  const listed = items.items(WEB_SHOP);
  assert.equal(listed.length, 16);
  assert.deepEqual(listed[3], { key: '@ITEM-0002', name: 'Checkout', path: ['Storefront'], what: 'Item' });
  const linked = present(
    items.update(WEB_SHOP, { key: '@REQ-0003', newId: 'abc123def4', name: 'Pay by card' }),
    "items.update(WEB_SHOP, { key: '@REQ-0003', newId: 'abc123...",
  );
  assert.equal(linked.split('\n')[2], '<!-- links: REQ-0003=abc123def4 -->');
  assert.deepEqual(
    items.items(linked).find(one => one.id),
    { key: 'abc123def4', id: 'abc123def4', name: 'Pay by card', path: ['Storefront', 'Checkout'], what: 'Requirement' },
  );
  assert.equal(present(entry(linked, 'REQ-0003'), "entry(linked, 'REQ-0003')").title, 'Pay by card');
  /* a name that changed in another document arrives by the id */
  const renamed = present(
    items.update(linked, { key: 'abc123def4', name: 'Pay' }),
    "items.update(linked, { key: 'abc123def4', name: 'Pay' })",
  );
  assert.equal(present(entry(renamed, 'REQ-0003'), "entry(renamed, 'REQ-0003')").title, 'Pay');
  assert.equal(items.update(WEB_SHOP, { key: '@REQ-7777', name: 'x' }), undefined);
  assert.ok(!items.accepts('has space'));
});

test('what is wrong with the file is found at its lines, and a file beside it that is no registration is reported', async () => {
  const beside = (text: string | undefined) => ({
    text: WEB_SHOP,
    name: 'web-shop.md',
    beside: () => Promise.resolve(text),
  });
  /* the requirement the web shop holds without a number is no fault: the designer numbers it */
  assert.deepEqual(await checks(beside(WEB_SHOP_REGISTRATION) as never), []);
  const faulty = await checks(
    standIn({
      ...beside(WEB_SHOP_REGISTRATION),
      text: WEB_SHOP.replace('- ITEM-0001 ', '- REQ-0099 '),
    }),
  );
  assert.ok(faulty.some(finding => (finding as { message: string }).message.includes('stands in no item')));
  const other = await checks(beside('nonsense\n\tx'));
  assert.equal(other.length, 1);
  assert.match((other[0] as { message: string }).message, /web-shop\.adp is not the registration of this document/);
  assert.ok(userTools().checks?.['requirements-hierarchical-designer']);
});

test('the agent changes the lists and the stored filters, in the registration and in the entries that have them', () => {
  let [document, beside]: [string, string | undefined] = [WEB_SHOP, WEB_SHOP_REGISTRATION];
  const act = (name: string, args: Record<string, unknown>): string => {
    const one = present(
      agent.functions.find(fn => fn.name === name),
      name,
    );
    const done = one.run(document, args, { file: 'web-shop.md', beside });
    [document, beside] = [done.document ?? document, done.beside ?? beside];
    return done.said;
  };
  const lists = () => act('read_lists', {});
  assert.equal(agent.beside?.('web-shop.md'), 'web-shop.adp');

  act('add_list_member', { list: 'state', name: 'deferred', colour: 'orange' });
  assert.equal(document, WEB_SHOP, 'the document itself stays');
  assert.match(lists(), /states: .*deferred \(orange\)/);
  act('change_list_member', { list: 'state', name: 'deferred', first: true, colour: 'red' });
  assert.match(lists(), /states: deferred \(red\)/);

  assert.match(document, /#customer/);
  act('change_list_member', { list: 'tag', name: '#customer', new_name: 'shopper' });
  assert.doesNotMatch(document, /#customer/);
  assert.match(document, /#shopper/);
  act('remove_list_member', { list: 'tag', name: 'shopper' });
  assert.doesNotMatch(document, /#shopper/);
  assert.doesNotMatch(lists(), /shopper/);

  act('store_filter', { name: 'Legal work', query: '#legal @proposed' });
  act('rename_filter', { name: 'legal work', new_name: 'Compliance' });
  assert.match(lists(), /- Compliance: #legal @proposed/);
  act('remove_filter', { name: 'Compliance' });
  assert.doesNotMatch(lists(), /Compliance/);

  assert.throws(() => act('remove_filter', { name: 'Compliance' }), /No filter is stored as Compliance/);
  assert.throws(() => act('change_list_member', { list: 'tag', name: 'nothing', colour: 'red' }), /No tag is called/);
  assert.throws(() => act('change_list_member', { list: 'state', name: 'deferred' }), /Say what to change/);
  beside = 'other/tool\n';
  assert.throws(() => act('store_filter', { name: 'a', query: 'b' }), /is not read/);
});

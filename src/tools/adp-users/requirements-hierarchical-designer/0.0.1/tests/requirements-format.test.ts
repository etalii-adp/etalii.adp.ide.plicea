/* The file of a requirement document as the standalone IDE's designer reads and writes it (format/): the Markdown body
   with its two first lines, the entries and assessments in it, what is found wrong with it in the standalone's words,
   and the operations of the designer's definition, each one edit of the text that leaves every other line as it was.
   What is shown and not said (colours, what is collapsed, stored filters, widths) goes to the registration beside the
   file, which is made with the first of them. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ENVELOPE, newEmptyFile, newExampleFile } from '../disk/starter';
import { readBody } from '../format/read-body';
import { fromFormer, textNow } from '../format/former';
import { surfaceOfTexts } from '../format/model';
import { apply } from '../format/operations';
import { DRIFTED } from '../format/members-of';
import { isRegistration, readRegistration, registrationPath } from '../format/registration';
import { WEB_SHOP, WEB_SHOP_REGISTRATION } from './requirements-example';
import { present } from '../../../../../core/platform/present';

const TEXTS = { body: WEB_SHOP, registration: WEB_SHOP_REGISTRATION, bodyName: 'web-shop.md' };
const linesOf = (text: string): string[] => text.split('\n');

test('the web shop is read as its items, requirements and assessments, and an entry without a number is reported', () => {
  const body = readBody(WEB_SHOP);
  assert.equal(body.entries.filter(entry => entry.item).length, 6);
  assert.equal(body.entries.filter(entry => !entry.item).length, 11);
  assert.equal(body.assessments.length, 4);
  assert.deepEqual(body.mark, { line: 1, lastItem: 'ITEM-0007', lastRequirement: 'REQ-0012' });
  assert.deepEqual(
    body.findings.map(finding => [finding.code, finding.severity, finding.message, finding.line]),
    [
      [
        'std.missingId',
        'warning',
        'REQ-0013 is numbered when the document is next changed: the file holds REQ-NEW.',
        44,
      ],
    ],
  );
  const surface = surfaceOfTexts(WEB_SHOP, WEB_SHOP_REGISTRATION, 'web-shop.md');
  assert.equal(surface.title, 'Web shop');
  const first = present(
    surface.nodes.find(node => node.id === 'REQ-0001'),
    "surface.nodes.find(node => node.id === 'REQ-0001')",
  );
  assert.deepEqual(
    [first.role, first.parentId, first.labels.map(label => label.values.join())],
    ['entry', 'ITEM-0001', ['search', 'functional', 'accepted']],
  );
  assert.equal(
    present(
      surface.nodes.find(node => node.id === 'REQ-0002'),
      "surface.nodes.find(node => node.id === 'REQ-0002')",
    ).collapsed,
    true,
  );
});

test('a new requirement takes the next number, numbers the placeholder, moves the mark line and leaves the rest', () => {
  const added = apply(TEXTS, 'addRequirement', 'ITEM-0001', { title: 'New one' });
  assert.equal(added.refusal, undefined);
  assert.equal(added.added, 'REQ-0014');
  assert.equal(added.registration, undefined);
  const now = linesOf(present(added.body, 'added.body'));
  assert.equal(now[0], ENVELOPE);
  assert.equal(now[1], '<!-- last: ITEM-0007 REQ-0014 -->');
  assert.ok(now.some(line => line.includes('REQ-0013 A guest is offered an account')));
  const before = new Set(linesOf(WEB_SHOP));
  const changed = now.filter(line => !before.has(line));
  assert.equal(changed.length, 3, changed.join('\n'));
  assert.deepEqual(readBody(present(added.body, 'added.body')).findings, []);
  /* a number is never used again: the next one counts on from the mark line */
  const gone = apply({ ...TEXTS, body: present(added.body, 'added.body') }, 'deleteEntry', 'REQ-0014');
  assert.equal(
    apply({ ...TEXTS, body: present(gone.body, 'gone.body') }, 'addRequirement', 'ITEM-0001', {}).added,
    'REQ-0015',
  );
});

test('collapsing writes the registration alone, and makes one beside a file that has none', () => {
  const collapsed = apply(TEXTS, 'toggleCollapsed', 'ITEM-0004');
  assert.equal(collapsed.body, undefined);
  assert.match(
    present(collapsed.registration, 'collapsed.registration'),
    /^etalii\/hierarchical-requirement\nbody: web-shop\.md\n/,
  );
  assert.match(present(collapsed.registration, 'collapsed.registration'), /collapsed:\n(  .*\n)*  ITEM-0004: yes\n/);
  assert.ok(present(collapsed.registration, 'collapsed.registration').includes('  functional: blue\n'));
  const made = apply({ ...TEXTS, registration: undefined }, 'toggleCollapsed', 'ITEM-0004');
  assert.equal(made.registration, 'etalii/hierarchical-requirement\nbody: web-shop.md\ncollapsed:\n  ITEM-0004: yes\n');
  assert.equal(registrationPath('plan/web-shop.md'), 'plan/web-shop.adp');
  assert.ok(isRegistration(present(made.registration, 'made.registration')));
  assert.ok(!isRegistration('id: abc\nname: "A level"\n'));
  assert.deepEqual(
    readRegistration(made.registration).blocks.map(block => block.name),
    ['collapsed'],
  );
});

test('what the designer does not know, or what names an entry that is gone, is refused and changes nothing', () => {
  assert.equal(apply(TEXTS, 'deleteEntry', 'REQ-9999').refusal, DRIFTED);
  assert.match(
    present(apply(TEXTS, 'paint', 'REQ-0001').refusal, "apply(TEXTS, 'paint', 'REQ-0001').refusal"),
    /no operation of the designer/,
  );
  assert.equal(apply(TEXTS, 'deleteEntry', 'REQ-9999').body, undefined);
});

test('a new document is the standalone designer’s template, and one the agent adds holds no entries', () => {
  const example = newExampleFile('Billing');
  assert.ok(example.startsWith(`${ENVELOPE}\r\n<!-- last: ITEM-0007 REQ-0009 -->\r\n# Billing\r\n`));
  assert.ok(!/[^\r]\n/.test(example), 'a line of the template does not end as the standalone writes it');
  const read = readBody(example);
  assert.deepEqual([read.entries.length, read.findings.length], [16, 0]);
  /* a document that is named as one of the two headings is still read under them, and not under its title */
  for (const name of ['Requirements', 'assessments']) {
    const named = readBody(newExampleFile(name));
    assert.deepEqual([named.entries.length, named.findings.length, named.title], [16, 0, `${name} document`]);
  }
  const empty = readBody(newEmptyFile('Billing'));
  assert.deepEqual([empty.entries.length, empty.findings.length, empty.readOnly], [0, 0, '']);
  /* the first entry of an empty document is ITEM-0001, written with the line endings of the file */
  const first = apply({ body: newEmptyFile('Billing'), registration: undefined, bodyName: 'b.md' }, 'addTopItem', '');
  assert.equal(first.added, 'ITEM-0001');
  assert.match(present(first.body, 'first.body'), /\r\n- ITEM-0001 [^\r\n]*\r\n/);
});

test('a document of the tool this one replaced is read as items and requirements', () => {
  const former = JSON.stringify({
    requirements: [
      {
        id: 'GOAL-1',
        title: 'Charge cheaply',
        children: [{ id: 'R-1', title: 'Shift load', state: 'Approved', priority: 'Must', text: 'Move it.' }],
      },
    ],
  });
  const now = present(fromFormer(former, 'Charging'), "fromFormer(former, 'Charging')");
  assert.ok(now.startsWith(`${ENVELOPE}\n<!-- last: ITEM-0001 REQ-0001 -->\n# Charging\n`));
  assert.ok(now.includes('- ITEM-0001 Charge cheaply\n  - REQ-0001 Shift load #must state:accepted\n    Move it.\n'));
  assert.deepEqual(readBody(now).findings, []);
  assert.equal(fromFormer(WEB_SHOP), undefined);
  assert.equal(textNow(WEB_SHOP), WEB_SHOP);
});

/* The cards, steps and definitions of an OpenMath sheet as Link and search list them, and what is wrong in a file as
   the service says it whenever the file changes (etalii.adp spec 122, part G). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newExampleFile } from '../disk/starter';
import { items } from '../service/items/items';
import { checks } from '../service/checks/checks';
import { agent } from '../service/agent/agent';
import { present } from '../../../../../core/platform/present';

const run = (doc: string, name: string, args: Record<string, unknown>): string =>
  present(
    present(
      agent.functions.find(one => one.name === name),
      'agent.functions.find(one => one.name === name)',
    ).run(doc, args).document,
    "present(agent.functions.find(one => one.name === name), '...",
  );
const findings = (text: string) => checks({ text }) as Array<{ severity?: string; message: string; line?: number }>;

test('cards, steps and definitions are listed, and a new id is written everywhere it is named', () => {
  const text = run(newExampleFile(), 'make_definition', { step: 's1', term: '1', name: 'u' });
  const listed = items.items(text);
  assert.deepEqual(
    listed.find(one => one.key === 'c1'),
    { key: 'c1', id: 'c1', name: 'Square of a sum', path: [], what: 'Card' },
  );
  assert.equal(listed.find(one => one.key === 's1')?.what, 'Step');
  assert.deepEqual(listed.find(one => one.key === 'u')?.what, 'Definition');
  const renamed = present(items.update(text, { key: 'u', newId: 'v' }), "items.update(text, { key: 'u', newId: 'v' })");
  assert.ok(renamed.includes('id="v"') && renamed.includes('href="#v"') && !renamed.includes('href="#u"'));
  assert.deepEqual(findings(renamed), []);
  const titled = present(
    items.update(text, { key: 'c2', name: 'Commutativity' }),
    "items.update(text, { key: 'c2', name: 'Commutativity' })",
  );
  assert.ok(titled.includes('<OMSTR>Commutativity</OMSTR>'));
  assert.equal(items.accepts('t1'), true);
  assert.equal(items.accepts('1t'), false);
});

test('the checks say what is wrong, on its line', () => {
  assert.deepEqual(findings(newExampleFile()), []);
  assert.match(present(findings('<OMOBJ>')[0], "findings('<OMOBJ>')[0]").message, /no well-formed XML/);
  const om = (inner: string) => `<OMOBJ xmlns="http://www.openmath.org/OpenMath">\n${inner}\n</OMOBJ>`;
  assert.match(
    present(findings(om('<OMR href="#nowhere"/>'))[0], 'findings(om(\'<OMR href="#nowhere"/>\'))[0]').message,
    /names no object/,
  );
  assert.match(
    present(findings(om('<OMS cd="arith1" name="plos"/>'))[0], 'findings(om(\'<OMS cd="arith1" name="plos"/>\'))[0]')
      .message,
    /arith1 has no symbol plos/,
  );
  assert.match(
    present(findings(om('<OMS cd="mine1" name="a"/>'))[0], 'findings(om(\'<OMS cd="mine1" name="a"/>\'))[0]').message,
    /not known here/,
  );
  const tooMany = present(
    findings(om('<OMA><OMS cd="arith1" name="minus"/><OMI>1</OMI><OMI>2</OMI><OMI>3</OMI></OMA>'))[0],
    'findings(om(\'<OMA><OMS cd="arith1" name="minus"/><OMI>1</...',
  );
  assert.equal(tooMany.severity, 'warning');
  assert.match(tooMany.message, /takes 2 arguments, and is given 3/);
  assert.equal(tooMany.line, 2);
  assert.match(
    present(
      findings(
        om(
          '<OMBIND><OMS cd="fns1" name="lambda"/><OMBVAR><OMV name="x"/><OMV name="x"/></OMBVAR><OMV name="x"/></OMBIND>',
        ),
      )[0],
      'findings( om( \'<OMBIND><OMS cd="fns1" name="lambda"/><OMB...',
    ).message,
    /bound twice/,
  );
  const twice = '<OMA><OMS cd="list1" name="list"/><OMV name="a" id="t"/><OMV name="b" id="t"/></OMA>';
  assert.match(present(findings(om(twice))[0], 'findings(om(twice))[0]').message, /given to two objects/);
  const circle =
    '<OMA><OMS cd="list1" name="list"/><OMA id="p"><OMS cd="list1" name="list"/><OMR href="#q"/></OMA><OMA id="q"><OMS cd="list1" name="list"/><OMR href="#p"/></OMA></OMA>';
  assert.ok(findings(om(circle)).some(one => one.message.includes('circle')));
  assert.match(
    present(
      findings(om('<OME><OMS cd="plicea_sheet1" name="empty"/></OME>'))[0],
      'findings(om(\'<OME><OMS cd="plicea_sheet1" name="empty"/><...',
    ).message,
    /still empty/,
  );
});

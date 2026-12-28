/* The meaning tree of the math designers (meaning.ts, etalii.adp spec 122, part A): every OpenMath object is read from
   the XML encoding with where it is written, and written back as an object equal to it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readOpenMath, omXml, omDocument } from '../openmath/om-xml';
import { sameOm, omAt, withOmAt, pathOfId, idsOf, attributionOf, boundName } from '../openmath/om-paths';
import { unwritten, omv, oma, oms, omi, type Om } from '../openmath/meaning';
import { present } from '../../../../../core/platform/present';

const SAMPLE = `<?xml version="1.0" encoding="UTF-8"?>
<OMOBJ xmlns="http://www.openmath.org/OpenMath" version="2.0">
  <OMATTR id="a1">
    <OMATP>
      <OMS cd="sts" name="type"/>
      <OMS cd="setname1" name="R"/>
    </OMATP>
    <OMBIND>
      <OMS cd="fns1" name="lambda"/>
      <OMBVAR><OMV name="x"/></OMBVAR>
      <OMA id="t">
        <OMS cd="arith1" name="plus"/>
        <OMA><OMS cd="arith1" name="power"/><OMV name="x"/><OMI>2</OMI></OMA>
        <OMF dec="0.5"/>
        <OMSTR>a &amp; b</OMSTR>
        <OMB>AAEC</OMB>
        <OMR href="#t"/>
        <OME><OMS cd="moreerrors" name="unexpected"/><OMI>x1F</OMI></OME>
        <OMFOREIGN encoding="text/latex">\\alpha</OMFOREIGN>
      </OMA>
    </OMBIND>
  </OMATTR>
</OMOBJ>
`;

test('every kind of object is read, with its span', () => {
  const read = readOpenMath(SAMPLE);
  assert.deepEqual(read.faults, []);
  assert.equal(read.objects.length, 1);
  const om = present(read.objects[0], 'read.objects[0]').om;
  assert.equal(om.kind, 'OMATTR');
  assert.equal(om.id, 'a1');
  assert.equal(SAMPLE.slice(present(om.span, 'om.span').start, present(om.span, 'om.span').start + 7), '<OMATTR');
  assert.deepEqual(attributionOf(om, 'sts', 'type'), {
    kind: 'OMS',
    cd: 'setname1',
    name: 'R',
    span: (attributionOf(om, 'sts', 'type') as Om).span,
  });
  const body = present(omAt(om, [2]), 'omAt(om, [2])');
  assert.equal(body.kind, 'OMBIND');
  assert.equal(boundName(present(omAt(om, [2, 1]), 'omAt(om, [2, 1])')), 'x');
  const plus = present(omAt(om, [2, 2]), 'omAt(om, [2, 2])');
  assert.equal(plus.kind, 'OMA');
  assert.deepEqual(
    plus.args.map(one => one.kind),
    ['OMA', 'OMF', 'OMSTR', 'OMB', 'OMR', 'OME', 'OMFOREIGN'],
  );
  const text = present(omAt(om, [2, 2, 3]), 'omAt(om, [2, 2, 3])');
  assert.equal(text.kind === 'OMSTR' && text.text, 'a & b');
  const foreign = present(omAt(om, [2, 2, 7]), 'omAt(om, [2, 2, 7])');
  assert.equal(foreign.kind === 'OMFOREIGN' && foreign.xml, '\\alpha');
  assert.deepEqual(pathOfId(om, 't'), [2, 2]);
  assert.deepEqual(
    [...idsOf(om)],
    [
      ['a1', 1],
      ['t', 1],
    ],
  );
});

test('an object written and read again is the same object', () => {
  const om = present(readOpenMath(SAMPLE).objects[0], 'readOpenMath(SAMPLE).objects[0]').om;
  for (const layout of [undefined, { indent: '', step: '  ', eol: '\n' }]) {
    const again = present(
      readOpenMath(omDocument(om, layout)).objects[0],
      'readOpenMath(omDocument(om, layout)).objects[0]',
    ).om;
    assert.ok(sameOm(om, again), omXml(om, layout));
  }
  assert.ok(sameOm(unwritten(om), om));
  assert.equal(unwritten(om).span, undefined);
});

test('a change at a path leaves the rest as it was', () => {
  const om = oma(oms('arith1', 'plus'), omv('x'), omi(1));
  const changed = withOmAt(om, [2], () => omi(2));
  assert.ok(sameOm(changed, oma(oms('arith1', 'plus'), omv('x'), omi(2))));
  assert.equal(omXml(changed), '<OMA><OMS cd="arith1" name="plus"/><OMV name="x"/><OMI>2</OMI></OMA>');
});

test('a stream of objects and an element of objects are both read', () => {
  const one = '<OMOBJ xmlns="http://www.openmath.org/OpenMath"><OMV name="a"/></OMOBJ>';
  const two = '<OMOBJ xmlns="http://www.openmath.org/OpenMath"><OMI>3</OMI></OMOBJ>';
  const stream = readOpenMath(`${one}\n${two}\n`);
  assert.equal(stream.fault, undefined);
  assert.deepEqual(
    stream.objects.map(read => read.om.kind),
    ['OMV', 'OMI'],
  );
  assert.equal(
    `${one}\n${two}\n`.slice(
      present(stream.objects[1], 'stream.objects[1]').element.span.start,
      present(stream.objects[1], 'stream.objects[1]').element.span.end,
    ),
    two,
  );
  const held = readOpenMath(`<list>${one}${two}</list>`);
  assert.equal(held.objects.length, 2);
});

test('what is wrong is said with its line, and the rest is still read', () => {
  const read = readOpenMath(
    '<OMOBJ xmlns="http://www.openmath.org/OpenMath">\n<OMA><OMS cd="a"/><OMI>q</OMI></OMA></OMOBJ>',
  );
  assert.equal(read.objects.length, 1);
  assert.deepEqual(
    read.faults.map(fault => [fault.line, fault.message]),
    [
      [2, 'OMS needs a cd and a name.'],
      [2, '"q" is no integer.'],
    ],
  );
  assert.ok(readOpenMath('<OMOBJ>').fault);
});

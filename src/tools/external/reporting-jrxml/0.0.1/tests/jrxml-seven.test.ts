/* The form of JasperReports 7, which writes the same report in other elements than 6 and before: a file of it is read,
   and what is added to it is written in its own form, never in that of 6. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { present } from '../../../../../core/platform/present';
import { newChart, newTable } from '../../../../libraries/library-report/0.0.1/public';
import { newExampleFile } from '../disk/starter';
import { jrxml } from '../format/format';

const SEVEN = `<jasperReport name="seven" whenNoDataType="AllSectionsNoDetail" pageWidth="595" pageHeight="842" columnWidth="495" leftMargin="50" rightMargin="50" topMargin="50" bottomMargin="50">
  <title height="400">
    <element kind="staticText" uuid="7a0f3c5e-8f35-4c51-9f4e-0d6a4be4b9a1" x="0" y="0" width="200" height="20" bold="true">
      <text><![CDATA[Of version 7]]></text>
    </element>
  </title>
</jasperReport>
`;
const BOX = { x: 0, y: 40, width: 300, height: 180 };

test('a report of version 7 is read, and what is added to it is of version 7 too', () => {
  const [words] = [...jrxml.read(SEVEN).items.values()];
  assert.equal(words?.text, 'Of version 7');
  assert.equal(words.look.bold, true);
  let text = jrxml.write.rows(SEVEN, 'Loads', {
    fields: [
      { name: 'Region', type: 'text' },
      { name: 'Load', type: 'number' },
    ],
    rows: [
      ['North', '212'],
      ['East', '148'],
    ],
  });
  const data = jrxml.read(text).data.find(one => one.name === 'Loads');
  text = jrxml.write.add(text, 'title', { kind: 'chart', chart: newChart(jrxml, data, 'column') }, BOX).text;
  const table = newTable(jrxml, data, 300);
  text = jrxml.write.add(text, 'title', { kind: 'table', table }, { ...BOX, y: 230, height: 54 }).text;
  const report = jrxml.read(text);
  assert.deepEqual(report.findings, []);
  assert.deepEqual(
    [...report.items.values()].filter(one => !one.fixed && !one.within).map(one => one.kind),
    ['text', 'chart', 'table'],
  );
  assert.match(text, /<element kind="chart"/);
  assert.doesNotMatch(text, /<barChart|<reportElement|<componentElement/);
});

test('a report of version 6 stays one of version 6', () => {
  const text = newExampleFile('Six');
  const { data } = jrxml.read(text);
  const added = jrxml.write.add(text, 'title', { kind: 'chart', chart: newChart(jrxml, data[0], 'pie') }, BOX);
  assert.ok(present(jrxml.read(added.text).items.get(added.keys[0] ?? ''), 'the chart').chart);
  assert.match(added.text, /<pieChart/);
  assert.doesNotMatch(added.text, /<element kind=/);
});

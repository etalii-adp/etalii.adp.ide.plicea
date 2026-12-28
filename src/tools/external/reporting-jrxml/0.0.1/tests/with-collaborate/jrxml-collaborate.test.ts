/* The JasperReports report shared with others: it is shared as the text of its file, so what two people change at once in different
   items both lands, each as the edit the designer or the agent made. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { present } from '../../../../../../core/platform/present';
import { formOfSharing } from '../../../../../base/collaborate/0.0.1/service/forms';
import {
  applied,
  changeOf,
  mergedChange,
  sentChange,
  type Shared,
} from '../../../../../ide/ide-collaboration/0.0.1/public';
import { newExampleFile } from '../../disk/starter';
import { jrxml } from '../../format/format';
import { form } from '../../service/collaborate/collaborate';

test('two people changing different items at once both keep what they changed', () => {
  const report = formOfSharing(form);
  assert.equal(report.kind, 'reporting-jrxml');
  const text = newExampleFile('Quarter figures');
  const start = report.sharedOf(text);
  assert.equal(report.docOf(start), text, 'the text is shared to the character');
  const items = [...jrxml.read(text).items.values()].filter(one => !one.fixed && !one.within);
  const words = present(
    items.find(one => one.kind === 'text'),
    'a text',
  );
  const chart = present(
    items.find(one => one.kind === 'chart'),
    'a chart',
  );
  const hostText = jrxml.write.set(text, [words.key], { text: 'By the host' }).text;
  const guestText = jrxml.write.chart(text, chart.key, { title: 'By the guest' });
  const lands = (held: Shared, now: string): Shared =>
    applied(
      held,
      mergedChange(
        held,
        sentChange(changeOf(start, report.sharedOf(now, start), report.lines), start, report.lines),
        report.lines,
      ),
      report.lines,
    );
  const merged = jrxml.read(report.docOf(lands(lands(start, hostText), guestText)) as string);
  assert.equal(merged.items.get(words.key)?.text, 'By the host');
  assert.equal(merged.items.get(chart.key)?.chart?.title, 'By the guest');
  assert.equal(merged.fault, undefined);
  assert.deepEqual(merged.findings, []);
});

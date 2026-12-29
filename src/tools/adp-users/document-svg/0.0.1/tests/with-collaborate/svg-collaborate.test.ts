/* An SVG drawing shared with others: it is shared as the text of its file, so what two people change at once in
   different elements both lands, each as the edit the designer or the agent made. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formOfSharing } from '../../../../../base/collaborate/0.0.1/service/forms';
import {
  applied,
  changeOf,
  mergedChange,
  sentChange,
  type Shared,
} from '../../../../../ide/ide-collaboration/0.0.1/public';
import { newExampleFile } from '../../disk/starter';
import { setStyle } from '../../format/elements';
import { each, transformed } from '../../format/transform';
import { moved } from '../../format/matrix';
import { readSvg } from '../../format/read';
import { form } from '../../service/collaborate/collaborate';

test('two people changing different elements at once both keep what they changed', () => {
  const svg = formOfSharing(form);
  assert.equal(svg.kind, 'document-svg');
  const text = newExampleFile();
  const start = svg.sharedOf(text);
  assert.equal(svg.docOf(start), text, 'the text is shared to the character');
  const keyOf = (local: string): string =>
    [...readSvg(text).byKey.values()].find(node => node.local === local)?.key ?? '';
  const hostText = transformed(text, each([keyOf('circle')], moved(-100, 0)));
  const guestText = setStyle(text, [keyOf('path')], { fill: 'olive' });
  const lands = (held: Shared, now: string): Shared =>
    applied(
      held,
      mergedChange(held, sentChange(changeOf(start, svg.sharedOf(now, start), svg.lines), start, svg.lines), svg.lines),
      svg.lines,
    );
  const merged = svg.docOf(lands(lands(start, hostText), guestText)) as string;
  assert.match(merged, /cx="370"/);
  assert.match(merged, /fill="olive"/);
  assert.equal(readSvg(merged).fault, undefined);
});

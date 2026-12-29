/* A behavior model shared with others (spec 102): its text, in blocks, as every text document is shared. Two people
   who change two nodes at once change two stretches of the Markdown file, and both changes are kept; what each then
   reads is a tree the diagram finds nothing wrong with. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sharedFormOf } from '../../../../../base/collaborate/0.0.1/service/public';
import { mergedText } from '../../../../../../core/storage/merge-text';
import { findingsOf, readBehavior } from '../../format/body';
import { setLabel, setNotes, type Edited } from '../../format/edit';
import { OUTAGE_TRIAGE } from '../abm-example';
import { present } from '../../../../../../core/platform/present';

test('a behavior model is shared as its text, under the kind of the diagram', () => {
  const form = sharedFormOf('ai-agent-behavior-modelling');
  assert.equal(form?.fileKind, 'adp/ai-agent-behavior-modelling@0.0.1');
});

test('two people who change two nodes at once both keep their change', () => {
  const edited = (edit: Edited): string => (edit.refused === undefined ? edit.text : assert.fail(edit.refused));
  const host = edited(setLabel(OUTAGE_TRIAGE, '1.1.1', 'The alert names the service'));
  const guest = edited(setNotes(OUTAGE_TRIAGE, '1.5', 'Every 15 minutes, never more often.'));
  const merged = readBehavior(mergedText(OUTAGE_TRIAGE, host, guest));
  assert.deepEqual(
    [
      present(merged.byId.get('1.1.1'), "merged.byId.get('1.1.1')").label,
      present(merged.byId.get('1.5'), "merged.byId.get('1.5')").notes,
      merged.nodes.length,
      findingsOf(merged),
    ],
    ['The alert names the service', 'Every 15 minutes, never more often.', 20, []],
  );
});

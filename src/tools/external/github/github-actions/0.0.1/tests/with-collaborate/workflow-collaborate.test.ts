/* A workflow shared with others (spec 102): its text, as every text document is shared. Two people who change two jobs
   at once both keep their change, and what each then reads is a workflow nothing is wrong with. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { sharedFormOf } from '../../../../../../base/collaborate/0.0.1/service/public';
import { mergedText } from '../../../../../../../core/storage/merge-text';
import { setJob, setStep } from '../../format/jobs-and-steps';
import type { Edited } from '../../format/edit';
import { readWorkflow } from '../../format/read-workflow';

const RELEASE = readFileSync('examples/atlas-platform/.github/workflows/release.yml', 'utf8');

test('a workflow is shared as its text, under the kind of the canvas', () => {
  assert.equal(sharedFormOf('github-actions')?.fileKind, 'adp/github-actions@0.0.1');
});

test('two people who change two jobs at once both keep their change', () => {
  const edited = (edit: Edited): string => (edit.refused === undefined ? edit.text : assert.fail(edit.refused));
  const host = edited(setJob(RELEASE, 'outputs', 'name', 'Make the downloads'));
  const guest = edited(setStep(RELEASE, 'production', 0, 'name', 'Go live'));
  const merged = readWorkflow(mergedText(RELEASE, host, guest));
  assert.deepEqual(
    [merged.byId.get('outputs')?.title, merged.byId.get('production')?.steps[0]?.title, merged.findings],
    ['Make the downloads', 'Go live', []],
  );
});

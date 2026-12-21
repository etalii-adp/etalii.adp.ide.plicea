/* What is wrong with a notebook, as nbformat.validate says it (etalii.adp spec 123, FR-009 to FR-019, SC-003): the
   findings of every notebook of the invalid test set and of the corpus are at the same JSON paths nbformat reports
   (tests/reference/findings.json, made by validate.py with nbformat itself), none for a valid one, each with a line
   and column in the file and a sentence. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { findingsOf } from '../format/validate';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { present } from '../../../../../core/platform/present';

const TESTS = join(process.cwd(), 'src/tools/external/science-computation-jupyter-notebook/0.0.1/tests');
const reference = JSON.parse(readFileSync(join(TESTS, 'reference/findings.json'), 'utf8')) as Record<
  string,
  { errors: string[]; warnings: string[] } | string
>;

test('every notebook is found wrong where nbformat finds it wrong, and nowhere else', () => {
  let compared = 0;
  for (const [file, expected] of Object.entries(reference)) {
    if (typeof expected === 'string') {
      continue;
    }
    const findings = findingsOf(readFileSync(join(TESTS, file), 'utf8'));
    const errors = [...new Set(findings.filter(one => one.severity === 'error').map(one => one.path))].sort();
    const warnings = [...new Set(findings.filter(one => one.severity === 'warning').map(one => one.path))].sort();
    assert.deepEqual(errors, expected.errors, `${file}: ${findings.map(one => one.message).join(' | ')}`);
    /* nbformat repairs ids that recur and reads version 3 to convert it: those are warnings */
    for (const path of expected.warnings) {
      assert.ok(warnings.includes(path), `${file}: warning at ${path}`);
    }
    compared++;
  }
  assert.ok(compared >= 75, `${compared}`);
});

test('a finding says where it is, in words and by line and column', () => {
  const text = readFileSync(join(TESTS, 'invalid/stream-without-name.ipynb'), 'utf8');
  const [finding] = findingsOf(text);
  assert.ok(finding);
  assert.equal(finding.cell?.index, 1);
  assert.equal(finding.cell?.id, 'load');
  assert.match(finding.message, /^Cell 2, output 1 needs the field "name"\.$/);
  const line = present(text.split('\n')[finding.line - 1], "text.split('\\n')[finding.line - 1]");
  assert.equal(line.slice(finding.column - 1, finding.column), '{');
  const kinds = findingsOf(readFileSync(join(TESTS, 'invalid/unknown-cell-type.ipynb'), 'utf8'));
  assert.match(present(kinds[0], 'kinds[0]').message, /"heading", which nbformat does not know/);
  const ids = findingsOf(readFileSync(join(TESTS, 'invalid/cell-without-id.ipynb'), 'utf8'));
  assert.equal(present(ids[0], 'ids[0]').fix, 'give-ids');
  const twice = findingsOf(readFileSync(join(TESTS, 'invalid/duplicate-cell-id.ipynb'), 'utf8'));
  assert.equal(present(twice[0], 'twice[0]').fix, 'new-ids');
  const broken = findingsOf(readFileSync(join(TESTS, 'invalid/not-json.ipynb'), 'utf8'));
  assert.match(present(broken[0], 'broken[0]').message, /^The notebook cannot be read: /);
  assert.equal(present(broken[0], 'broken[0]').line, 4);
});

test('a new notebook, as a person and as the agent add one, is of nbformat 4.5 and has nothing wrong', () => {
  assert.deepEqual(findingsOf(newExampleFile()), []);
  assert.deepEqual(findingsOf(newEmptyFile()), []);
  assert.ok(newEmptyFile().includes('"cells": []'));
});

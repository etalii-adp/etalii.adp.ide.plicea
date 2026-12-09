/* What Copy puts on the clipboard (etalii.adp spec 111, contracts/prompt-queue-file.md, section 5). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { copiedText, readQueue } from '../client/tools-queue';
import { EXAMPLE } from './queue-example';

test('one entry is its prompt as it is, and nothing else', () => {
  assert.equal(copiedText(readQueue(EXAMPLE), [1]), 'Describe the new outage map in the README.');
});

test('several entries are the preamble and each prompt under its number and type', () => {
  assert.equal(
    copiedText(readQueue(EXAMPLE), [2, 1]),
    `Work on these one after another; open one pull request for each.

## 1. Docs

Describe the new outage map in the README.

## 2. Feature

Add a filter to the outage map:

- by region
- by severity

\`\`\`ts
filter({ region: 'North' })
\`\`\`
`,
  );
});

test('an entry without a type has its number alone, and one without a prompt takes no number', () => {
  const queue = readQueue('## Prompts\n- [ ] **Empty**\n- [ ] **A**\n  a\n- [ ]\n  b\n');
  assert.equal(copiedText(queue, [0, 1, 2]), '## 1. A\n\na\n\n## 2.\n\nb\n');
});

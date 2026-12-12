/* A queue nobody entered is a queue by its ending (etalii.adp spec 111, FR-001, FR-004): of the kinds whose ending a
   file has, the longest ending decides, so `.prompts.md` is a queue, `.prompt.md` a prompt and `.md` a Markdown
   document, with nothing shared that knows of a queue. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { kindByEnding, type KindOnDisk } from '../../../../core/disk/level';
import { kinds as kindsOf } from '../../../../core/service/backends/common/catalogue/kinds';

const CATALOGUE = kindsOf() as unknown as KindOnDisk[];
const TAKES = ['adp/ai-prompt-queue', 'adp/ai-prompt', 'adp/document-markdown'];

test('a .prompts.md is a prompt queue, a .prompt.md a prompt and a .md a Markdown document', () => {
  const kinds = ['a.prompts.md', 'b.prompt.md', 'c.md'].map(file => kindByEnding(file, CATALOGUE, TAKES)?.type);
  assert.deepEqual(kinds, ['adp/ai-prompt-queue@0.0.1', 'adp/ai-prompt@0.0.1', 'adp/document-markdown@0.0.1']);
});

test('a level that does not take queues leaves a .prompts.md to the next ending that fits', () => {
  assert.equal(
    kindByEnding('a.prompts.md', CATALOGUE, ['adp/ai-prompt', 'adp/document-markdown'])?.type,
    'adp/document-markdown@0.0.1',
  );
});

/* What a guest looks at that is no part of a document (Peter, 2026-12-24): the history of a repository, which the host's
   program reads, and the PDF file a document names, both asked of the host's page and answered by it in parts. A guest
   changes nothing by asking, and is answered nothing a tool or a document does not let guests look at. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { shared } from './collaborate-shared';
import { realUntil as until } from '../../../../../../test/support/for-tools';

test('a guest looks at the history of the repository, and is answered no call that is not only looked at', async () => {
  const at = await shared('smart-charging-strategy', '', async real => {
    const own = await real.onDisk('.adp');
    await real.typed('.adp', own.replace(/^accepts:/m, 'tools: [adp/code-git-history]\naccepts:'));
  });
  const root = at.project.solution.root;
  await until('the tools at the guest', () => !!root.tools?.length);
  const course = await at.project.tools.call<{ commits: unknown }>(root.id, 'history', {});
  const own = await at.real.project.tools.call(at.real.project.solution.root.id, 'history', {});
  assert.deepEqual(course, own);
  await assert.rejects(at.project.tools.call(root.id, 'summary', {}), /only the host can do that/);
});

test('a guest reads the PDF file a shared document names, and no other file', async () => {
  const at = await shared('atlas-platform', 'documentation');
  const policy = await at.item('Data quality policy');
  const bytes = await at.project.content.beside(policy, 'data-quality-policy.pdf');
  const own = await readFile(join(at.real.clone.folder, 'documentation', 'data-quality-policy.pdf'));
  assert.ok(Buffer.from(bytes).equals(own));
  await assert.rejects(at.project.content.beside(policy, '../.adp'), /does not share that file/);
  /* one that is too large is refused in words the page shows */
  await writeFile(
    join(at.real.clone.folder, 'documentation', 'data-quality-policy.pdf'),
    Buffer.alloc(9 * 1024 * 1024),
  );
  await assert.rejects(at.project.content.beside(policy, 'data-quality-policy.pdf'), /larger than 8 MB/);
});

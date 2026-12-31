/* What the agent reads of a component (etalii.adp spec 124, FR-019, contracts/agent.md): the last check of its types,
   once one that is under way ended, with no more findings than it asks for. */
// tag: real git
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { callTools } from '../../../../../core/service/workspace/agent/calls';
import { wrongArgs } from '../../../../../core/service/workspace/agent/tools';
import type { ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import { present } from '../../../../../core/platform/present';
import { adp, commit, tempFolder, write } from '../../../../../../test/unit/on-disk';
import { openedAt } from './component';
import { standIn } from '../../../../../../test/support/stand-in';

async function badge(files: Record<string, string>) {
  const folder = join(await tempFolder('agent'), 'shop');
  await write(folder, {
    '.adp': adp('root0000', 'Shop', 'structure-solution', ['id: badge000, folder: badge']),
    '.gitignore': '.user.adp\n',
    '.gitattributes': '.adp text eol=lf merge=union\n',
    'badge/.adp': adp('badge000', 'Badge', 'component-typescript', []),
    ...files,
  });
  commit(folder);
  const shown = await openedAt(folder);
  const item = await shown.at('badge');
  await shown.ended(item);
  const { opened } = shown;
  const tools = callTools(opened.disk, node =>
    Promise.resolve(standIn<ToolServiceHost>({ checked: (ms: number) => opened.checks.checked(node.id, ms) })),
  );
  const check = present(
    tools.find(one => one.name === 'typescript_component_check'),
    'the check',
  );
  return { ...shown, item, check, ask: async (args = {}) => (await check.run({ item: item.id, ...args })).said };
}

test('it is told each error with its place, and waits for a check that is under way', async () => {
  const { ask, typed, item, changed, opened } = await badge({
    'badge/src/index.ts': 'export const label: string = "one";\n',
  });
  assert.equal(await ask(), 'Checked by TypeScript 6.0.3: 0 errors, 0 warnings.');
  await typed('badge/src/index.ts', () => 'export const label: string = 1;\nexport const other: number = "2";\n');
  assert.deepEqual((await ask()).split('\n'), [
    'Checked by TypeScript 6.0.3: 2 errors, 0 warnings.',
    "- src/index.ts:1:14 error TS2322: Type 'number' is not assignable to type 'string'.",
    "- src/index.ts:2:14 error TS2322: Type 'string' is not assignable to type 'number'.",
  ]);
  assert.match(await ask({ most: 1 }), /:1:14 [^\n]*\n1 more are not listed\.$/);
  opened.checks.checkAgain(item.id);
  assert.match((await opened.checks.checked(item.id, 0))?.state ?? '', /waiting/);
  opened.disk.useToolSettings({ 'toolSettings.component-typescript.check': 'false' });
  await changed();
  assert.match(await ask(), /^The types are not checked: "Check types"/);
});

test('it is told that there is nothing to check yet, and which packages have no types', async () => {
  const bare = await badge({ 'badge/tsconfig.json': '{ "include": ["src"] }\n' });
  assert.match(await bare.ask(), /no TypeScript file/);
  const { ask } = await badge({ 'badge/src/index.ts': "import { z } from 'zod';\nexport const shape = z.string();\n" });
  assert.match(
    await ask(),
    /0 errors, 1 warning\.\nNo types were found for zod: what the code uses of it is not checked\./,
  );
});

test('it takes a whole number from 1 to 200, and only reads', async () => {
  const { check, item } = await badge({});
  for (const most of [0, 201, 1.5, '5']) {
    assert.ok(wrongArgs(check.parameters, { item: item.id, most }), String(most));
  }
  assert.equal(wrongArgs(check.parameters, { item: item.id, most: 200 }), undefined);
  assert.deepEqual([check.effect, check.title], [{ does: 'reads' }, 'Check the types']);
});

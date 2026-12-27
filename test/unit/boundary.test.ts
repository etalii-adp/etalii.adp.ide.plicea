/* The boundary of the tools (etalii.adp spec 116): a tool that is not a system tool imports nothing of the core but the
   contract modules, uses no file, process or network of its own, and the list of crossings that are still there only
   shrinks. */
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-expect-error the checks are a script of the build, without types of their own
import { coreReachesIn, crossingsIn } from '../../scripts/checks.mjs';

const crossings = (texts: Record<string, string>, allowed: object = {}): string[] =>
  crossingsIn(texts, allowed) as string[];
const TOOL = 'src/tools/adp-users/a-tool/service/service.ts';

test('a tool that imports the core is refused, and told the face that offers it', () => {
  const refused = crossings({ [TOOL]: "import type { DocumentIdentity } from '../../../../core/disk/identity';\n" });
  assert.equal(refused.length, 1);
  assert.match(
    present(refused[0], 'refused[0]'),
    /imports src\/core\/disk\/identity of the core; it reaches it through ide-hierarchy/,
  );
  assert.match(
    present(
      crossings({ [TOOL]: "import type { Sharing } from '../../../../core/storage/collaborate/forms';\n" })[0],
      'the one asked of crossings',
    ),
    /through ide-collaboration/,
  );
});

test('the contract modules, the system tools and the tools of another tool are not crossings', () => {
  assert.deepEqual(
    crossings({
      [TOOL]: [
        "import { ignored } from '../../../../core/log';",
        "import type { GitCommit } from '../../../../core/storage/gen/adp/storage/v1/git_pb';",
        "import { ico } from '../../../../core/client/common/tool/kit';",
        "import { tool } from '../../other/tool';",
      ].join('\n'),
      'src/tools/ide/ide-git/client/part.ts': "import { git } from '../../../../core/git/port';\n",
    }),
    [],
  );
});

test('a tool that reaches files, processes or the network itself is refused, but its own fetch is not the network', () => {
  for (const text of [
    "import { readFile } from 'node:fs/promises';\n",
    "import { spawn } from 'node:child_process';\n",
    'const answer = await fetch(address);\n',
    'const socket = new WebSocket(address);\n',
  ]) {
    assert.equal(crossings({ [TOOL]: text }).length, 1, text);
  }
  assert.deepEqual(
    crossings({ [TOOL]: "import { fetch } from '../../../../core/git/program/update';\nawait fetch(root);\n" }).filter(
      found => found.includes('network'),
    ),
    [],
  );
});

test('a crossing listed in checks.boundary.json is let through, and one that no longer crosses must go', () => {
  const pair = `${TOOL} -> src/core/disk/identity`;
  const text = "import type { DocumentIdentity } from '../../../../core/disk/identity';\n";
  assert.deepEqual(crossings({ [TOOL]: text }, { one: { imports: [pair] } }), []);
  assert.deepEqual(crossings({ [TOOL]: '' }, { one: { imports: [pair] } }), [
    `checks.boundary.json: ${pair} no longer crosses; take it off the list`,
  ]);
});

const reaches = (texts: Record<string, string>, allowed: object = {}): string[] =>
  coreReachesIn(texts, allowed) as string[];
const CORE = 'src/core/client/common/explorer.ts';

test('the core that imports a tool is refused, but the contracts of the tools are not a tool', () => {
  const refused = reaches({ [CORE]: "import { ico } from '../../../tools/ide/ide-symbols/client/public';\n" });
  assert.equal(refused.length, 1);
  assert.match(
    present(refused[0], 'refused[0]'),
    /the core imports src\/tools\/ide\/ide-symbols\/client\/public, of a tool/,
  );
  assert.deepEqual(
    reaches({
      [CORE]: [
        "import type { ToolHost } from '../../../tools/tool';",
        "import type { ToolClient } from '../../platform/client/statement';",
      ].join('\n'),
    }),
    [],
  );
});

test('an entry point listed as a composition root may hand the core a tool, and one that no longer does must go', () => {
  const root = 'src/core/client/given/symbols.ts';
  const pair = `${root} -> src/tools/ide/ide-symbols/client/public`;
  const text = "import { ico } from '../../../tools/ide/ide-symbols/client/public';\n";
  assert.deepEqual(reaches({ [root]: text }, { 'composition-root': { imports: [pair] } }), []);
  assert.deepEqual(reaches({ [root]: '' }, { 'composition-root': { imports: [pair] } }), [
    `checks.boundary.json: ${pair} no longer goes into a tool; take it off the list`,
  ]);
});

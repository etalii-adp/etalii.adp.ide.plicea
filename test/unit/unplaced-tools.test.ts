/* A tool without a kind cannot be placed in the hierarchy (etalii.adp spec 113, FR-007 to FR-009): the catalogue, the
   New Project wizard, the starters and the accepted tools of a new container never offer it, and an item that names
   it as its kind is refused as one of a kind no tool knows. The tools are those of the base set (src/tools/base/ and src/tools/ide/),
   found by their folders, so that this test names none of them. */
import '../support/with-test-tools';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import { allTools } from '../../src/core/loader/set';
import type { ToolShared } from '../../src/core/platform/kind';
import { defaultAccepts, kinds } from '../../src/core/service/common/catalogue/kinds';
import { areas, recipes } from '../../src/core/service/common/catalogue/wizard';
import { kindError } from '../../src/core/disk/errors';
// @ts-expect-error the checks are a script of the build, without types of their own
import { toolNames } from '../../scripts/checks.mjs';
import { versionOf } from '../../scripts/tool-needs.mjs';

/* the base set's folders: its own, and the IDE's system tools, which it gathers too */
const BASE = ['src/tools/base', 'src/tools/ide'];
const HOME = new Map(
  BASE.flatMap(set =>
    readdirSync(set, { withFileTypes: true })
      .filter(one => one.isDirectory() && one.name !== 'library-designers' && !one.name.startsWith('_'))
      .map(one => [one.name, set] as const),
  ),
);
const UNPLACED = [...HOME.keys()];

test('the base set has tools, and none of them has a kind', async () => {
  assert.ok(UNPLACED.length > 0, 'the base set has no tools');
  for (const folder of UNPLACED) {
    const { tool } = (await import(
      `../../${HOME.get(folder)}/${folder}/${versionOf(`${HOME.get(folder)}/${folder}`)}/tool.ts`
    )) as { tool: ToolShared };
    assert.equal(tool.kind, undefined, `${folder} has a kind, so it could be placed in the hierarchy`);
  }
});

test('no tool without a kind is offered as something to add', () => {
  const offered = new Set([
    ...allTools().flatMap(set => set.kinds.map(kind => kind.name)),
    ...allTools().flatMap(set => set.offered.map(kind => kind.name)),
    ...allTools().flatMap(set => Object.keys(set.starters)),
    ...kinds().map(kind => kind.name ?? ''),
    ...defaultAccepts(),
  ]);
  const wizard = JSON.stringify([recipes(), areas()]);
  for (const folder of UNPLACED) {
    assert.ok(!offered.has(folder), `${folder} is offered as a kind of item`);
    assert.ok(!wizard.includes(`"${folder}"`), `the New Project wizard offers ${folder}`);
  }
});

test('an item that names a tool without a kind as its kind is refused as a kind no tool knows', () => {
  const known = kinds().map(kind => kind.type ?? '');
  for (const folder of UNPLACED) {
    const refused = kindError(`adp/${folder}@0.0.1`, known, 'project.adp');
    assert.equal(refused?.code, 'unknown-kind');
    assert.equal(refused?.message, `No tool here knows the kind adp/${folder}.`);
  }
});

test("the code that is no one tool's names no tool without a kind either, but a system tool (checks.mjs)", async () => {
  const named = new Set(((await toolNames()) as readonly { folder: string }[]).map(one => one.folder));
  /* a system tool (src/core/loader/system.ts) is no tool that can be taken away, so the code may name it */
  for (const folder of UNPLACED) {
    const { tool } = (await import(
      `../../${HOME.get(folder)}/${folder}/${versionOf(`${HOME.get(folder)}/${folder}`)}/tool.ts`
    )) as { tool: ToolShared };
    assert.equal(
      named.has(folder),
      !tool.system,
      `checks.mjs ${tool.system ? 'holds' : 'does not hold'} the name ${folder}`,
    );
  }
});

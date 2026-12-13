/* The build ships the user portal's tools as packages at the version Plicea comes with, with an index of what the
   catalogue shows of each before its code is loaded (etalii.adp spec 116, part I, T041). */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { writeToolIndex } from '../../scripts/tool-index.mjs';
import { COMES_WITH, importsMissing, packageRefused, type ToolPackage } from '../../src/tools/loaded';
import { MODULES as SERVICE_MODULES } from '../../src/tools/_service/tools-modules.generated';
import { userTools } from '../../src/tools/set';
import { GIVEN } from '../../src/core/service/workspace/tools-given';

test('every tool of the user portal is a package at the version Plicea comes with, and the index says it', async () => {
  const out = await mkdtemp(join(tmpdir(), 'plicea-tool-index-'));
  try {
    const { tools } = await writeToolIndex(resolve('.'), out, { plicea: 'test' });
    void GIVEN;
    const kinds = userTools().kinds.filter(kind => !kind.system && kind.tool);
    /* each kind of the user portal with a tool of its own is there once, by its type */
    assert.deepEqual(new Set(tools.map(one => one.type)).size, tools.length);
    for (const kind of kinds)
      assert.ok(
        tools.some(one => one.type === `adp/${kind.name}` && one.label === kind.label && one.icon === kind.icon),
        kind.name,
      );
    for (const one of tools) {
      assert.equal(one.version, COMES_WITH);
      const said = JSON.parse(await readFile(join(out, one.package, 'tool.json'), 'utf8')) as ToolPackage;
      assert.equal(packageRefused(said), '', one.tool);
      assert.equal(said.tool, one.tool);
      assert.deepEqual(importsMissing(said.imports?.service, SERVICE_MODULES), [], one.tool);
      if (one.settingsSchema) assert.ok(existsSync(join(out, one.settingsSchema)), one.tool);
    }
    assert.ok(existsSync(join(out, 'index.json')));
  } finally {
    await rm(out, { recursive: true, force: true });
  }
});

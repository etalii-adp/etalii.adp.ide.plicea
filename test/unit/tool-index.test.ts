/* The build ships the user portal's tools as packages at the version Plicea comes with, with an index of what the
   catalogue shows of each before its code is loaded (etalii.adp spec 116, part I, T041). */
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { writeToolIndex } from '../../scripts/tool-index.mjs';
import { COMES_WITH, packageRefused, type ToolPackage } from '../../src/core/loader/package-said';
import { faceOwner, importsMissing } from '../../src/core/loader/loaded';
import { MODULES as SERVICE_MODULES } from 'plicea:lent/service';
import { userTools } from '../../src/core/loader/set';
import { GIVEN, USER_STATEMENTS } from '../../src/core/service/workspace/tools/tools-given';
import { packagedTools } from '../../src/core/service/workspace/tools/tools-packaged';
import { PACKAGES } from '../../src/core/loader/packaged';

test('every tool of the user portal is a package at the version Plicea comes with, and the index says it', async () => {
  const out = await mkdtemp(join(tmpdir(), 'plicea-tool-index-'));
  try {
    const { tools } = await writeToolIndex(resolve('.'), out, { plicea: 'test' });
    void GIVEN;
    const kinds = userTools().kinds.filter(kind => !kind.system && kind.tool);
    /* each kind of the user portal with a tool of its own is there once, by its type */
    const typed = tools.flatMap(one => (one.type ? [one.type] : []));
    assert.equal(new Set(typed).size, typed.length);
    for (const kind of kinds) {
      assert.ok(
        tools.some(one => one.type === `adp/${kind.name}` && one.label === kind.label && one.icon === kind.icon),
        kind.name,
      );
    }
    for (const one of tools) {
      assert.equal(one.version, COMES_WITH);
      const said = JSON.parse(await readFile(join(out, one.package, 'tool.json'), 'utf8')) as ToolPackage;
      assert.equal(packageRefused(said), '', one.tool);
      assert.equal(said.tool, one.tool);
      /* what Plicea lends; the public faces of other tools come from their packages (lendFaces) */
      const lent = Object.entries(said.imports?.service ?? {}).filter(([name]) => !faceOwner(name));
      assert.deepEqual(importsMissing(Object.fromEntries(lent), SERVICE_MODULES), [], one.tool);
      /* the online version runs the same service side in a worker of the browser, which knows no module of Node */
      const service = join(out, one.package, 'service.js');
      if (existsSync(service)) {
        assert.doesNotMatch(await readFile(service, 'utf8'), /^import\b[^;\n]*?["'](?:node:)?module["'];?$/m, one.tool);
      }
      if (one.settingsSchema) {
        assert.ok(existsSync(join(out, one.settingsSchema)), one.tool);
      }
    }
    assert.ok(existsSync(join(out, 'index.json')));
  } finally {
    await rm(out, { recursive: true, force: true });
  }
});

test('the program that takes the tools of every set from their packages has the sets their folders make', async () => {
  const out = await mkdtemp(join(tmpdir(), 'plicea-tool-packaged-'));
  try {
    await writeToolIndex(resolve('.'), join(out, PACKAGES), { plicea: 'test' });
    const { tools, statements } = await packagedTools(
      async path => import(`data:text/javascript;base64,${readFileSync(join(out, PACKAGES, path)).toString('base64')}`),
      'local',
    );
    const names = (kinds: ReadonlyArray<{ name: string }>) => kinds.map(kind => kind.name);
    const keys = (record: object | undefined) => Object.keys(record ?? {}).sort();
    for (const which of ['user', 'admin', 'base'] as const) {
      const packaged = present(tools[which], 'tools[which]');
      const bundled = present(GIVEN[which], 'GIVEN[which]');
      assert.deepEqual(names(packaged.kinds), names(bundled.kinds), which);
      assert.deepEqual(names(packaged.offered), names(bundled.offered), which);
      assert.equal(packaged.wizard.length, bundled.wizard.length, which);
      assert.equal(packaged.unnamed, bundled.unnamed, which);
      for (const field of ['starters', 'forms', 'folders', 'reads', 'insides', 'agents', 'checks', 'items'] as const) {
        assert.deepEqual(keys(packaged[field]), keys(bundled[field]), `${which} ${field}`);
      }
      assert.equal(packaged.collaborate.length, bundled.collaborate.length, which);
      assert.equal(packaged.settingsSchemas?.length, bundled.settingsSchemas?.length, which);
    }
    assert.deepEqual(keys(tools.readers), keys(GIVEN.readers));
    assert.deepEqual(keys(statements.named), keys(USER_STATEMENTS.named));
    assert.equal(statements.served.length, USER_STATEMENTS.served.length);
  } finally {
    await rm(out, { recursive: true, force: true });
  }
});

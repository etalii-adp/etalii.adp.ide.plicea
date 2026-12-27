/* A version of a tool says what its code takes of what Plicea lends (tool.json "imports"), and a version whose code
   takes what this Plicea does not lend is refused before its code runs (etalii.adp spec 116, part H, T036-T040). */
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { packageTool, takenIn } from '../../scripts/tool-package.mjs';
import { importsMissing, importsRefused } from '../../src/core/loader/loaded';
import { packageRefused, type ToolPackage } from '../../src/core/loader/package-said';
import { PACKAGE_INDEX, packagedSet, type PackageIndex } from '../../src/core/loader/packaged';
import { MODULES as SERVICE_MODULES } from 'plicea:lent/service';
import { drop } from '../../src/core/platform/drop';

test('what bundled code takes of lent modules is read by name, a module taken whole as *', () => {
  const code = [
    'import { a, b as c } from "src/core/x";',
    'import {\n  d,\n  e\n} from "src/core/x";',
    'import f, { g } from "preact";',
    'import * as h from "src/core/y";',
    'import "side-effect";',
  ].join('\n');
  assert.deepEqual(takenIn(code), {
    preact: ['default', 'g'],
    'side-effect': [],
    'src/core/x': ['a', 'b', 'd', 'e'],
    'src/core/y': ['*'],
  });
});

test('nothing is missing where every module and name is lent; a module or a name that is not is said', () => {
  const lent = { 'src/core/x': { a: 1, b: 2 }, preact: { h: () => null } };
  assert.deepEqual(importsMissing({ 'src/core/x': ['a', 'b'], preact: ['*'] }, lent), []);
  assert.deepEqual(importsMissing(undefined, lent), []);
  assert.deepEqual(importsMissing({ 'src/core/x': ['a', 'gone'], 'src/core/z': ['q'] }, lent), [
    'src/core/x#gone',
    'src/core/z',
  ]);
  assert.match(importsRefused({ 'src/core/z': ['q'] }, lent), /src\/core\/z.*does not lend/);
  assert.equal(importsRefused({ 'src/core/x': ['a'] }, lent), '');
});

test('a package says its imports as lists of names by side, or is refused', () => {
  const base = { tool: 'knowledge-mind-map', version: '0.2.0', plicea: 'dev' };
  assert.equal(packageRefused({ ...base, imports: { service: { 'src/core/x': ['a'] } } }), '');
  assert.match(packageRefused({ ...base, imports: [] }), /"imports"/);
  assert.match(packageRefused({ ...base, imports: { page: {} } }), /no side/);
  assert.match(packageRefused({ ...base, imports: { client: { x: 'a' } } }), /no list of names/);
});

test('a package of a tool says what each side takes, and the service of this Plicea lends all of it', async () => {
  const out = await mkdtemp(join(tmpdir(), 'plicea-package-'));
  try {
    const into = await packageTool(join('src', 'tools', 'adp-users', 'knowledge-mind-map'), '0.2.0', out);
    const said = JSON.parse(await readFile(join(into, 'tool.json'), 'utf8')) as ToolPackage;
    assert.equal(packageRefused(said), '');
    assert.ok(Object.keys(said.imports?.client ?? {}).includes('src/core/client/common/tool/kit'));
    assert.ok(Object.keys(said.imports?.service ?? {}).length > 0);
    assert.deepEqual(importsMissing(said.imports?.service, SERVICE_MODULES), []);
    /* a Plicea that lends less refuses it before its code runs */
    const fewer = { ...SERVICE_MODULES };
    drop(
      fewer as Record<string, object>,
      present(
        Object.keys(present(present(said.imports, 'said.imports').service, 'said.imports.service'))[0],
        'Object.keys(said.imports.service)[0]',
      ),
    );
    assert.notEqual(importsRefused(said.imports?.service, fewer), '');
  } finally {
    await rm(out, { recursive: true, force: true });
  }
});

test('a lent package the code imports only when asked for gives its names from the chunk the build makes of it', async () => {
  const out = await mkdtemp(join(tmpdir(), 'plicea-package-'));
  try {
    const into = await packageTool(join('src', 'tools', 'libraries', 'library-graph-query'), '0.2.0', out);
    const said = JSON.parse(await readFile(join(into, 'tool.json'), 'utf8')) as ToolPackage;
    const texts = await Promise.all((said.chunks ?? []).map(chunk => readFile(join(into, chunk), 'utf8')));
    const lark = texts.find(text => text.includes('"@etalii/lark"'));
    assert.ok(lark, 'a chunk lends @etalii/lark');
    assert.match(lark, /export\s*\{[^}]*\bLark\b/, 'the chunk exports Lark by its name, not only a default');
  } finally {
    await rm(out, { recursive: true, force: true });
  }
});

test('a tool that lacks a tool it cannot run without is said before the code of any tool runs', async () => {
  const order: string[] = [];
  const index: PackageIndex = {
    tools: [{ tool: 'analysis-map', package: 'analysis-map@0.0.1/', set: 'adp-users' }],
    said: {
      'analysis-map@0.0.1/': {
        tool: 'analysis-map',
        version: '0.0.1',
        plicea: 'dev',
        service: 'service.js',
        needs: [{ tool: 'data-gis-geojson', range: '>=0.0.1 <1.0.0' }],
      },
    },
    schemas: {},
  };
  await assert.rejects(
    packagedSet(
      path => {
        if (path === PACKAGE_INDEX) {
          return Promise.resolve({ default: index });
        }
        order.push(`code: ${path}`);
        return Promise.reject(new Error('its code does not run without what it needs'));
      },
      { lacking: words => order.push(`said: ${words}`) },
    ),
  );
  assert.deepEqual(order, [
    'said: analysis-map 0.0.1 needs data-gis-geojson >=0.0.1 <1.0.0, and there is no data-gis-geojson.',
    'code: analysis-map@0.0.1/service.js',
  ]);
});

/* Versions of tools from the places they are found in (src/core/loader/loaded.ts, tool-loading.ts): how versions are
   compared and chosen, what a package and a place may be, and a project that runs a version of a folder and one of a
   git repository, with its own set while another project keeps the one Plicea comes with. */
// tag: real git
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { packageTool } from '../../scripts/tool-package.mjs';
import { chosenVersion, type ToolVersionThere } from '../../src/core/loader/tool-sets';
import {
  compareVersions,
  fits,
  isPreview,
  needsMissing,
  packageRefused,
  settleNeeds,
} from '../../src/core/loader/package-said';
import type { ToolNeed } from '../../src/core/platform/kind';
import {
  levelledValueRefused,
  notSettableWhy,
  settableAt,
  TOOL_FOLDERS,
  TOOL_REPOSITORIES,
} from '../../src/core/storage/rules';
import { userTools } from '../../src/core/loader/set';
import { GIVEN, USER_STATEMENTS } from '../../src/core/service/workspace/tools/tools-given';
import { ProjectTools } from '../../src/core/service/workspace/tools/tool-loading';

const there = (version: string, location = 'x'): ToolVersionThere => ({
  tool: 'knowledge-mind-map',
  version,
  location,
  preview: isPreview(version),
});

test('versions are ordered as semver orders them, a preview before its release', () => {
  const sorted = ['1.0.0', '0.10.0', '0.2.0', '1.0.0-preview.2', '1.0.0-preview.10', '0.2.0-alpha'].sort(
    compareVersions,
  );
  assert.deepEqual(sorted, ['0.2.0-alpha', '0.2.0', '0.10.0', '1.0.0-preview.2', '1.0.0-preview.10', '1.0.0']);
});

test('Latest is the newest release, Latest preview the newest of all, and a version that is not there is said', () => {
  const all = [there('0.0.1', ''), there('0.2.0'), there('0.3.0-preview.1')];
  assert.equal(chosenVersion('latest', all, 'knowledge-mind-map').version.version, '0.2.0');
  assert.equal(chosenVersion('latest-preview', all, 'knowledge-mind-map').version.version, '0.3.0-preview.1');
  assert.deepEqual(chosenVersion('9.9.9', all, 'knowledge-mind-map'), {
    version: there('0.0.1', ''),
    missing: true,
  });
  /* with nothing found, every choice is the one Plicea comes with */
  assert.equal(chosenVersion('latest-preview', [], 'knowledge-mind-map').version.location, '');
});

test('a package says which tool and version it is, and names files beside it alone', () => {
  assert.equal(
    packageRefused({ tool: 'knowledge-mind-map', version: '0.2.0', plicea: 'dev', client: 'client.js' }),
    '',
  );
  assert.notEqual(packageRefused({ tool: 'Mind Map', version: '0.2.0', plicea: 'dev' }), '');
  assert.notEqual(packageRefused({ tool: 'knowledge-mind-map', version: 'two', plicea: 'dev' }), '');
  assert.notEqual(
    packageRefused({ tool: 'knowledge-mind-map', version: '0.2.0', plicea: 'dev', service: '../x.js' }),
    '',
  );
});

const need = (tool: string, range = '>=0.0.1 <1.0.0', optional = false): ToolNeed => ({
  tool,
  range,
  ...(optional ? { optional: true as const } : {}),
});

test('a version fits a need where it is in its npm semantic version range', () => {
  assert.ok(fits(need('x', '>=0.2.0 <1.0.0'), '0.2.0'));
  assert.ok(fits(need('x', '>=0.2.0 <1.0.0'), '0.9.9'));
  assert.ok(!fits(need('x', '>=0.2.0 <1.0.0'), '1.0.0'));
  assert.ok(!fits(need('x', '>=0.2.0 <1.0.0'), '0.1.9'));
  assert.ok(!fits(need('x', '>=0.2.0 <1.0.0'), '0.2.0-preview.1'));
  /* a preview of a later release fits as that release does */
  assert.ok(fits(need('x', '>=0.2.0 <1.0.0'), '0.3.0-preview.1'));
  /* the shorthands of npm */
  assert.ok(fits(need('x', '^1.2.0'), '1.9.0'));
  assert.ok(!fits(need('x', '^1.2.0'), '2.0.0'));
  assert.ok(fits(need('x', '~1.2.0'), '1.2.5'));
  assert.ok(!fits(need('x', '~1.2.0'), '1.3.0'));
  assert.ok(fits(need('x', '1.x'), '1.4.2'));
  assert.ok(fits(need('x', '1.0.0 - 2.0.0'), '2.0.0'));
  assert.ok(fits(need('x', '<0.5.0 || >=2.0.0'), '2.1.0'));
  assert.ok(!fits(need('x', '<0.5.0 || >=2.0.0'), '1.0.0'));
});

test('a package says what it needs as tools with a range of versions, or says nothing of it', () => {
  const base = { tool: 'knowledge-mind-map', version: '0.2.0', plicea: 'dev' };
  assert.equal(packageRefused({ ...base, needs: [need('ide-shell'), need('collaborate', '^0.0.1 || 0.x', true)] }), '');
  assert.notEqual(packageRefused({ ...base, needs: ['ide-shell'] }), '');
  assert.notEqual(packageRefused({ ...base, needs: [need('ide-shell', '>=1.0.0 <0.1.0')] }), '');
  assert.notEqual(packageRefused({ ...base, needs: [need('ide-shell', 'any')] }), '');
  assert.notEqual(packageRefused({ ...base, needs: [need('ide-shell', '')] }), '');
  /* the former shape, with the lowest version and the first that no longer fits */
  assert.notEqual(packageRefused({ ...base, needs: [{ tool: 'ide-shell', min: '0.0.1', max: '1.0.0' }] }), '');
  assert.notEqual(packageRefused({ ...base, needs: 'ide-shell' }), '');
});

test('a loaded version runs only where what it needs, and what needs it, fits; an optional tool is only said', () => {
  const bundled = {
    'ide-shell': [],
    'knowledge-causal-loop': [need('ide-shell'), need('collaborate', '>=0.0.1 <1.0.0', true)],
    'knowledge-causal-loop-visualization': [need('knowledge-causal-loop', '>=0.0.1 <1.0.0')],
    collaborate: [],
  };
  /* what fits runs */
  const fine = settleNeeds(
    bundled,
    new Map([['knowledge-causal-loop', { version: '0.3.0', needs: bundled['knowledge-causal-loop'] }]]),
  );
  assert.deepEqual([...fine.refused, ...fine.errors, ...fine.warnings], []);
  /* a version that needs a newer shell than there is does not run */
  const newer = settleNeeds(
    bundled,
    new Map([['knowledge-causal-loop', { version: '0.3.0', needs: [need('ide-shell', '>=0.2.0 <1.0.0')] }]]),
  );
  assert.deepEqual([...newer.refused], ['knowledge-causal-loop']);
  assert.match(
    newer.errors.join('\n'),
    /knowledge-causal-loop 0\.3\.0 is not run.*needs ide-shell >=0\.2\.0 <1\.0\.0, and ide-shell 0\.0\.1 runs/,
  );
  /* a version that needs a tool there is none of does not run */
  const missing = settleNeeds(
    bundled,
    new Map([['knowledge-causal-loop', { version: '0.3.0', needs: [need('ide-symbols')] }]]),
  );
  assert.match(missing.errors.join('\n'), /there is no ide-symbols/);
  /* a version that a tool which runs cannot run with does not run either: the visualization needs one below 1.0.0 */
  const breaks = settleNeeds(
    bundled,
    new Map([['knowledge-causal-loop', { version: '1.2.0', needs: bundled['knowledge-causal-loop'] }]]),
  );
  assert.deepEqual([...breaks.refused], ['knowledge-causal-loop']);
  assert.match(
    breaks.errors.join('\n'),
    /knowledge-causal-loop-visualization needs knowledge-causal-loop >=0\.0\.1 <1\.0\.0/,
  );
  /* an optional tool at a version that does not fit leaves the version running, without it, and says so */
  const without = settleNeeds(
    bundled,
    new Map([
      [
        'knowledge-causal-loop',
        { version: '0.3.0', needs: [need('ide-shell'), need('collaborate', '>=0.5.0 <1.0.0', true)] },
      ],
    ]),
  );
  assert.deepEqual([...without.refused, ...without.errors], []);
  assert.match(without.warnings.join('\n'), /knowledge-causal-loop 0\.3\.0 runs without collaborate/);
});

test('what the tools lack of the tools they cannot run without is said, an optional one and one that fits are not', () => {
  const tools = [
    { tool: 'analysis-map', version: '0.0.1', needs: [need('data-gis-geojson'), need('ide-agent', undefined, true)] },
    { tool: 'data-gis-nvg', version: '0.0.1', needs: [need('ide-shell', '>=0.2.0 <1.0.0')] },
    { tool: 'ide-shell', version: '0.0.1' },
  ];
  assert.deepEqual(needsMissing(tools), [
    'analysis-map 0.0.1 needs data-gis-geojson >=0.0.1 <1.0.0, and there is no data-gis-geojson.',
    'data-gis-nvg 0.0.1 needs ide-shell >=0.2.0 <1.0.0, and ide-shell 0.0.1 is here.',
  ]);
  assert.deepEqual(needsMissing([...tools.slice(2), { tool: 'x', version: '0.0.1', needs: [need('ide-shell')] }]), []);
  /* the tools Plicea comes with lack nothing */
  assert.deepEqual(
    needsMissing(
      Object.entries(USER_STATEMENTS.named ?? {}).map(([tool, said]) => ({
        tool,
        version: '0.0.1',
        needs: said.needs,
      })),
    ),
    [],
  );
});

test('every tool Plicea comes with needs what it is given', async () => {
  const { needsGiven } = await import('../../src/core/loader/loaded');
  const named = present(USER_STATEMENTS.named, 'USER_STATEMENTS.named');
  const bundled = Object.fromEntries(Object.entries(named).map(([tool, said]) => [tool, needsGiven(said.needs)]));
  assert.ok(Object.keys(bundled).length > 60);
  const settled = settleNeeds(bundled, new Map());
  assert.deepEqual([...settled.refused, ...settled.errors, ...settled.warnings], []);
  /* and what each says is what its package says */
  assert.deepEqual(
    present(bundled['knowledge-causal-loop-visualization'], 'the one asked of bundled')
      .map(one => one.tool)
      .sort(),
    ['ide-hierarchy', 'ide-problems', 'ide-shell', 'ide-symbols', 'knowledge-causal-loop'],
  );
});

test('the places tools are found in are never set by a project, and the versions never by a person alone', () => {
  for (const key of [TOOL_FOLDERS, TOOL_REPOSITORIES]) {
    assert.equal(settableAt(key, 'project'), false, key);
    assert.notEqual(notSettableWhy(key, 'project'), '', key);
    assert.equal(settableAt(key, 'workspace'), true, key);
  }
  assert.equal(settableAt('toolVersions.knowledge-mind-map', 'user'), false);
  assert.equal(settableAt('toolVersions.knowledge-mind-map', 'project'), true);
  assert.equal(levelledValueRefused(TOOL_FOLDERS, '/home/me/tools\n~/more\nC:\\tools'), '');
  assert.notEqual(levelledValueRefused(TOOL_FOLDERS, 'tools'), '');
  assert.equal(levelledValueRefused(TOOL_REPOSITORIES, 'https://github.com/someone/tools'), '');
  assert.notEqual(levelledValueRefused(TOOL_REPOSITORIES, 'https://name:secret@github.com/someone/tools'), '');
  assert.notEqual(levelledValueRefused(TOOL_REPOSITORIES, 'ssh://github.com/someone/tools'), '');
});

test('a project runs the versions it chose of a folder and of a repository, and another keeps its own', async () => {
  const home = await mkdtemp(join(tmpdir(), 'tool-versions-'));
  try {
    const folders = { data: join(home, 'data'), settings: join(home, 'settings') };
    await mkdir(folders.settings, { recursive: true });
    await mkdir(folders.data, { recursive: true });
    /* a folder with the mind map at 0.2.0, and a repository with the causal loop at 0.3.0-preview.1 */
    const places = join(home, 'packages');
    const mindMap = await packageTool(join('src', 'tools', 'adp-users', 'knowledge-mind-map'), '0.2.0', places);
    const repository = join(home, 'repository');
    await packageTool(join('src', 'tools', 'adp-users', 'knowledge-causal-loop'), '0.3.0-preview.1', repository);
    const git = (...args: string[]) =>
      execFileSync('git', ['-c', 'user.name=A test', '-c', 'user.email=test@example.test', ...args], {
        cwd: repository,
        encoding: 'utf8',
      });
    git('init', '--quiet', '--initial-branch=main');
    git('add', '.');
    git('commit', '--quiet', '-m', 'The causal loop at 0.3.0-preview.1');
    git('tag', 'knowledge-causal-loop@0.3.0-preview.1');
    await writeFile(
      join(folders.settings, 'host-settings.yaml'),
      `toolLocations.folders: ${JSON.stringify(places + '\n' + join(home, 'nowhere'))}\n` +
        `toolLocations.repositories: ${JSON.stringify(pathToFileURL(repository).href)}\n`,
    );
    const chose = join(home, 'chose');
    const other = join(home, 'other');
    await mkdir(chose);
    await mkdir(other);
    await writeFile(
      join(chose, 'adp-settings.yaml'),
      'toolVersions.knowledge-mind-map: "0.2.0"\ntoolVersions.causalloop: latest-preview\ntoolVersions.timeline: "9.9.9"\n',
    );
    /* the other keeps the mind map Plicea comes with; Latest would be the newest release found, 0.2.0, and the causal
       loop's Latest stays the one Plicea comes with, as only a preview of it is found */
    await writeFile(join(other, 'adp-settings.yaml'), 'toolVersions.knowledge-mind-map: "0.0.1"\n');
    const told: string[] = [];
    const tools = new ProjectTools({ folders, tools: GIVEN, statements: USER_STATEMENTS }, id => told.push(id));
    await tools.follow('chose', chose);
    await tools.follow('other', other);
    assert.deepEqual(told, ['chose', 'other']);

    const running = (id: string) =>
      tools
        .versionsOf(id)
        .filter(one => one.loaded && one.location)
        .map(one => `${one.tool}@${one.version}`)
        .sort();
    assert.deepEqual(running('chose'), ['knowledge-causal-loop@0.3.0-preview.1', 'knowledge-mind-map@0.2.0']);
    assert.deepEqual(running('other'), []);
    assert.deepEqual(
      tools
        .versionsOf('other')
        .filter(one => one.tool === 'knowledge-mind-map')
        .map(one => [one.version, one.location]),
      [
        ['0.0.1', ''],
        ['0.2.0', places],
      ],
    );
    /* what went wrong is said: a folder that is not there, and a version that is not found */
    const problems = tools.problemsOf('chose').map(one => one.message);
    assert.ok(
      problems.some(one => one.includes('nowhere')),
      problems.join('\n'),
    );
    assert.ok(
      problems.some(one => one.includes('9.9.9')),
      problems.join('\n'),
    );

    /* a call for a project is answered with its own set: the kind of the loaded version, another object */
    const bundled = userTools().kinds.find(kind => kind.name === 'knowledge-mind-map');
    const own = tools.within('chose', () => userTools().kinds.find(kind => kind.name === 'knowledge-mind-map'));
    const others = tools.within('other', () => userTools().kinds.find(kind => kind.name === 'knowledge-mind-map'));
    assert.equal(others, bundled);
    assert.notEqual(own, bundled);
    assert.deepEqual(own, bundled);
    /* the pages take the code of the loaded versions from the program */
    assert.ok(tools.fileOf(`plicea-tools/${encodeURIComponent('knowledge-mind-map@0.2.0')}/client.js`)?.length);
    assert.equal(tools.fileOf('plicea-tools/knowledge-mind-map%400.2.0/../tool.json'), undefined);
    assert.ok(mindMap);
    /* the package says what the tool needs, as its kind.ts does */
    const said = JSON.parse(await readFile(join(mindMap, 'tool.json'), 'utf8')) as { needs: ToolNeed[] };
    assert.ok(said.needs.some(one => one.tool === 'ide-shell' && !one.optional));
    assert.ok(said.needs.some(one => one.tool === 'collaborate' && one.optional));
    /* and the versions there are say it, to show under the tool's row of Settings > Tools */
    assert.ok(
      tools
        .versionsOf('chose')
        .find(one => one.tool === 'knowledge-mind-map' && one.version === '0.2.0')
        ?.needs.some(one => one.tool === 'ide-shell'),
    );

    /* a version that needs what this Plicea does not have is not run: the one Plicea comes with runs, and Problems
       says why, as an error */
    const later = await packageTool(join('src', 'tools', 'adp-users', 'knowledge-timeline'), '0.4.0', places);
    const laterSaid = JSON.parse(await readFile(join(later, 'tool.json'), 'utf8')) as Record<string, unknown>;
    await writeFile(
      join(later, 'tool.json'),
      JSON.stringify({ ...laterSaid, needs: [{ tool: 'ide-shell', range: '>=0.2.0 <1.0.0' }] }),
    );
    await writeFile(
      join(other, 'adp-settings.yaml'),
      'toolVersions.knowledge-mind-map: "0.0.1"\ntoolVersions.timeline: "0.4.0"\n',
    );
    /* a program that looks at the places afresh */
    const afresh = new ProjectTools({ folders, tools: GIVEN, statements: USER_STATEMENTS });
    await afresh.follow('other', other);
    assert.deepEqual(
      afresh.versionsOf('other').filter(one => one.loaded && one.location),
      [],
    );
    /* refused before its code runs, as ide-shell is a system tool and no project runs another version of it */
    const refused = afresh.problemsOf('other').find(one => one.message.includes('knowledge-timeline 0.4.0'));
    assert.ok(refused?.error, JSON.stringify(afresh.problemsOf('other')));
    assert.match(refused.message, /needs ide-shell >=0\.2\.0 <1\.0\.0, and ide-shell 0\.0\.1 runs/);

    /* a version whose code takes what this Plicea does not lend is refused before its code runs: Problems says what */
    const scribbles = await packageTool(join('src', 'tools', 'adp-users', 'knowledge-scribbles'), '0.5.0', places);
    const scribblesSaid = JSON.parse(await readFile(join(scribbles, 'tool.json'), 'utf8')) as {
      imports: { service: Record<string, string[]> };
    };
    const [module] = Object.keys(scribblesSaid.imports.service);
    await writeFile(
      join(scribbles, 'tool.json'),
      JSON.stringify({
        ...scribblesSaid,
        imports: { service: { ...scribblesSaid.imports.service, [present(module, 'module')]: ['notLentAnywhere'] } },
      }),
    );
    /* code that would say so were it run */
    await writeFile(join(scribbles, 'service.js'), 'globalThis.scribblesRan = true;\nexport const tool = {};\n');
    await writeFile(
      join(other, 'adp-settings.yaml'),
      'toolVersions.knowledge-mind-map: "0.0.1"\ntoolVersions.scribbles: "0.5.0"\n',
    );
    const taking = new ProjectTools({ folders, tools: GIVEN, statements: USER_STATEMENTS });
    await taking.follow('other', other);
    assert.deepEqual(
      taking.versionsOf('other').filter(one => one.loaded && one.location && one.tool === 'knowledge-scribbles'),
      [],
    );
    const notLent = taking.problemsOf('other').find(one => one.message.includes('knowledge-scribbles 0.5.0'));
    assert.ok(notLent?.error, JSON.stringify(taking.problemsOf('other')));
    assert.match(notLent.message, /notLentAnywhere.*does not lend/);
    assert.equal((globalThis as Record<string, unknown>).scribblesRan, undefined);
    /* and Settings › Tools says it under the tool's row: the version is there, chosen, and says why it is not run */
    assert.match(
      taking.versionsOf('other').find(one => one.tool === 'knowledge-scribbles' && one.version === '0.5.0')?.refused ??
        '',
      /notLentAnywhere/,
    );
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});

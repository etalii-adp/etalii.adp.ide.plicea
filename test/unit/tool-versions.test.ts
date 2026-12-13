/* Versions of tools from the places they are found in (src/tools/loaded.ts, tool-loading.ts): how versions are
   compared and chosen, what a package and a place may be, and a project that runs a version of a folder and one of a
   git repository, with its own set while another project keeps the one Plicea comes with. */
// tag: real git
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { packageTool } from '../../scripts/tool-package.mjs';
import {
  chosenVersion,
  compareVersions,
  isPreview,
  packageRefused,
  type ToolVersionThere,
} from '../../src/tools/loaded';
import {
  levelledValueRefused,
  notSettableWhy,
  settableAt,
  TOOL_FOLDERS,
  TOOL_REPOSITORIES,
} from '../../src/core/storage/rules';
import { userTools } from '../../src/tools/set';
import { GIVEN, USER_STATEMENTS } from '../../src/core/service/workspace/tools-given';
import { ProjectTools } from '../../src/core/service/workspace/tool-loading';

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

test('the places tools are found in are never set by a project, and the versions never by a person alone', () => {
  for (const key of [TOOL_FOLDERS, TOOL_REPOSITORIES]) {
    assert.equal(settableAt(key, 'project'), false, key);
    assert.notEqual(notSettableWhy(key, 'project'), '', key);
    assert.equal(settableAt(key, 'workspace'), true, key);
  }
  assert.equal(settableAt('toolVersions.mindmap', 'user'), false);
  assert.equal(settableAt('toolVersions.mindmap', 'project'), true);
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
      'toolVersions.mindmap: "0.2.0"\ntoolVersions.causalloop: latest-preview\ntoolVersions.timeline: "9.9.9"\n',
    );
    /* the other keeps the mind map Plicea comes with; Latest would be the newest release found, 0.2.0, and the causal
       loop's Latest stays the one Plicea comes with, as only a preview of it is found */
    await writeFile(join(other, 'adp-settings.yaml'), 'toolVersions.mindmap: "0.0.1"\n');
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
    const problems = tools.problemsOf('chose');
    assert.ok(
      problems.some(one => one.includes('nowhere')),
      problems.join('\n'),
    );
    assert.ok(
      problems.some(one => one.includes('9.9.9')),
      problems.join('\n'),
    );

    /* a call for a project is answered with its own set: the kind of the loaded version, another object */
    const bundled = userTools().kinds.find(kind => kind.name === 'mindmap');
    const own = tools.within('chose', () => userTools().kinds.find(kind => kind.name === 'mindmap'));
    const others = tools.within('other', () => userTools().kinds.find(kind => kind.name === 'mindmap'));
    assert.equal(others, bundled);
    assert.notEqual(own, bundled);
    assert.deepEqual(own, bundled);
    /* the pages take the code of the loaded versions from the program */
    assert.ok(tools.fileOf(`plicea-tools/${encodeURIComponent('knowledge-mind-map@0.2.0')}/client.js`)?.length);
    assert.equal(tools.fileOf('plicea-tools/knowledge-mind-map%400.2.0/../tool.json'), undefined);
    assert.ok(mindMap);
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});

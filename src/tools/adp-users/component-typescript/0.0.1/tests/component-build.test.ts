/* Building a component (etalii.adp spec 124, FR-014 to FR-020): where it can be built and, where not, the one line that
   says why; what the agent is told of the last build; the words over the canvas; and that opening, checking and
   changing a component starts nothing. */
// tag: real git
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { ToolCallIo, ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import { files } from '../../../../ide/ide-io/0.0.1/service/public';
import { processesOf } from '../../../../ide/ide-io/0.0.1/service/processes-of';
import { adp, commit, tempFolder, write } from '../../../../../../test/unit/on-disk';
import { offerToolCalls } from '../../../../../core/service/workspace/tools/tool-io';
import { openedAt } from './component';
import { doneOf } from '../client/parts';
import { calls, type Possible } from '../service/calls/calls';
import { tool } from '../tool';
import { standIn } from '../../../../../../test/support/stand-in';

const BUILT = "require('fs').writeFileSync('built.txt', 'built'); console.log('done');";
const PACKAGE = JSON.stringify({ name: 'badge', scripts: { build: 'node build.cjs' } });

/* a component's service, where it is in a folder; without a folder it is linked at a fixed version */
function hostOf(folder: string | undefined, settings: Record<string, string> = {}, processes = true) {
  const io = standIn<ToolCallIo>({ home: tmpdir(), files, ...processesOf(tool) });
  return standIn<ToolServiceHost>({
    item: 'badge',
    project: folder ?? 'none',
    settingOf: (name: string, key: string) => Promise.resolve(name === 'library-nodejs' ? settings[key] : undefined),
    ...(folder ? { where: { root: folder, file: folder } } : {}),
    offered: { ownComputer: processes, online: !processes, processes, network: processes },
    push: () => undefined,
    checked: () => Promise.resolve(undefined),
    io: () => io,
  });
}
const possible = async (host: ToolServiceHost) => {
  const { install, build } = await calls.possible.run({}, host);
  return [install.why, build.why];
};

test('where a component cannot be built one line says why, and the call refuses with the same line', async () => {
  const folder = await tempFolder('possible');
  const own = 'Building needs Plicea on your own computer';
  assert.deepEqual(await possible(hostOf(folder, {}, false)), [own, own]);
  const fixed = 'It is linked at a fixed version and cannot be changed';
  assert.deepEqual(await possible(hostOf(undefined)), [fixed, fixed]);
  const none = 'A component is built by a package.json of its own';
  assert.deepEqual(await possible(hostOf(folder)), [none, none]);
  await assert.rejects(async () => calls.build.run({}, hostOf(folder)), new RegExp(none));
  await write(folder, { 'package.json': '{ "name": "badge" }' });
  assert.deepEqual(await possible(hostOf(folder)), [undefined, 'Add a script called build to its package.json']);
  await write(folder, { 'package.json': PACKAGE });
  assert.deepEqual(await possible(hostOf(folder)), [undefined, undefined]);
  const lost = 'Node.js was not found';
  assert.deepEqual(await possible(hostOf(folder, { program: join(folder, 'nowhere') })), [lost, lost]);
});

test('the build script of the component runs in its folder, and the agent reads what the last build came to', async () => {
  const folder = await tempFolder('builds');
  await write(folder, { 'package.json': PACKAGE, 'build.cjs': BUILT, 'node_modules/.keep': '' });
  const host = hostOf(folder);
  assert.equal(calls.check.agent?.said(await calls.check.run({}, host), {}).includes('last build'), false);
  const built = await calls.build.run({}, host);
  assert.deepEqual([built.ok, existsSync(join(folder, 'built.txt'))], [true, true]);
  assert.match(calls.check.agent.said(await calls.check.run({}, host), {}), /The last build: the component built\./i);
  assert.deepEqual(
    [calls.build.agent?.family, calls.build.agent?.meta.effect],
    ['typescript_component', { does: 'changes' }],
  );
});

test('a component behind a link is built in the folder the link leads to, unless that is read at a fixed version', async () => {
  const repository = await tempFolder('linked');
  const link = (id: string, name: string, ref: string[]) =>
    adp(id, name, 'structure-link', [], ['link:', '  repository: "."', ...ref, '  root: badge']);
  await write(repository, {
    'shop/.adp': adp('root0000', 'Shop', 'structure-solution', [
      'id: live0000, folder: live',
      'id: kept0000, folder: kept',
    ]),
    'shop/.gitignore': '.user.adp\n',
    'shop/.gitattributes': '.adp text eol=lf merge=union\n',
    'shop/live/.adp': link('live0000', 'Live', []),
    'shop/kept/.adp': link('kept0000', 'Kept', ['  ref: main']),
    'badge/.adp': adp('badge000', 'Badge', 'component-typescript', []),
    'badge/package.json': PACKAGE,
    'badge/build.cjs': BUILT,
    'badge/node_modules/.keep': '',
  });
  commit(repository);
  offerToolCalls({ ownComputer: true, online: false, processes: true, network: true }, () =>
    hostOf(repository).io(tool),
  );
  const { at, project } = await openedAt(join(repository, 'shop'));
  const asked = async (path: string) => project.tools.call<Possible>((await at(path)).id, 'possible', {});
  assert.deepEqual(await asked('live'), { install: {}, build: {} });
  const why = 'It is linked at a fixed version and cannot be changed';
  assert.deepEqual(await asked('kept'), { install: { why }, build: { why } });
  await project.tools.call((await at('live')).id, 'build', {});
  assert.equal(existsSync(join(repository, 'badge/built.txt')), true);
});

test('opening, checking and changing a component installs and builds nothing', async () => {
  const folder = join(await tempFolder('quiet'), 'shop');
  await write(folder, {
    '.adp': adp('root0000', 'Shop', 'structure-solution', ['id: badge000, folder: badge']),
    '.gitignore': '.user.adp\n',
    '.gitattributes': '.adp text eol=lf merge=union\n',
    'badge/.adp': adp('badge000', 'Badge', 'component-typescript', []),
    'badge/package.json': PACKAGE,
    'badge/build.cjs': BUILT,
    'badge/src/index.ts': 'export const one = 1;\n',
  });
  commit(folder);
  const { at, ended, typed } = await openedAt(folder);
  const item = await at('badge');
  await ended(item);
  await typed('badge/src/index.ts', () => 'export const one = 2;\n');
  await ended(item);
  assert.deepEqual(
    [existsSync(join(folder, 'badge/built.txt')), existsSync(join(folder, 'badge/node_modules'))],
    [false, false],
  );
});

test('the words over the canvas say what is done and how the last build went', () => {
  const words = (state: Partial<Parameters<typeof doneOf>[0]>) =>
    doneOf({ doing: null, last: null, built: null, stopped: false, compiler: null, ...state })?.words;
  assert.equal(words({}), undefined);
  assert.equal(words({ doing: 'install' }), 'Installing');
  assert.equal(words({ doing: 'build', last: 'build', built: true }), 'Building');
  assert.equal(words({ last: 'build', built: true }), 'Built');
  assert.equal(words({ last: 'build', built: false }), 'Build failed');
  assert.equal(words({ last: 'build', built: false, stopped: true }), 'Build stopped');
  assert.equal(words({ last: 'install', built: true }), 'Installed');
});

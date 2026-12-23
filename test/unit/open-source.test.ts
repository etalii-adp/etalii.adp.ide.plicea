/* The open-source software Plicea is made of (open-source.mjs), and what the About dialog says of where it runs
   (src/core/client/common/ide/runtime.ts). */
import assert from 'node:assert/strict';
import { relative, resolve } from 'node:path';
import { test } from 'node:test';
import {
  bundledFolders,
  licenseOf,
  packageFolderOf,
  packageIn,
  repositoryPage,
  shippedOfLock,
  textFileOf,
  websiteOf,
  // @ts-expect-error the list is a script of the build, without types of its own
} from '../../scripts/open-source.mjs';
import { dayOf, runtimeOf } from '../../src/core/client/common/ide/runtime';

test('a bundled file belongs to the innermost package it is in, and a file of Plicea to none', () => {
  assert.equal(packageFolderOf('node_modules/preact/dist/preact.module.js'), 'node_modules/preact');
  assert.equal(packageFolderOf('node_modules/@noble/hashes/esm/sha2.js'), 'node_modules/@noble/hashes');
  assert.equal(packageFolderOf('node_modules/a/node_modules/@b/c/index.js'), 'node_modules/a/node_modules/@b/c');
  assert.equal(packageFolderOf('C:\\git\\node_modules\\yaml\\dist\\index.js'), 'C:/git/node_modules/yaml');
  assert.equal(packageFolderOf('src/core/client/ide/main.ts'), null);
});

test('a package is read where node_modules is a link, and esbuild names it with .. in its path', async () => {
  const beside = relative(process.cwd(), resolve('node_modules/preact'));
  const { name, license, text } = await packageIn(`../${resolve('.').split(/[\\/]/).pop()}/${beside}`);
  assert.deepEqual([name, license], ['preact', 'MIT']);
  assert.ok(text, 'the text of its license is not read');
});

test('only what is in an output that is kept counts, and a module shaken out of every output does not', () => {
  const metafile = {
    outputs: {
      'dist/a.js': {
        inputs: { 'node_modules/kept/i.js': { bytesInOutput: 10 }, 'node_modules/shaken/i.js': { bytesInOutput: 0 } },
      },
      'dist/a.js.map': { inputs: { 'node_modules/map/i.js': { bytesInOutput: 10 } } },
      'dist/gone.js': { inputs: { 'node_modules/gone/i.js': { bytesInOutput: 10 } } },
    },
  };
  assert.deepEqual(
    bundledFolders([metafile], (output: string) => output !== 'dist/gone.js'),
    ['node_modules/kept'],
  );
});

test('a license is read in every form a package.json states it', () => {
  assert.equal(licenseOf({ license: 'MIT' }), 'MIT');
  assert.equal(licenseOf({ license: { type: 'BSD-3-Clause' } }), 'BSD-3-Clause');
  assert.equal(licenseOf({ licenses: [{ type: 'MIT' }, 'Apache-2.0'] }), 'MIT OR Apache-2.0');
  assert.equal(licenseOf({}), 'Unknown');
});

test('a package links to its homepage, else to its repository as a page, else to the npm registry', () => {
  assert.equal(repositoryPage('git+https://github.com/a/b.git'), 'https://github.com/a/b');
  assert.equal(repositoryPage({ url: 'git://github.com/a/b.git' }), 'https://github.com/a/b');
  assert.equal(repositoryPage('github:a/b'), 'https://github.com/a/b');
  assert.equal(repositoryPage('a/b'), 'https://github.com/a/b');
  assert.equal(repositoryPage('git@gitlab.com:a/b.git'), 'https://gitlab.com/a/b');
  assert.equal(
    repositoryPage({ url: 'https://github.com/a/b.git', directory: 'packages/c' }),
    'https://github.com/a/b/tree/HEAD/packages/c',
  );
  assert.equal(websiteOf({ name: 'x', homepage: 'https://x.dev', repository: 'a/b' }), 'https://x.dev');
  assert.equal(websiteOf({ name: 'x', repository: 'a/b' }), 'https://github.com/a/b');
  assert.equal(websiteOf({ name: '@s/x' }), 'https://www.npmjs.com/package/@s/x');
  /* plicea.net links only to https: an http homepage gives way to the repository, an http code host is asked at https */
  assert.equal(websiteOf({ name: 'x', homepage: 'http://x.net/proj', repository: 'a/b' }), 'https://github.com/a/b');
  assert.equal(websiteOf({ name: 'x', homepage: 'http://github.com/a/b' }), 'https://github.com/a/b');
  assert.equal(repositoryPage('http://github.com/a/b.git'), 'https://github.com/a/b');
  assert.equal(
    websiteOf({ name: 'x', homepage: 'http://x.net', repository: 'http://x.net/git' }),
    'https://www.npmjs.com/package/x',
  );
});

test('the desktop app carries what its lock file does not mark for development, and Electron', () => {
  const lock = {
    packages: {
      '': { name: 'plicea-desktop' },
      'node_modules/electron': { version: '45.6.1', dev: true, license: 'MIT' },
      'node_modules/electron-builder': { version: '26.18.0', dev: true, license: 'MIT' },
      'node_modules/electron-updater': { version: '6.8.11', license: 'MIT' },
      'node_modules/electron-updater/node_modules/semver': { version: '7.7.4', license: 'ISC' },
    },
  };
  assert.deepEqual(shippedOfLock(lock, ['electron']), [
    { name: 'electron', version: '45.6.1', license: 'MIT' },
    { name: 'electron-updater', version: '6.8.11', license: 'MIT' },
    { name: 'semver', version: '7.7.4', license: 'ISC' },
  ]);
});

test('each license text has a file of its own that a link can name', () => {
  assert.equal(textFileOf({ name: '@noble/hashes', version: '2.5.0' }), '@noble__hashes@2.5.0.txt');
  assert.equal(textFileOf({ name: 'Simple Icons', version: '' }), 'Simple-Icons.txt');
});

test('the About dialog says where Plicea runs, from what the browser says of itself', () => {
  const app =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) plicea-desktop/0.1.3 Chrome/142.0.7444.59 Electron/45.6.1 Safari/537.36';
  assert.equal(runtimeOf(app, true), 'Desktop app on Windows, Electron 45.6.1, Chromium 142.0.7444.59');
  const edge =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36 Edg/142.0.3595.53';
  assert.equal(runtimeOf(edge, false), 'Microsoft Edge 142.0.3595.53 on Windows');
  const safari =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.1 Safari/605.1.15';
  assert.equal(runtimeOf(safari, false), 'Safari 19.1 on macOS');
  assert.equal(
    runtimeOf('Mozilla/5.0 (X11; Linux x86_64; rv:145.0) Gecko/20100101 Firefox/145.0', false),
    'Firefox 145.0 on Linux',
  );
  assert.equal(dayOf('2026-12-07'), '7 December 2026');
});

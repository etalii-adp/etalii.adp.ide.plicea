// tag: real git
/* The git the program runs, and how it is installed where none can be run (git/executable.ts, git/install.ts): the
   places looked at besides the PATH, a path that was set and cannot be run, a git that is too old, the path kept in the
   settings folder, and the parts of installing that read what GitHub and the system say. */
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { chmod, copyFile, readFile, stat, utimes, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  GIT_SETTINGS,
  GIT_VERSIONS,
  gitCommand,
  knownVersion,
  knowVersionsIn,
  lookFor,
  placesOf,
  readGitPath,
  setGitPath,
  useGitPath,
} from '../../src/core/git/program/executable';
import { installerOf, linuxCommand, sha256Of, windowsAsset } from '../../src/core/git/program/install';
import { attachAdmin } from '../../src/core/service/workspace/admin/attach-admin';
import { makeAdmin } from '../../src/core/service/workspace/admin/make-admin';
import type { AdminPortal } from '../../src/core/service/workspace/admin/service';
import { SetUp } from '../../src/core/service/workspace/admin/setup';
import { Wire } from '../../src/core/service/backends/common/wire/client';
import { noFaults, pair } from '../../src/core/service/backends/loopback/pair';
import { Refused } from '../../src/core/storage/backend';
import { Admin } from '../../src/core/storage/gen/adp/storage/v1/admin_pb';
import { newShortGuid } from '../../src/core/storage/ids';
import { tempFolder } from './on-disk';
import { clock, CODE, PASSWORD, PATIENT } from './program';

test('Git for Windows is looked for where its installer puts it, for every user and for one', () => {
  const places = placesOf('win32', {
    ProgramFiles: 'C:\\Program Files',
    'ProgramFiles(x86)': 'C:\\Program Files (x86)',
    ProgramW6432: 'C:\\Program Files',
    LOCALAPPDATA: 'C:\\Users\\a\\AppData\\Local',
  });
  assert.deepEqual(places, [
    'C:\\Program Files\\Git\\cmd\\git.exe',
    'C:\\Program Files (x86)\\Git\\cmd\\git.exe',
    'C:\\Users\\a\\AppData\\Local\\Programs\\Git\\cmd\\git.exe',
  ]);
  assert.ok(placesOf('darwin', {}).includes('/opt/homebrew/bin/git'));
  assert.deepEqual(placesOf('linux', {}), []);
});

test('the git on the PATH is found, with its version', async () => {
  const git = await lookFor('');
  assert.equal(git.problem, '');
  assert.equal(git.found, 'git');
  assert.match(git.version, /^\d+\.\d+/);
});

test('a path that cannot be run, and a git that is too old, are said in words', async () => {
  const folder = await tempFolder('git-executable');
  const missing = await lookFor(join(folder, 'no-git'));
  assert.equal(missing.found, '');
  assert.match(missing.problem, /cannot be run as git/);
  if (process.platform === 'win32') {
    return;
  }
  const old = join(folder, 'old-git');
  await writeFile(old, '#!/bin/sh\necho "git version 2.30.1"\n');
  await chmod(old, 0o755);
  const tooOld = await lookFor(old);
  assert.equal(tooOld.found, old);
  assert.equal(tooOld.version, '2.30.1');
  assert.match(tooOld.problem, /needs git 2\.38 or newer/);
});

test('the path that was set is kept in the settings folder and run from then on', async () => {
  const settings = await tempFolder('git-settings');
  assert.equal(await readGitPath(settings), '');
  const git = (await lookFor('')).found;
  try {
    const kept = await setGitPath(settings, ` ${git} `);
    assert.equal(kept.path, git);
    assert.equal(await readGitPath(settings), git);
    assert.match(await readFile(join(settings, GIT_SETTINGS), 'utf8'), /^# The git Plicea runs/);
    const wrong = await setGitPath(settings, join(settings, 'nothing'));
    assert.match(wrong.problem, /cannot be run as git/);
    assert.equal(gitCommand(), join(settings, 'nothing'));
  } finally {
    await useGitPath('');
  }
  assert.equal(gitCommand(), 'git');
});

test('what a git said of its version is kept for the next start, and asked again once its file changed', async () => {
  const settings = await tempFolder('git-versions');
  const folder = await tempFolder('git-kept');
  /* a program that says one version, and is another file with another version later: node stands in for git where a
     script cannot be run as a program, as on Windows */
  const windows = process.platform === 'win32';
  const file = join(folder, windows ? 'git.exe' : 'git');
  if (windows) {
    await copyFile(process.execPath, file);
  } else {
    await writeFile(file, '#!/bin/sh\necho "git version 2.40.0"\n');
    await chmod(file, 0o755);
  }
  try {
    await knowVersionsIn(settings);
    assert.equal(await knownVersion(file), undefined);
    const asked = await useGitPath(file, true);
    assert.equal(asked.problem, '');
    const kept = await readFile(join(settings, GIT_VERSIONS), 'utf8');

    /* the next start takes what was kept and does not run the file: what was kept is changed here to show it */
    await writeFile(join(settings, GIT_VERSIONS), kept.replace(/version: .*/, 'version: git version 9.8.7'));
    await knowVersionsIn(settings);
    assert.equal((await useGitPath(file, true)).version, '9.8.7');
    /* who asks for it by name, as the administrator's Test, has it run */
    assert.equal((await lookFor(file)).version, asked.version);

    /* another file at the same path is asked again */
    await writeFile(join(settings, GIT_VERSIONS), kept.replace(/version: .*/, 'version: git version 9.8.7'));
    await knowVersionsIn(settings);
    const { mtime } = await stat(file);
    await utimes(file, mtime, new Date(mtime.getTime() + 60_000));
    assert.equal(await knownVersion(file), undefined);
    assert.equal((await useGitPath(file, true)).version, asked.version);

    /* a file that says nothing that can be read is no reason not to start */
    await writeFile(join(settings, GIT_VERSIONS), '- [');
    await knowVersionsIn(settings);
    assert.equal((await useGitPath(file, true)).version, asked.version);
  } finally {
    await knowVersionsIn(await tempFolder('git-versions-after'));
    await useGitPath('');
  }
});

test('the installer of Git for Windows is the one for the processor, checked against its SHA-256', () => {
  const assets = [
    { name: 'Git-2.47.1-32-bit.exe', browser_download_url: 'x32' },
    { name: 'Git-2.47.1-64-bit.exe', browser_download_url: 'x64', digest: `sha256:${'A'.repeat(64)}` },
    { name: 'Git-2.47.1-64-bit.tar.bz2', browser_download_url: 'tar' },
    { name: 'Git-2.47.1-arm64.exe', browser_download_url: 'arm' },
    { name: 'PortableGit-2.47.1-64-bit.7z.exe', browser_download_url: 'portable' },
  ];
  assert.equal(windowsAsset(assets, 'x64')?.browser_download_url, 'x64');
  assert.equal(windowsAsset(assets, 'arm64')?.browser_download_url, 'arm');
  assert.equal(windowsAsset(assets, 'ia32'), undefined);
  assert.equal(
    windowsAsset([{ name: 'Git-2.48.0.windows.2-64-bit.exe', browser_download_url: 'w' }], 'x64')?.browser_download_url,
    'w',
  );
  assert.equal(sha256Of(present(assets[1], 'assets[1]'), ''), 'a'.repeat(64));
  const notes = `Filename | SHA-256\n-- | --\nGit-2.47.1-arm64.exe | ${'b'.repeat(64)}`;
  assert.equal(sha256Of(present(assets[3], 'assets[3]'), notes), 'b'.repeat(64));
  assert.equal(sha256Of(present(assets[0], 'assets[0]'), notes), '');
});

test('git is installed from here on Windows and macOS, and its command is said on Linux', () => {
  assert.equal(installerOf('win32'), 'windows');
  assert.equal(installerOf('darwin'), 'macos');
  assert.equal(installerOf('linux'), '');
  assert.equal(linuxCommand('ID=ubuntu\nID_LIKE=debian\n'), 'sudo apt install git');
  assert.equal(linuxCommand('ID="fedora"\n'), 'sudo dnf install git');
  assert.equal(linuxCommand('ID=opensuse-tumbleweed\nID_LIKE="opensuse suse"\n'), 'sudo zypper install git');
  assert.equal(linuxCommand('ID=alpine\n'), 'sudo apk add git');
  assert.match(linuxCommand(''), /package manager/);
});

/* a window of a browser on the administration portal */
const window = (portal: AdminPortal, token = ''): Wire =>
  new Wire(
    'test',
    () => {
      const [near, far] = pair(noFaults(), () => false);
      attachAdmin(portal, far);
      return near;
    },
    { ...PATIENT, session: () => token },
  );

test('the administrator reads, tests and sets the git of the program; nobody signed in does', async () => {
  const home = await tempFolder('git-admin');
  const folders = { data: join(home, 'data'), settings: join(home, 'settings') };
  const ticking = clock();
  const said: string[] = [];
  const portal = makeAdmin({
    setUp: await SetUp.open(folders, ticking, newShortGuid),
    folders,
    name: 'the computer',
    startCode: CODE,
    clock: ticking,
    userPortal: () => 'http://127.0.0.1:4850/',
    says: text => said.push(text),
  });
  const signed = await window(portal).call(Admin.method.setUp, {
    name: 'admin',
    password: PASSWORD,
    startCode: CODE.text,
    folder: join(home, 'chosen'),
  });
  const wire = window(portal, signed.session);
  try {
    const now = await wire.call(Admin.method.readGit, {});
    assert.equal(now.problem, '');
    assert.match(now.version, /^\d+\.\d+/);
    assert.equal(now.installer, installerOf());
    assert.notEqual(now.installHint, '');

    /* a test keeps nothing; a path that is set is kept, said on the console, and run */
    const wrong = join(home, 'no-git');
    assert.match((await wire.call(Admin.method.testGit, { path: wrong })).problem, /cannot be run as git/);
    assert.equal(await readGitPath(folders.settings), '');
    assert.match((await wire.call(Admin.method.setGitPath, { path: wrong })).problem, /cannot be run as git/);
    assert.equal(await readGitPath(folders.settings), wrong);
    assert.match(said.join(''), /^Git: .*cannot be run as git/m);
    const back = await wire.call(Admin.method.setGitPath, { path: '' });
    assert.equal(back.problem, '');
    assert.equal(gitCommand(), 'git');

    let caught: unknown;
    await window(portal)
      .call(Admin.method.setGitPath, { path: wrong })
      .catch((error: unknown) => (caught = error));
    assert.ok(caught instanceof Refused);
    assert.equal(caught.code, 'signed-out');
  } finally {
    await useGitPath('');
  }
});

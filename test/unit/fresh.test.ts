/* Whether the program that was built is behind what it is built from: what the one action that starts a real workspace
   asks before it starts the program (src/service/run.mjs). */
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
// @ts-expect-error a script of the program's start, without types of its own
import { BUILT_FROM, PROGRAM, stale, WRITTEN } from '../../src/service/fresh.mjs';

const whyStale = (root: string): string => stale(root) as string;
/* a folder of the concept as far as the question goes: files written at moments, in seconds from a start */
function folderOf(files: Record<string, number>): string {
  const root = mkdtempSync(join(tmpdir(), 'adp-fresh-'));
  for (const [path, at] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), '');
    utimesSync(join(root, path), 1_700_000_000 + at, 1_700_000_000 + at);
  }
  return root;
}
const asked = (files: Record<string, number>): string => {
  const root = folderOf(files);
  try {
    return whyStale(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
};

test('a program that is not built has to be built', () => {
  assert.equal(asked({ 'src/core/client/ide/main.ts': 10 }), 'They are not built yet.');
});

test('a program that is as new as everything it is built from is started as it is', () => {
  assert.equal(
    asked({
      'src/core/client/ide/main.ts': 10,
      'src/core/client/login/login.tsx': 20,
      'src/service/main.ts': 30,
      'scripts/build.mjs': 40,
      'package-lock.json': 50,
      [PROGRAM]: 50,
    }),
    '',
  );
});

test('a source that was written after the program, as a pull leaves it, has the program built again, and says which', () => {
  assert.equal(
    asked({ 'src/core/client/ide/main.ts': 10, 'src/core/client/login/login.tsx': 70, [PROGRAM]: 50 }),
    'src/core/client/login/login.tsx changed since they were built.',
  );
  for (const from of BUILT_FROM as string[]) {
    const path = from.includes('.') ? from : `${from}/deep/in/it.ts`;
    assert.equal(asked({ [path]: 51, [PROGRAM]: 50 }), `${path} changed since they were built.`, from);
  }
});

test('what the build writes itself, and what is no source of the program, is no reason to build', () => {
  for (const folder of WRITTEN as string[]) {
    assert.equal(asked({ 'src/core/client/ide/main.ts': 10, [`${folder}data.ts`]: 90, [PROGRAM]: 50 }), '', folder);
  }
  /* the example a person works in, a test, the pages that were built and a note beside them */
  assert.equal(
    asked({
      'src/core/client/ide/main.ts': 10,
      'examples/atlas-platform/.adp': 90,
      'examples/atlas-platform/.user.adp': 91,
      'test/e2e/run.mjs': 92,
      'dist/pages/ide/main.js': 93,
      'README.md': 94,
      [PROGRAM]: 50,
    }),
    '',
  );
});

test('a tool whose folder was taken out of src/tools, which leaves no newer file, has the program built again', () => {
  const root = folderOf({ 'src/tools/adp-users/one/0.0.1/tool.ts': 10, 'src/tools/adp-users/two/0.0.1/tool.ts': 10 });
  try {
    for (const folder of [
      'src/tools',
      'src/tools/adp-users',
      'src/tools/adp-users/one',
      'src/tools/adp-users/one/0.0.1',
      'src/tools/adp-users/two',
      'src/tools/adp-users/two/0.0.1',
    ]) {
      utimesSync(join(root, folder), 1_700_000_010, 1_700_000_010);
    }
    mkdirSync(join(root, 'dist', 'workspace'), { recursive: true });
    writeFileSync(join(root, PROGRAM), '');
    utimesSync(join(root, PROGRAM), 1_700_000_050, 1_700_000_050);
    assert.equal(whyStale(root), '');
    rmSync(join(root, 'src/tools/adp-users/two'), { recursive: true });
    assert.equal(whyStale(root), 'src/tools/adp-users changed since they were built.');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

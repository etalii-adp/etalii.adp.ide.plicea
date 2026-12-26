/* What a line of the console is made of: the colours of its escape codes and the files it names, each read where the
   compilers, test runners and programs Plicea runs write them. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addressIn, piecesOf } from '../client/lines';

const links = (line: string) =>
  piecesOf(line).flatMap(one => (one.link ? [[one.link.path, one.link.line, one.link.column]] : []));

test('the files a line names are found with their line and column', () => {
  const said: Array<[line: string, ...found: unknown[]]> = [
    ['C:\\git\\a\\Grid.cs(12,5): error CS1002: ; expected', ['C:\\git\\a\\Grid.cs', 12, 5]],
    ["src/b.ts(2,3): error TS2304: Cannot find name 'x'.", ['src/b.ts', 2, 3]],
    ['  --> crates/readings/src/lib.rs:41:9', ['crates/readings/src/lib.rs', 41, 9]],
    ['   at Atlas.Grid.Load() in /home/a/Grid.cs:line 7', ['/home/a/Grid.cs', 7, undefined]],
    ['  File "/home/my files/main.py", line 3, in <module>', ['/home/my files/main.py', 3, undefined]],
    ['    at run (file:///home/a/run.mjs:4:11)', ['/home/a/run.mjs', 4, 11]],
    ['    at run (file:///C:/a/run.mjs:4:11)', ['C:/a/run.mjs', 4, 11]],
    ['a.ts:1:2 and b.ts:3', ['a.ts', 1, 2], ['b.ts', 3, undefined]],
  ];
  for (const [line, ...found] of said) {
    assert.deepEqual(links(line), found, line);
    assert.equal(
      piecesOf(line)
        .map(one => one.text)
        .join(''),
      line,
      'nothing of the line is lost',
    );
  }
});
test('what only looks like a file is none', () => {
  for (const line of [
    'Listening on http://localhost:3000',
    'https://example.com:443/a',
    'at 10:30:12',
    'ratio 1.5:2',
  ]) {
    assert.deepEqual(links(line), [], line);
  }
});
test('the colours of a line show, and its other codes do not', () => {
  assert.deepEqual(piecesOf('\u001b[31;1mfailed\u001b[0m a\u001b[2K.ts:3'), [
    { text: 'failed', style: 'con-red con-bold' },
    { text: ' a' },
    { text: '.ts:3' },
  ]);
  assert.deepEqual(piecesOf('10%\r50%\rdone\r'), [{ text: 'done' }]);
});
test('a file opens where it lies in the project, and nowhere outside it', () => {
  const place = { root: '/work/repo', at: 'apps', folder: '/work/repo/grid' };
  assert.equal(addressIn(place, 'src/../a.ts'), 'apps/grid/a.ts');
  assert.equal(addressIn(place, '/work/repo/b.ts'), 'apps/b.ts');
  assert.equal(addressIn(place, '/work/other/b.ts'), undefined);
  assert.equal(addressIn({ root: 'C:\\Git\\a', at: '', folder: 'C:\\Git\\a' }, 'c:\\git\\A\\src\\b.cs'), 'src/b.cs');
  assert.equal(addressIn(undefined, 'a.ts'), undefined);
});

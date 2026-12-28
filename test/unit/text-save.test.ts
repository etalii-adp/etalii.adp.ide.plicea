/* Saving text (FR-018, SC-004; research R9): what is written is the file as it was with the edit in it and nothing
   else. Every line that was not edited keeps the ending it had, a new line gets the ending most lines have, and the
   encoding, the byte order mark and the last line's newline stay as they were. */
import assert from 'node:assert/strict';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import * as text from '../../src/core/service/workspace/files/text';
import { cloneOfExample } from './on-disk';
import { nth } from '../../src/core/platform/present';

const bytesOf = (...parts: Array<string | number[]>): Uint8Array =>
  Buffer.concat(parts.map(part => (typeof part === 'string' ? Buffer.from(part, 'utf8') : Buffer.from(part))));
const utf16 = (written: string, highFirst = false): number[] => {
  const low = Buffer.from(written, 'utf16le');
  return [...(highFirst ? Buffer.from(low).swap16() : low)];
};
/* the text a page is sent of a file */
const shown = (bytes: Uint8Array): string => {
  const read = text.read(bytes);
  assert.ok('text' in read, 'the file is text');
  return read.text;
};
const hex = (bytes: Uint8Array): string => Buffer.from(bytes).toString('hex');
/* a file saved with the text a page has of it: the bytes as text, so that a difference reads */
const saved = (bytes: Uint8Array, written: string): string =>
  Buffer.from(text.saved(bytes, written)).toString('latin1');
const latin = (bytes: Uint8Array): string => Buffer.from(bytes).toString('latin1');

test('a file that is saved as it was shown is the same bytes, whatever its line endings and its encoding', () => {
  const files: Uint8Array[] = [
    bytesOf(''),
    bytesOf('one\n'),
    bytesOf('one'),
    bytesOf('one\ntwo\nthree\n'),
    bytesOf('one\r\ntwo\r\nthree\r\n'),
    bytesOf('one\r\ntwo\r\nthree'),
    /* each line with another ending, and the old ending of a Mac among them */
    bytesOf('one\r\ntwo\nthree\rfour\n\n\r\n'),
    bytesOf('\n'),
    bytesOf('\r\n\r\n'),
    bytesOf([0xef, 0xbb, 0xbf], 'één\r\ntwee\n'),
    bytesOf([0xef, 0xbb, 0xbf]),
    bytesOf([0xff, 0xfe], utf16('wide ✓\r\nsecond\n')),
    bytesOf([0xfe, 0xff], utf16('wide ✓\r\nsecond', true)),
  ];
  for (const file of files) {
    assert.equal(hex(text.saved(file, shown(file))), hex(file), JSON.stringify(latin(file)));
  }
});

test('an edit changes the line it is in: every other line keeps its ending, and a new line gets the ending most have', () => {
  /* a file with Windows endings and one line that has another */
  const mostly = bytesOf('one\r\ntwo\nthree\r\nfour\r\n');
  /* a line changed: it keeps the ending it had, and so does the odd one */
  assert.equal(saved(mostly, 'one\ntwo\nTHREE\nfour\n'), 'one\r\ntwo\nTHREE\r\nfour\r\n');
  assert.equal(saved(mostly, 'one\nTWO\nthree\nfour\n'), 'one\r\nTWO\nthree\r\nfour\r\n');
  /* a line added, at the start, in the middle and at the end: the ending most lines have */
  assert.equal(saved(mostly, 'zero\none\ntwo\nthree\nfour\n'), 'zero\r\none\r\ntwo\nthree\r\nfour\r\n');
  assert.equal(saved(mostly, 'one\ntwo\nnew\nthree\nfour\n'), 'one\r\ntwo\nnew\r\nthree\r\nfour\r\n');
  assert.equal(saved(mostly, 'one\ntwo\nthree\nfour\nfive\n'), 'one\r\ntwo\nthree\r\nfour\r\nfive\r\n');
  /* a line deleted, and the odd one deleted */
  assert.equal(saved(mostly, 'one\ntwo\nfour\n'), 'one\r\ntwo\nfour\r\n');
  assert.equal(saved(mostly, 'one\nthree\nfour\n'), 'one\r\nthree\r\nfour\r\n');
  /* two edits far apart, with the odd line between them untouched */
  assert.equal(saved(mostly, 'ONE\ntwo\nthree\nFOUR\n'), 'ONE\r\ntwo\nthree\r\nFOUR\r\n');
  /* two lines made of one: the first keeps the ending of the line it was, the other gets what most have */
  assert.equal(saved(mostly, 'one\ntw\no\nthree\nfour\n'), 'one\r\ntw\no\r\nthree\r\nfour\r\n');

  /* a file with the endings of Unix stays one, also where a line is added */
  assert.equal(saved(bytesOf('one\ntwo\n'), 'one\nand a half\ntwo\n'), 'one\nand a half\ntwo\n');
  /* a file of one line with no ending says nothing of endings: a new line ends as a line of Unix does */
  assert.equal(saved(bytesOf('one'), 'one\ntwo'), 'one\ntwo');
  /* as many of the one as of the other: the ending the file starts with */
  assert.equal(saved(bytesOf('one\r\ntwo\n'), 'one\ntwo\nthree\n'), 'one\r\ntwo\nthree\r\n');
});

test('the last line has a newline where the editor has one, and lacks it where the editor does', () => {
  /* a file without one stays without, and gets one when the person adds it */
  assert.equal(saved(bytesOf('one\r\ntwo'), 'one\nTWO'), 'one\r\nTWO');
  assert.equal(saved(bytesOf('one\r\ntwo'), 'one\ntwo\n'), 'one\r\ntwo\r\n');
  assert.equal(saved(bytesOf('one\r\ntwo'), 'one\ntwo\nthree'), 'one\r\ntwo\r\nthree');
  /* a file with one keeps it, and loses it when the person takes it away */
  assert.equal(saved(bytesOf('one\r\ntwo\r\n'), 'one\ntwo'), 'one\r\ntwo');
  assert.equal(saved(bytesOf('one\ntwo\n'), ''), '');
});

test('the encoding and the byte order mark of a file stay when it is saved with an edit', () => {
  assert.equal(
    hex(text.saved(bytesOf([0xef, 0xbb, 0xbf], 'één\r\ntwee\r\n'), 'één\ndrie ✓\n')),
    hex(bytesOf([0xef, 0xbb, 0xbf], 'één\r\ndrie ✓\r\n')),
  );
  assert.equal(
    hex(text.saved(bytesOf([0xff, 0xfe], utf16('wide\r\nsecond\r\n')), 'wide\nsecond ✓\nthird\n')),
    hex(bytesOf([0xff, 0xfe], utf16('wide\r\nsecond ✓\r\nthird\r\n'))),
  );
  assert.equal(
    hex(text.saved(bytesOf([0xfe, 0xff], utf16('wide\nsecond', true)), 'wider\nsecond')),
    hex(bytesOf([0xfe, 0xff], utf16('wider\nsecond', true))),
  );
  /* a file without a mark gets none */
  assert.equal(hex(text.saved(bytesOf('één\n'), 'twee ✓\n')), hex(bytesOf('twee ✓\n')));
});

test('a file that is not text is not saved as one', () => {
  assert.throws(() => text.saved(bytesOf([0x89, 0x50, 0x4e, 0x47, 0, 0]), 'words\n'), /not text/);
});

test('a long file with mixed endings and edits all over it keeps the ending of every line that was not edited', () => {
  const endings = ['\r\n', '\n', '\r\n', '\r\n', '\r'];
  const lines = Array.from({ length: 6000 }, (_, at) => `line ${at}`);
  const file = bytesOf(lines.map((line, at) => line + endings[at % endings.length]).join(''));
  /* a line in every 500 changed, a line added in every 700 and one in every 900 deleted, none next to another */
  const edited = lines.flatMap((line, at) =>
    at % 900 === 899 ? [] : at % 500 === 1 ? [line + ' changed'] : at % 700 === 3 ? [line, 'added'] : [line],
  );
  const written = latin(text.saved(file, edited.join('\n') + '\n'));
  const expected = lines
    .flatMap((line, at) => {
      const ending = endings[at % endings.length];
      if (at % 900 === 899) {
        return [];
      }
      if (at % 500 === 1) {
        return [line + ' changed' + ending];
      }
      if (at % 700 === 3) {
        return [line + ending, 'added\r\n'];
      }
      return [line + ending];
    })
    .join('');
  assert.equal(written, expected);
});

/* every file under a folder, by its path */
async function filesUnder(folder: string, under = ''): Promise<string[]> {
  const found: string[] = [];
  for (const entry of await readdir(join(folder, under), { withFileTypes: true })) {
    const path = under ? `${under}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      found.push(...(await filesUnder(folder, path)));
    } else {
      found.push(path);
    }
  }
  return found;
}

test('every text file of the examples is the same byte for byte when it is saved as it was shown (SC-004)', async () => {
  const files = await filesUnder('examples');
  let texts = 0;
  for (const path of files) {
    const bytes = await readFile(join('examples', path));
    const read = text.read(bytes);
    if ('notText' in read) {
      continue;
    }
    texts++;
    assert.equal(hex(text.saved(bytes, read.text)), hex(bytes), path);
  }
  assert.ok(texts > 290, `${texts} text files of ${files.length} were saved`);
});

test('one edit in a file with Windows endings is that edit alone to git (SC-004)', async () => {
  const { folder, git } = await cloneOfExample('atlas-platform');
  /* a document of the example, committed with Windows endings as a clone on Windows may have it */
  const path = nth(
    (await filesUnder(folder)).filter(file => file.endsWith('.md') && !file.startsWith('.git/')),
    0,
  );
  const file = join(folder, path);
  const windows = Buffer.from((await readFile(file, 'utf8')).replace(/\r?\n/g, '\r\n') + 'last\r\nlines\r\n');
  await writeFile(file, windows);
  git('add', '.');
  git('commit', '--quiet', '-m', 'With Windows endings');

  const lines = shown(windows).split('\n');
  lines[lines.length - 3] = 'the one line that is edited';
  await writeFile(file, text.saved(windows, lines.join('\n')));
  assert.equal(git('diff', '--numstat').trim(), `1\t1\t${path}`);
  assert.equal(git('status', '--porcelain').trim(), `M ${path}`);
});

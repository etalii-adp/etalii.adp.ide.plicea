/* The ZIP archive Save As downloads of a folder in a browser that cannot write one itself: every file as it is, under
   its path, with the checksum and the sizes every program that opens a ZIP reads. */
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crc32 as nodeCrc32 } from 'node:zlib';
import { crc32, zipOf } from '../../src/core/client/portal/ide/dialogs/zip';

/* the entries of an archive as its central directory names them, with the bytes each local header leads to */
function entriesOf(zip: Uint8Array): Array<{ path: string; crc: number; bytes: Uint8Array }> {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const end = zip.length - 22;
  assert.equal(view.getUint32(end, true), 0x06054b50, 'the end of the central directory');
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const entries = [];
  for (let n = 0; n < count; n++) {
    assert.equal(view.getUint32(at, true), 0x02014b50, 'an entry of the central directory');
    assert.equal(view.getUint16(at + 8, true) & 0x0800, 0x0800, 'the name is said to be UTF-8');
    const crc = view.getUint32(at + 16, true);
    const size = view.getUint32(at + 24, true);
    const length = view.getUint16(at + 28, true);
    const path = new TextDecoder().decode(zip.subarray(at + 46, at + 46 + length));
    const local = view.getUint32(at + 42, true);
    assert.equal(view.getUint32(local, true), 0x04034b50, 'a local header');
    assert.equal(view.getUint32(local + 14, true), crc, 'the local header has the checksum');
    const start = local + 30 + view.getUint16(local + 26, true);
    entries.push({ path, crc, bytes: zip.subarray(start, start + size) });
    at += 46 + length;
  }
  return entries;
}

test('the checksum is the CRC-32 every ZIP is checked with', () => {
  for (const text of ['', 'a', 'The quick brown fox jumps over the lazy dog', 'één ✓']) {
    assert.equal(crc32(new TextEncoder().encode(text)), nodeCrc32(Buffer.from(text, 'utf8')), text);
  }
  const bytes = Uint8Array.from({ length: 70000 }, (_, at) => (at * 31) & 0xff);
  assert.equal(crc32(bytes), nodeCrc32(bytes));
});

test('a folder is archived with every file as it is, under its path', () => {
  const files = [
    { path: 'shop/notes.md', bytes: new TextEncoder().encode('# Notes\n') },
    { path: 'shop/assets/logo.png', bytes: Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0, 255]) },
    { path: 'shop/Übersicht.md', bytes: new Uint8Array(0) },
  ];
  const entries = entriesOf(zipOf(files, new Date(2026, 11, 9, 14, 30, 0)));
  assert.deepEqual(
    entries.map(entry => entry.path),
    files.map(file => file.path),
  );
  entries.forEach((entry, at) => {
    assert.deepEqual([...entry.bytes], [...present(files[at], 'files[at]').bytes]);
    assert.equal(entry.crc, nodeCrc32(present(files[at], 'files[at]').bytes));
  });
  /* an empty folder is an archive with nothing in it */
  assert.deepEqual(entriesOf(zipOf([])), []);
});

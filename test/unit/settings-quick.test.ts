/* An .adp as Plicea writes it is read without the YAML library (quickRootOf in src/core/disk/settings.ts), since the
   library takes a third of a second for a level of ten thousand elements, and a large project opens within two seconds
   (SC-013, test/e2e/many-files.mjs). What it reads must be what the library reads, to the line every entry is on, and
   anything it is not sure of is left to the library. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { LineCounter, parseDocument, type Node } from 'yaml';
import { quickRootOf } from '../../src/core/disk/quick-root-of';
import { readSettings } from '../../src/core/disk/write-settings';

const library = (source: string): { json: unknown; lines: number[] } => {
  const lines = new LineCounter();
  const document = parseDocument(source, { uniqueKeys: false, schema: 'core', version: '1.2', lineCounter: lines });
  assert.equal(document.errors.length, 0);
  return { json: document.contents?.toJSON(), lines: linesOf(document.contents as Node, lines) };
};
const quick = (source: string): { json: unknown; lines: number[] } | undefined => {
  const lines = new LineCounter();
  const root = quickRootOf(source, lines);
  return root && { json: root.toJSON(), lines: linesOf(root, lines) };
};
/* the line of every entry of every list of a file, which the errors of a level name */
function linesOf(root: Node | null, lines: LineCounter): number[] {
  const found: number[] = [];
  for (const pair of (root as unknown as { items?: { value?: { items?: Node[] } }[] })?.items ?? []) {
    for (const item of pair.value?.items ?? []) {
      found.push(lines.linePos(item.range?.[0] ?? 0).line);
    }
  }
  return found;
}
const adpFiles = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory()
      ? adpFiles(join(folder, entry.name))
      : entry.name.endsWith('.adp')
        ? [join(folder, entry.name)]
        : [],
  );

test('every .adp of the examples reads as the library reads it, and most of them without the library', () => {
  const files = adpFiles('examples');
  let quickly = 0;
  for (const file of files) {
    const source = readFileSync(file, 'utf8');
    const read = quick(source);
    if (!read) {
      continue;
    }
    quickly++;
    assert.deepEqual(read, library(source), file);
  }
  assert.ok(files.length > 50, 'the examples hold .adp files');
  assert.ok(quickly > files.length / 2, `${quickly} of ${files.length} were read without the library`);
});

test('a level of ten thousand elements is read without the library, as the library reads it', () => {
  const entries = Array.from(
    { length: 10000 },
    (_, at) =>
      `  - { id: note${String(at).padStart(21, '0')}, file: note-${at}.md, name: "Note ${at}", kind: adp/document-markdown@0.0.1 }`,
  );
  const source = `# Shared settings of this folder.\nid: many\nname: "Many"\nkind: adp/structure-group@0.0.1\nchildren:\n${entries.join('\n')}\n`;
  const read = readSettings(source);
  assert.ok('settings' in read);
  assert.equal(read.settings.children.length, 10000);
  const quickly = quick(source);
  assert.ok(quickly, 'it is read without the library');
  assert.deepEqual(quickly, library(source));
});

test('what it reads is what the library reads', () => {
  for (const source of [
    'id: a\nname: "A, with a comma"\nkind: k\n',
    "id: a\nname: 'single'\nkind: k\naccepts: [x/y, 'z']\n",
    'id: a\nkind: k\naccepts: []\nchildren:\n  - { id: b, folder: b }\n\n  - { id: c, file: c.md, name: "C: see, here" }\n',
    'id: a\r\nname: "A"\r\nchildren:\r\n  - { id: b, folder: b }\r\n',
    'id: a\ncanvas:\n  - { place: b, x: 12, y: -3.5 }\n  - { note: n, text: "Two words", colour: blue }\n',
    'id: a\nshowAllFiles: true\nview: files\nname: Plain words here\n',
    'id: a\ncomponents:\n  - one\n  - two words\n',
    'id: a\nid: b\nchildren:\n  - { id: c, folder: c }\nchildren:\n  - { id: d, folder: d }\n',
  ]) {
    assert.deepEqual(quick(source), library(source), source);
  }
});

test('what it is not sure of is left to the library', () => {
  for (const source of [
    'id: 012\n',
    'id: 0x1f\n',
    'id: null\n',
    'id: ~\n',
    'name: "with \\"quotes\\""\n',
    "name: 'it''s'\n",
    'name: a # a comment\n',
    'link:\n  repository: r\n',
    'children:\n',
    'children:\n- { id: a, folder: a }\n',
    'children:\n  - { id: a, folder: { b: c } }\n',
    'children:\n  - { id: a, url: http://x }\n',
    'children:\n  - { id: a }\n# a comment between\n  - { id: b }\n',
    'name:\tA\n',
    '---\nid: a\n',
    'id: &a x\n',
    'settings: { a: b }\n',
  ]) {
    assert.equal(quick(source), undefined, source);
  }
});

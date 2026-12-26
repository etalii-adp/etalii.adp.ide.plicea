/* No menu item ends in "..." or "…" (Peter, 2026-12-12). A menu item that opens a dialog says what it does, as every
   other menu item does; a trailing ellipsis is never written, in a context menu, a gear menu or a menu of the title bar.
   Every `label: '…'` of the sources is read, and the three dots stay where a label is not a menu item's by being a
   quoted or computed text. */
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const files = (folder: string): string[] =>
  readdirSync(folder).flatMap(name => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) {
      return name === 'node_modules' ? [] : files(path);
    }
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });

test('no menu item label of the sources ends in an ellipsis', () => {
  const found: string[] = [];
  for (const file of files('src')) {
    const lines = readFileSync(file, 'utf8').split(/\r?\n/);
    lines.forEach((line, at) => {
      for (const match of line.matchAll(/\blabel:\s*(['"`])((?:(?!\1).)*)\1/g)) {
        if (/(…|\.\.\.)\s*$/.test(present(match[2], 'match[2]'))) {
          found.push(`${file}:${at + 1} ${match[2]}`);
        }
      }
    });
  }
  assert.deepEqual(found, []);
});

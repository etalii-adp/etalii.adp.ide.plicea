/* No Properties sheet has a Problems section (Peter, 2026-12-16): what is wrong with an item, a document or a part of it
   is a row of the Problems tool window, and only there. A group or a row of a sheet is a tuple that starts with its
   title, so no `['Problem` or `['Problems` opens one anywhere in the sources, and the tool host offers no way to read
   a problem back into a sheet. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const files = (folder: string): string[] =>
  readdirSync(folder).flatMap(name => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) {
      return name === 'node_modules' || name === 'tests' ? [] : files(path);
    }
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });

test('no sheet of the Properties has a group or a row of problems', () => {
  const found: string[] = [];
  for (const file of files('src')) {
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(/(?<!\w:\s*)\[\s*(['"`])(Problems?|Errors|Warnings|Findings)\1\s*,/g)) {
      found.push(`${file}:${text.slice(0, match.index).split('\n').length}`);
    }
  }
  assert.deepEqual(found, []);
});

test('the tool host gives no problem back for a sheet to show', () => {
  for (const file of files('src/core/client/contract')) {
    assert.doesNotMatch(readFileSync(file, 'utf8'), /\bproblemOf\s*\(/, file);
  }
});

/* The items of the status bar have the class st, so no style sheet styles st but for the status bar: the Settings
   dialog once did, and its margins pulled every item of the status bar over the next (2026-12-07). */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const sheets = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory()
      ? sheets(join(folder, entry.name))
      : entry.name.endsWith('.css')
        ? [join(folder, entry.name)]
        : [],
  );

test('no style sheet styles the class of the status bar’s items but for the status bar', () => {
  const found: string[] = [];
  for (const sheet of sheets('src')) {
    const text = readFileSync(sheet, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, selectors = ''] of text.matchAll(/([^{}]+)\{/g)) {
      for (const selector of selectors.split(',')) {
        if (
          /\.st(?![\w-])/.test(selector) &&
          !/\.statusbar\s+[\w.]*\.st(?![\w-])|^\s*button\.st(?![\w-])/.test(selector)
        ) {
          found.push(`${sheet}: ${selector.trim()}`);
        }
      }
    }
  }
  assert.deepEqual(found, []);
});

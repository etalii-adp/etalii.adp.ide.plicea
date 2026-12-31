/* How the lines of a menu are worded (docs/naming.md). No menu item ends in "..." or "…" (Peter, 2026-12-12). A menu item that opens a dialog says what it does, as every
   other menu item does; a trailing ellipsis is never written, in a context menu, a gear menu or a menu of the title bar.
   Every `label: '…'` of the sources is read, and the three dots stay where a label is not a menu item's by being a
   quoted or computed text. */
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import ts from 'typescript-6';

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

/* the words that stay small inside a title: articles, conjunctions and short prepositions */
const SMALL = new Set([
  'a',
  'an',
  'the',
  'and',
  'or',
  'of',
  'in',
  'on',
  'to',
  'for',
  'with',
  'as',
  'at',
  'by',
  'from',
  'into',
  'per',
  'via',
]);
/* the keys only a line of a menu has beside its label (MenuItem of src/core/client/contract/popups.ts) */
const OF_MENU = new Set(['action', 'submenu', 'later']);
/** A label in Title Case: every word begins with a capital but the small ones after the first. */
const titled = (label: string): string =>
  label
    .split(' ')
    .map((word, at) =>
      at === 0 || SMALL.has(word) || !/^"?[a-z]+"?$/.test(word)
        ? word
        : word.replace(/[a-z]/, letter => letter.toUpperCase()),
    )
    .join(' ');
/* the labels of the object literals of a file that are lines of a menu, each with its line */
const menuLabels = (file: string, text: string): Array<[number, string]> => {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const found: Array<[number, string]> = [];
  const visit = (node: ts.Node): void => {
    if (ts.isObjectLiteralExpression(node)) {
      const named = new Map(
        node.properties.flatMap(property =>
          ts.isPropertyAssignment(property) && ts.isIdentifier(property.name) ? [[property.name.text, property]] : [],
        ),
      );
      const label = named.get('label')?.initializer;
      if (label && ts.isStringLiteralLike(label) && [...OF_MENU].some(key => named.has(key))) {
        found.push([source.getLineAndCharacterOfPosition(label.getStart()).line + 1, label.text]);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
};

test('a line of a menu is in Title Case: Move Up, Hide in View', () => {
  assert.equal(titled('Hide in view'), 'Hide in View');
  assert.equal(titled('Open in tasks.md'), 'Open in tasks.md', 'the name of a file is left');
  assert.deepEqual(menuLabels('a.ts', "const item = { label: 'Move up', action: () => {} };"), [[1, 'Move up']]);
  assert.deepEqual(
    menuLabels('a.ts', "const field = { label: 'Font size', value: 12 };"),
    [],
    'a field is no menu line',
  );
  const found: string[] = [];
  for (const file of files('src')) {
    const text = readFileSync(file, 'utf8');
    if (!text.includes('label') || /[\\/](?:tests|templates|gen)[\\/]/.test(file)) {
      continue;
    }
    for (const [line, label] of menuLabels(file, text)) {
      if (titled(label) !== label) {
        found.push(`${file}:${line} ${label} is ${titled(label)}`);
      }
    }
  }
  assert.deepEqual(found, []);
});

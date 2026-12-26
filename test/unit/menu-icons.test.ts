/* Every menu item has the right icon (Peter, 2026-12-07; checked again 2026-12-16): its own, or the one its label calls
   for in menu-icons.ts. Every `label: '…'` of the sources that is a command of a menu (an object with an action, a
   submenu or a submenu read later) and names no icon of its own is read, and its label has to call for one. A choice,
   which shows its tick, is left out, and so is a label that is made of data (a name, a path, a message), which no rule
   can know; of a label that starts with words and goes on with data, those words are read. */
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { menuIcon } from '../../src/tools/ide/ide-symbols/0.0.1/client/menu-icons';

const files = (folder: string): string[] =>
  readdirSync(folder).flatMap(name => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) {
      return ['node_modules', 'gen', 'tests'].includes(name) ? [] : files(path);
    }
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });

/* the object literal a position of a text is in, from its brace to the one that closes it */
const objectAround = (text: string, at: number): string => {
  let depth = 0;
  let start = at;
  for (; start >= 0; start--) {
    if (text[start] === '}') {
      depth++;
    } else if (text[start] === '{' && depth-- === 0) {
      break;
    }
  }
  depth = 0;
  let end = at;
  for (; end < text.length; end++) {
    if (text[end] === '{') {
      depth++;
    } else if (text[end] === '}' && depth-- === 0) {
      break;
    }
  }
  return text.slice(start, end + 1);
};

/* the labels of menu commands that name no icon and whose words call for none, each with where it is */
const withoutIcon = (): string[] => {
  const found: string[] = [];
  for (const file of files('src')) {
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(/\blabel:\s*(['"`])((?:(?!\1).)*)\1/g)) {
      const entry = objectAround(text, match.index);
      if (!/\b(action|submenu|later)\b/.test(entry) || /\b(icon|checked)\s*:/.test(entry)) {
        continue;
      }
      const words =
        match[1] === '`'
          ? present(present(match[2], 'match[2]').split('${')[0], "match[2].split('${')[0]").trim()
          : present(match[2], 'match[2]');
      if (!words || menuIcon(words, false)) {
        continue;
      }
      found.push(`${file}:${text.slice(0, match.index).split('\n').length} ${match[2]}`);
    }
  }
  return found;
};

test('every command of a menu in the sources has an icon, its own or the one its label calls for', () => {
  assert.deepEqual(withoutIcon(), []);
});

test('the edit commands, the menus of the title bar and the commands of the update are given their icons by their words', () => {
  const labels = ['Cut', 'Copy', 'Paste', 'Duplicate', 'Select All', 'Bring to Front', 'Bring Forward', 'Send to Back'];
  const more = ['Send Backward', 'Delete', 'File', 'Edit', 'View', 'Navigate', 'Tools', 'Git', 'Window', 'Help'];
  const update = ["What's New", 'Options', 'Skip This Update', 'Remind Me Later', 'Hide', 'Show', 'Expand', 'Collapse'];
  assert.deepEqual(
    [...labels, ...more, ...update].filter(label => !menuIcon(label, false)),
    [],
  );
  /* a choice shows its tick and no icon */
  assert.equal(menuIcon('Delete', true), undefined);
});

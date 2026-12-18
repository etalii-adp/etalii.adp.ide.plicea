/* Every row of tabs is the shared one (Peter, 2026-12-13): the open documents' look, with the accent's line under the
   tab that is chosen, drawn by Tab and TabStrip of src/core/client/common/tool/shared/tabs.tsx (in the tool kit) and
   styled by src/core/client/common/css/tabs.css alone. These tests refuse a tab drawn or styled any other way, so that
   a new row of tabs uses the shared one rather than a look of its own. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const SHARED = join('src', 'core', 'client', 'common', 'tool', 'shared', 'tabs.tsx');
/* and the module beside it, which walks the row with the arrow keys */
const SHARED_MODULE = join('src', 'core', 'client', 'common', 'tool', 'shared', 'tabs.ts');
const SHEET = join('src', 'core', 'client', 'common', 'css', 'tabs.css');
/* the one place beside it where a row of tabs is written: the open documents' row of the IDE page, which the document
   area draws its Tabs into */
const SHELL = join('src', 'core', 'client', 'common', 'ide', 'shell.html');

const files = (folder: string, ending: RegExp): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory()
      ? entry.name === 'node_modules'
        ? []
        : files(join(folder, entry.name), ending)
      : ending.test(entry.name)
        ? [join(folder, entry.name)]
        : [],
  );

test('only the shared tabs say role="tab" or role="tablist"', () => {
  const found: string[] = [];
  for (const file of files('src', /\.(ts|tsx|html)$/)) {
    if (file === SHARED || file === SHARED_MODULE) continue;
    readFileSync(file, 'utf8')
      .split(/\r?\n/)
      .forEach((line, at) => {
        if (!/\brole\s*[=:]\s*\{?\s*(['"`])tab(list)?\1/.test(line)) return;
        if (file === SHELL && /id="tabs"/.test(line)) return;
        found.push(`${file}:${at + 1} ${line.trim()}`);
      });
  }
  assert.deepEqual(
    found,
    [],
    'Draw a row of tabs with TabStrip and Tab of the tool kit (common/tool/shared/tabs.tsx).',
  );
});

/* a class that names a tab: tab or tabs, alone or as a word of a longer name (pq-tabs, g-tab-x), but not tabbar or
   table */
const TAB_CLASS = /\.(?:[\w-]*-)?tabs?(?:-[\w-]*)?(?![\w-])/;
/* what a selector styles: itself without what :has(), :not(), :is() and :where() only look at */
const subjectOf = (selector: string): string => {
  let text = selector;
  for (let before = ''; before !== text;) {
    before = text;
    text = text.replace(/:(has|not|is|where)\([^()]*\)/g, '');
  }
  return text;
};

test('no style sheet but tabs.css styles a tab', () => {
  const found: string[] = [];
  for (const sheet of files('src', /\.css$/)) {
    if (sheet === SHEET) continue;
    const text = readFileSync(sheet, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, selectors] of text.matchAll(/([^{}]+)\{/g))
      for (const selector of subjectOf(selectors!).split(','))
        if (!/^\s*@/.test(selector) && TAB_CLASS.test(selector)) found.push(`${sheet}: ${selector.trim()}`);
  }
  assert.deepEqual(found, [], 'A tab looks as common/css/tabs.css says; style the row around it, never the tab.');
});

test('every page that draws tools loads the tabs', () => {
  const missing: string[] = [];
  for (const page of files(join('src', 'core', 'client'), /^index\.html$/)) {
    const styles = /^styles:(.*)$/m.exec(readFileSync(page, 'utf8'))?.[1] ?? '';
    if (/document\.css/.test(styles) && !/common\/css\/tabs\.css/.test(styles)) missing.push(page);
  }
  assert.deepEqual(missing, []);
});

/* What is not a tool's asks the kind of a document what it is, and names none (etalii.adp spec 107, FR-026, FR-027):
   no file outside the folders of the tools names the kind of the Markdown or the HTML document. The recipes of the New
   Project wizard name kinds as data and are let through by their line. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const NAMES = ['doc', 'document-html'];
/* folders of the tools, which say what their kinds are */
const TOOLS = ['src/tools/adp-users/', 'src/tools/libraries/', 'src/tools/languages/', 'src/tools/external/'];
/* a line that names a kind as data: the elements of a recipe */
const DATA = /^\s*elements: \[/;
/* the icon of the Rich text view, which is no kind */
const ICON = "rich: ['Rich text', 'doc']";

const files = (folder: string): string[] =>
  readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .map(file => `${folder}/${file.replaceAll('\\', '/')}`)
    .filter(file => /\.tsx?$/.test(file) && !file.includes('/gen/'));

test('no shared file names the kind of a text document', () => {
  const found: string[] = [];
  const named = new RegExp(`(?<!\\[)(['"\`])(${NAMES.join('|')})\\1`);
  for (const file of files('src')) {
    if (TOOLS.some(folder => file.startsWith(folder))) {
      continue;
    }
    readFileSync(file, 'utf8')
      .split('\n')
      .forEach((line, at) => {
        if (named.test(line) && !DATA.test(line) && !line.includes(ICON)) {
          found.push(`${file}:${at + 1}: ${line.trim()}`);
        }
      });
  }
  assert.deepEqual(found, []);
});

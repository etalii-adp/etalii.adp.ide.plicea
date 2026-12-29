/* The pictures of the tools a person finds, and the small one of each (etalii.adp spec 127): what
   docs/screenshots/small.mjs writes and test/unit/tool-discovery.test.ts holds. It is here, and not beside the script
   that draws them, because the test with a tool taken away (test/tools/removable.mjs) copies scripts/ and not docs/. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

/* from the root of the repository, as every script is run */
const TOOLS = resolve('src', 'tools');
export const SMALL_WIDTH = 480;
/* the small picture of a picture, by its file */
export const smallOf = picture => picture.replace(/\.png$/, '.small.webp');

/* whether the tool of a docs/ folder says what a person finds it by (its discovery, docs/tool-statement.md): the wizard shows
   only such a tool */
const found = docs => {
  const tool = join(dirname(docs), 'tool.ts');
  return existsSync(tool) && /^export const discovery\b/m.test(readFileSync(tool, 'utf8'));
};
/* every picture of a tool a person finds: the .png files of the docs/ folders under src/tools */
export function toolPictures(folder = TOOLS) {
  const pictures = [];
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const file = join(folder, entry.name);
    if (entry.isDirectory() && entry.name !== 'node_modules') {
      pictures.push(...toolPictures(file));
    } else if (entry.name.endsWith('.png') && dirname(file).endsWith('docs') && found(dirname(file))) {
      pictures.push(file);
    }
  }
  return pictures.sort((a, b) => a.localeCompare(b));
}

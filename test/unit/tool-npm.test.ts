/* Every tool is a package of npm (scripts/tool-npm.mjs): its folder has the package.json that script writes, and a
   docs/ folder with a readme.md that describes the tool to a user, and the images it shows. An image that the tool
   catalogue shows as well is a copy of the one in docs/screenshots/ (docs/screenshots/capture.mjs takes both). */
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { firstSentence, packageName, packageText, toolFolders } from '../../scripts/tool-npm.mjs';

const TOOLS = toolFolders();
const SCREENSHOTS = 'docs/screenshots';
/* the budget of an image, as docs/screenshots/readme.md says it */
const BUDGET = 300 * 1024;
/* the images a readme shows, by the paths it gives them */
const imagesIn = (markdown: string): string[] =>
  [...markdown.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)].map(one => present(one[1], 'one[1]'));

test('every tool folder is found, each once', () => {
  assert.ok(TOOLS.length > 50, `only ${TOOLS.length} tools were found`);
  const names = TOOLS.map(one => one.tool);
  assert.deepEqual([...new Set(names)], names, 'two tools have one name');
});

test('the package.json of every tool is what scripts/tool-npm.mjs writes', () => {
  const differ = TOOLS.filter(one => {
    const path = join(one.folder, 'package.json');
    return !existsSync(path) || readFileSync(path, 'utf8') !== packageText(one);
  }).map(one => one.folder);
  assert.deepEqual(differ, [], 'run node scripts/tool-npm.mjs');
});

test('the package of a tool is named for it, and depends on the packages of the tools it needs', () => {
  for (const one of TOOLS) {
    const manifest = JSON.parse(readFileSync(join(one.folder, 'package.json'), 'utf8')) as {
      name: string;
      peerDependencies?: Record<string, string>;
    };
    assert.equal(manifest.name, packageName(one.tool));
    for (const name of Object.keys(manifest.peerDependencies ?? {})) {
      assert.ok(
        TOOLS.some(other => packageName(other.tool) === name),
        `${one.tool} depends on ${name}, which is no tool's package`,
      );
    }
  }
});

test('every tool has a readme in its docs folder, which says what it is and shows it', () => {
  for (const one of TOOLS) {
    const path = join(one.folder, 'docs', 'readme.md');
    assert.ok(existsSync(path), `${one.folder} has no docs/readme.md`);
    const text = readFileSync(path, 'utf8');
    assert.match(text, /^# \S/, `${path} starts with no title`);
    assert.ok(firstSentence(text), `${path} has no sentence to describe the tool with`);
    assert.ok(imagesIn(text).length > 0, `${path} shows no image`);
    assert.doesNotMatch(text, /\bmockup\b|\bevidence\b|\bcommit [0-9a-f]{7,}\b/i, `${path} says what docs never say`);
  }
});

test('the images of a readme are in its docs folder, and every image there is shown', () => {
  for (const one of TOOLS) {
    const docs = join(one.folder, 'docs');
    const shown = imagesIn(readFileSync(join(docs, 'readme.md'), 'utf8'));
    for (const image of shown) {
      assert.doesNotMatch(image, /[/\\]/, `${docs}/readme.md shows ${image}, which is not in its docs folder`);
      assert.ok(existsSync(join(docs, image)), `${docs}/readme.md shows ${image}, which is not there`);
    }
    /* a small picture is of a picture of its name, for the New Project wizard (docs/screenshots/small.mjs) */
    for (const file of readdirSync(docs).filter(name => !name.endsWith('.md'))) {
      const of = file.replace(/\.small\.webp$/, '.png');
      assert.ok(shown.includes(of), `${docs}/${file} is shown by no readme`);
    }
  }
});

test('the images of the docs folders are PNG within the budget, and a copy of the catalogue image of their name', () => {
  for (const one of TOOLS) {
    const docs = join(one.folder, 'docs');
    for (const file of readdirSync(docs).filter(name => name.endsWith('.png'))) {
      const path = join(docs, file);
      const bytes = readFileSync(path);
      assert.equal(bytes.subarray(1, 4).toString('latin1'), 'PNG', `${path} is no PNG`);
      assert.ok(statSync(path).size <= BUDGET, `${path} is over 300 KB`);
      const catalogue = join(SCREENSHOTS, file);
      if (existsSync(catalogue)) {
        assert.ok(
          bytes.equals(readFileSync(catalogue)),
          `${path} differs from ${catalogue}: run node docs/screenshots/capture.mjs --copy`,
        );
      }
    }
  }
});

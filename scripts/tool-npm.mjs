/* Writes the npm package definition of every tool: node scripts/tool-npm.mjs [--check].

   Each tool folder, src/tools/<set>/<tool>/, has a package.json that says what the npm package of the tool is: its
   name, @etalii/adp-plicea-tool-<tool>, beside Plicea's own @etalii/adp-plicea-service and @etalii/adp-plicea-desktop
   (src/npm/); the version every tool Plicea comes with is at (src/core/loader/loaded.ts, COMES_WITH); the description,
   which is the first sentence of the tool's docs/readme.md; the tools it depends on, as its tool.ts says them
   (tool-needs.mjs), as peer dependencies, since Plicea holds the versions of the tools that run; and the files the
   package holds, which are what tool-package.mjs makes of the tool and its docs/ folder.

   Nothing is written by hand in a package.json of a tool: change the tool's readme or its needs, and run this. With
   --check it writes nothing, and exits with 1 naming each package.json that differs from what it would write
   (test/unit/tool-npm.test.ts runs the same check). */
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { readTextNow } from './files.mjs';
import { needsIn, statementOf, versionOf } from './tool-needs.mjs';

export const SCOPE = '@etalii';
export const PREFIX = 'adp-plicea-tool-';
const REPOSITORY = 'etalii-adp/etalii.adp.ide.plicea';
const TOOLS = 'src/tools';

/* the npm package name of a tool, by its folder */
export const packageName = tool => `${SCOPE}/${PREFIX}${tool}`;

/* the version every tool Plicea comes with is at, as src/core/loader/loaded.ts says it */
export function comesWith(root = resolve('.')) {
  const text = readTextNow(join(root, 'src/core/loader/loaded.ts'));
  const version = /^export const COMES_WITH = '([^']+)';$/m.exec(text)?.[1];
  if (!version) {
    throw new Error('src/core/loader/loaded.ts says no COMES_WITH');
  }
  return version;
}

/* every tool folder, as { set, tool, version, folder } from the root, in the order of their paths, the folder being that
   of the version Plicea is built with (src/tools/<set>/<tool>/<version>/): a folder of a set with such a folder, and none that starts with _; a folder of a set without one holds tools of its own (src/tools/external/github/),
   which are of the set it names */
export function toolFolders(root = resolve('.')) {
  const within = (set, at) =>
    readdirSync(join(root, TOOLS, at), { withFileTypes: true })
      .filter(one => one.isDirectory() && !one.name.startsWith('_'))
      .flatMap(one =>
        versionOf(join(root, TOOLS, at, one.name))
          ? [
              {
                set,
                tool: one.name,
                version: versionOf(join(root, TOOLS, at, one.name)),
                folder: `${TOOLS}/${at}/${one.name}/${versionOf(join(root, TOOLS, at, one.name))}`,
              },
            ]
          : at === set
            ? within(one.name, `${at}/${one.name}`)
            : [],
      );
  return readdirSync(join(root, TOOLS), { withFileTypes: true })
    .filter(one => one.isDirectory())
    .flatMap(set => within(set.name, set.name))
    .sort((a, b) => a.folder.localeCompare(b.folder));
}

/* The first sentence of a readme: of its first paragraph that is no heading, no image and no list, with its Markdown
   links and emphasis taken out */
export function firstSentence(markdown) {
  const paragraphs = markdown.replaceAll('\r\n', '\n').split(/\n\s*\n/);
  const first = paragraphs
    .map(one => one.trim())
    .find(one => one && !/^(#|!\[|[-*] |\||>)/.test(one) && !/^\d+\. /.test(one));
  if (!first) {
    return undefined;
  }
  const plain = first
    .replace(/\s+/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^[\]]+)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__|`)/g, '')
    .trim();
  return /^.*?[.!?](?=\s|$)/.exec(plain)?.[0] ?? plain;
}

/* the package.json of a tool, as an object in the order it is written */
export function packageOf({ set, tool, folder, version }, root = resolve('.')) {
  const readme = join(root, folder, 'docs', 'readme.md');
  if (!existsSync(readme)) {
    throw new Error(`${folder} has no docs/readme.md`);
  }
  const description = firstSentence(readTextNow(readme));
  if (!description) {
    throw new Error(`${folder}/docs/readme.md has no paragraph to describe the tool with`);
  }
  const needs = needsIn(statementOf(join(root, folder)));
  const optional = needs.filter(one => one.optional);
  return {
    name: packageName(tool),
    version: version ?? comesWith(root),
    description,
    keywords: ['plicea', 'plicea-tool', 'adp', set],
    homepage: `https://github.com/${REPOSITORY}/blob/develop/${folder}/docs/readme.md`,
    bugs: { url: `https://github.com/${REPOSITORY}/issues` },
    license: 'Apache-2.0',
    author: 'Peter Vrenken',
    repository: { type: 'git', url: `git+https://github.com/${REPOSITORY}.git`, directory: folder },
    type: 'module',
    /* what tool-package.mjs makes of the tool (tool.json and the code of each side) and its documentation */
    files: [
      'tool.json',
      '*.js',
      'style.css',
      'settings-schema.json',
      'docs/',
      ...(existsSync(join(root, folder, 'assets.mjs')) ? ['assets/'] : []),
    ],
    ...(needs.length
      ? { peerDependencies: Object.fromEntries(needs.map(one => [packageName(one.tool), one.range])) }
      : {}),
    ...(optional.length
      ? { peerDependenciesMeta: Object.fromEntries(optional.map(one => [packageName(one.tool), { optional: true }])) }
      : {}),
  };
}

/* the text of a tool's package.json */
export const packageText = (one, root) => JSON.stringify(packageOf(one, root), null, 2) + '\n';

if (process.argv[1]?.endsWith('tool-npm.mjs')) {
  const check = process.argv.includes('--check');
  const root = resolve('.');
  const differ = [];
  for (const one of toolFolders(root)) {
    const path = join(root, one.folder, 'package.json');
    const text = packageText(one, root);
    const was = existsSync(path) ? readTextNow(path) : undefined;
    if (was === text) {
      continue;
    }
    if (check) {
      differ.push(`${one.folder}/package.json`);
    } else {
      writeFileSync(path, text);
    }
  }
  if (differ.length) {
    console.error(`These differ from what node scripts/tool-npm.mjs writes:\n  ${differ.join('\n  ')}`);
    process.exit(1);
  }
}

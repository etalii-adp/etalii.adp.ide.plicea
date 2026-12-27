/* Reads the color schemes that come with IntelliJ IDEA from clones of its sources, and writes schemes.json and
   PROVENANCE.md: node refresh.mjs <clone of JetBrains/intellij-community> <clone of intellij-rust/intellij-rust>

   Of each scheme the keys of the languages Plicea colors are kept. What a plugin of a language adds to the two schemes
   every other builds on (Default and Darcula) is added to them here, as IntelliJ IDEA adds it when it starts. */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { programOf } from '../../../../../../scripts/programs.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const [idea, rust] = process.argv.slice(2);
if (!idea || !rust) {
  console.error('node refresh.mjs <clone of JetBrains/intellij-community> <clone of intellij-rust/intellij-rust>');
  process.exit(1);
}

const THEMES = 'platform/platform-resources/src';
/* the schemes, from the ones the others build on: the file each is in */
const SCHEMES = [
  `${THEMES}/DefaultColorSchemesManager.xml`,
  `${THEMES}/themes/expUI/expUI_lightScheme.xml`,
  `${THEMES}/themes/islands/IslandSchemeDark.xml`,
  `${THEMES}/themes/expUI/expUI_darkScheme.xml`,
  `${THEMES}/themes/expUI/expUI_darculaContrastScheme.xml`,
  `${THEMES}/themes/islands/highContrastScheme.xml`,
];
/* what the plugins of the languages add, to Default and to Darcula */
const ADDED = [
  [idea, 'python/python-syntax/resources/colorSchemes/Python', 'Default', 'Darcula'],
  [idea, 'plugins/yaml/backend/resources/colorSchemes/YAML', 'Default', 'Darcula'],
  [idea, 'xml/xml-common/resources/colorSchemes/Xml', 'IntelliJLight', 'Darcula'],
  [rust, 'src/main/resources/org/rust/ide/colors/Rust', 'Default', 'Darcula'],
];
/* the keys of the languages, of those every language shares, and of the default text */
const wanted = key => /^(?:TEXT$|DEFAULT_|CSS\.|HTML_|JS\.|TS\.|JSON\.|YAML_|PY\.|SQL_|org\.rust\.)/.test(key);

const { command: git } = programOf('git');
const read = (clone, path) =>
  execFileSync(git, ['show', `HEAD:${path}`], { cwd: clone, encoding: 'utf8', maxBuffer: 1 << 26 });
const commitOf = clone => execFileSync(git, ['rev-parse', 'HEAD'], { cwd: clone, encoding: 'utf8' }).trim();

/* the reader of the format, as the tool has it */
const out = mkdtempSync(join(tmpdir(), 'schemes-'));
await build({
  stdin: {
    contents: `export * from '../icls'; export * from '../../../library-xml/0.0.1/public';`,
    resolveDir: here,
    loader: 'ts',
  },
  bundle: true,
  format: 'esm',
  platform: 'node',
  outfile: join(out, 'read.mjs'),
});
const { attributesIn, elementsOf, readXml, schemeIn } = await import(pathToFileURL(join(out, 'read.mjs')).href);
rmSync(out, { recursive: true });

const files = [];
const rootOf = (clone, path) => {
  const text = read(clone, path);
  files.push([clone, path, createHash('sha256').update(text).digest('hex')]);
  const { root, fault } = readXml(text.trimStart());
  if (fault) {
    throw new Error(`${path}: ${fault.message}`);
  }
  return root;
};

const schemes = SCHEMES.flatMap(path => {
  const root = rootOf(idea, path);
  return (root.name === 'scheme' ? [root] : elementsOf(root)).map(one => schemeIn(one, wanted));
});
for (const [clone, path, ...names] of ADDED) {
  for (const [at, name] of ['Default', 'Darcula'].entries()) {
    const scheme = schemes.find(one => one.name === name);
    scheme.attributes = { ...attributesIn(rootOf(clone, `${path}${names[at]}.xml`), wanted), ...scheme.attributes };
  }
}
/* a line to a key, in the order of the keys, so that a newer copy differs in the lines that changed */
const sorted = held =>
  Object.keys(held)
    .sort((one, other) => (one < other ? -1 : 1))
    .map(key => `${JSON.stringify(key)}: ${spaced(held[key])}`);
/* a look as it is written on its line, with the spaces the formatting of the repository has */
const spaced = look =>
  typeof look === 'string' ? JSON.stringify(look) : JSON.stringify(look, null, 1).replace(/\n\s*/g, ' ');
const block = (held, indent) =>
  held.length ? `{\n${held.map(one => `${indent}  ${one}`).join(',\n')}\n${indent}}` : '{}';
writeFileSync(
  join(here, 'schemes.json'),
  `[\n${schemes
    .map(
      ({ name, parent, colors, attributes }) =>
        `  {\n    "name": ${JSON.stringify(name)},\n${parent ? `    "parent": ${JSON.stringify(parent)},\n` : ''}` +
        `    "colors": ${block(sorted(colors), '    ')},\n    "attributes": ${block(sorted(attributes), '    ')}\n  }`,
    )
    .join(',\n')}\n]\n`,
);

/* the Apache License 2.0 itself is LICENSE-intellij-community.txt, which stays as it is: the LICENSE.txt of that
   repository holds the terms of its builds */
writeFileSync(join(here, 'NOTICE-intellij-community.txt'), read(idea, 'NOTICE.txt'));
writeFileSync(join(here, 'LICENSE-intellij-rust.txt'), read(rust, 'LICENSE'));
const rows = of =>
  files
    .filter(([clone]) => clone === of)
    .map(([, path, hash]) => `| \`${path}\` | \`${hash}\` |`)
    .join('\n');
writeFileSync(
  join(here, 'PROVENANCE.md'),
  `# The color schemes of IntelliJ IDEA

\`schemes.json\` holds the color schemes that come with IntelliJ IDEA, as its sources have them, with the keys of the languages Plicea colors. \`refresh.mjs\` reads them from clones of the two repositories below and writes that file and this one; neither is changed by hand.

From [JetBrains/intellij-community](https://github.com/JetBrains/intellij-community) at commit \`${commitOf(idea)}\`, under the Apache License 2.0 (\`LICENSE-intellij-community.txt\`, with its \`NOTICE-intellij-community.txt\`):

| File | SHA-256 |
| --- | --- |
${rows(idea)}

From [intellij-rust/intellij-rust](https://github.com/intellij-rust/intellij-rust) at commit \`${commitOf(rust)}\`, under the MIT License (\`LICENSE-intellij-rust.txt\`), the colors its Rust support adds:

| File | SHA-256 |
| --- | --- |
${rows(rust)}

What the plugins of Python, YAML, XML and Rust add to a scheme is added to Default and Darcula, on which every other scheme builds, as IntelliJ IDEA does when it starts. The colors for people who see colors differently are left out.
`,
);

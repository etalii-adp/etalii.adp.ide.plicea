/* What the build refuses before it builds: a page that reaches past the storage boundary, a page that imports from the
   program, a name of the example data anywhere but in the examples and its YAML files, a script that draws without a
   template, a template that holds state, a module of the form of a project on disk that leans on where it runs, and
   a page that imports the reader of HTML, a file of the administration portal that is a page of the user portal's
   or a copy of one, a tool that reaches into the page past its interface, and a declaration of a tool that the
   storage reads and that imports something of a page, the relay to GitHub that imports anything of Plicea's, and the
   worker of a clone that imports something of the IDE's window. */
import { readdir, readFile } from 'node:fs/promises';
import { posix } from 'node:path';
import { readText } from './files.mjs';
import { versionless } from './tool-needs.mjs';
import { longIn } from './checks-long.mjs';
import { singleUsesIn } from './checks-single.mjs';
import { RELAY, SERVICE, bare, lineOf, src, tools } from './checks-shared.mjs';
import { admin, hostsIn, importsIn } from './checks-imports.mjs';
import { formIn } from './checks-form.mjs';
import { answersIn, gitReadsIn, isomorphicGitIn, keptIn, openedIn, programGitIn } from './checks-storage.mjs';
import { exampleNames, exampleNamesIn, kindNamesIn, toolNames } from './checks-names.mjs';
import { drawnIn, partWritesIn, partsIn, repaintsIn, templatesIn } from './checks-drawing.mjs';
import { declarationsIn, generatedIn, outsideToolsIn, sharedFoldersIn, toolSideIn } from './checks-tools.mjs';
import { cyclesIn, layersIn, twoWayIn } from './checks-layers.mjs';
import { coreReachesIn, crossingsIn } from './checks-boundary.mjs';

/* the checks the tests ask one by one */
export { exampleNames, kindNamesIn, toolNames } from './checks-names.mjs';
export { declarationsIn, generatedIn, outsideToolsIn, sharedFoldersIn, toolSideIn } from './checks-tools.mjs';
export { cyclesIn, layersIn, twoWayIn } from './checks-layers.mjs';
export { coreReachesIn, crossingsIn } from './checks-boundary.mjs';

/* the tests of one tool, in the tests/ folder of its folder (src/tools/<set>/<tool>/tests/): they are no part of the
   pages, the storage or the program, and are held to none of their rules, as the tests of test/ are not */
const TOOL_TESTS = /^src\/tools\/(?:external\/github|[\w-]+)\/[\w-]+\/tests$/;

/* A tool's files are in the folder of its version (Peter, 2026-12-20): src/tools/<set>/<tool>/<version>/. The rules
   here are about a tool and its parts, whatever its version, so they read every file by where it is without that
   folder, src/tools/<set>/<tool>/..., and every relative import as it reads from there (versionless); what they find
   is said of the file where it really is. Nothing else here knows of versions. */
const SPECIFIER = /(['"])(\.{1,2}\/[^'"\s]*)\1/g;
/* The texts with the version folders of tools taken out of every path and import, so that a check reads the tree as
   if each tool had one version; with the path each plain one stands for. */
function versionlessTexts(texts) {
  const plain = {};
  const real = new Map();
  for (const [file, text] of Object.entries(texts)) {
    const at = versionless(file);
    real.set(at, file);
    plain[at] = text.replace(SPECIFIER, (whole, quote, named) => {
      const reached = versionless(posix.join(posix.dirname(file), named));
      let from = posix.relative(posix.dirname(at), reached);
      if (!from.startsWith('.')) {
        from = './' + from;
      }
      /* only a path that led through a version changes: every other text between quotes is left as it is */
      const same = posix.join(posix.dirname(at), named) === reached;
      return same ? whole : quote + from + (named.endsWith('/') ? '/' : '') + quote;
    });
  }
  return { texts: plain, real };
}

async function files(dir) {
  const found = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = dir + '/' + entry.name;
    if (entry.isDirectory()) {
      if (!TOOL_TESTS.test(versionless(path))) {
        found.push(...(await files(path)));
      }
    } else if (/\.(tsx?|html|css)$/.test(entry.name)) {
      found.push(path);
    }
  }
  return found;
}

/* a text that short is the same as another by chance */
const LEAST = 200;
const said = text => bare(text).replace(/\s+/g, ' ').trim();
/* the files of the administration portal that are a copy, from every file by its path and its text */
export function copiesIn(texts) {
  const found = [];
  const elsewhere = new Map();
  for (const [file, text] of Object.entries(texts)) {
    if (!file.startsWith(admin)) {
      elsewhere.set(said(text), file);
    }
  }
  for (const [file, text] of Object.entries(texts)) {
    const same = file.startsWith(admin) && said(text).length >= LEAST && elsewhere.get(said(text));
    if (same) {
      found.push(`${file}: the text of ${same}, comments aside; what both portals use is in a common folder`);
    }
  }
  return found;
}

/* The rules of one file by itself, in the order what they find is said. Each is handed the file's path from here, its
   text without its comments and the names of the example data, and answers what it finds; a new rule is a function in
   the file of its subject, and a line here. */
const FILE_RULES = [
  hostsIn,
  importsIn,
  keptIn,
  openedIn,
  gitReadsIn,
  isomorphicGitIn,
  programGitIn,
  formIn,
  answersIn,
  drawnIn,
  templatesIn,
  repaintsIn,
  partsIn,
  partWritesIn,
  exampleNamesIn,
];
/* what is wrong with one file, by its path from here and its text; names are the names of the example data */
export function findingsIn(file, source, names) {
  const read = { file, text: bare(source), names };
  return FILE_RULES.flatMap(rule => rule(read));
}

/* What the TypeScript guiding principles of etalii.adp (docs/typescript-guiding-principles.md) ask that no rule of
   the linter holds, as far as Plicea already keeps it (Peter, 2026-12-21): no enum, but a union of string literals or
   an object as const (ADP-ENUM-001), and no type in braces in a @param, where the signature says it (ADP-DOC-002). */
export function guideIn(texts) {
  const found = [];
  for (const [file, text] of Object.entries(texts)) {
    /* the code buf writes from the contract (gen/) is no one's to write */
    if (!/\.tsx?$/.test(file) || file.includes('/gen/')) {
      continue;
    }
    const code = bare(text);
    for (const m of code.matchAll(/^[ \t]*(?:export\s+)?(?:declare\s+)?(?:const\s+)?enum\s+\w+/gm)) {
      found.push(
        `${file}:${lineOf(code, m.index)}: an enum; a union of string literals, or an object as const with its type, says the same in JavaScript (ADP-ENUM-001)`,
      );
    }
    for (const m of text.matchAll(/@param\s*\{/g)) {
      found.push(`${file}:${lineOf(text, m.index)}: a @param names a type; the signature says it (ADP-DOC-002)`);
    }
  }
  return found;
}

/* what a check still allows, by the list of it: checks.<name>.json, without what it says of itself */
async function allowedBy(name) {
  const { $comment: _, ...allowed } = JSON.parse(await readFile(`scripts/checks.${name}.json`, 'utf8'));
  return allowed;
}
/* Runs every check of the boundaries between the core, the tools, the relay and the service, and says what each
   found. */
export async function checkBoundary() {
  const names = await exampleNames();
  const read = {};
  for (const folder of [src, tools, RELAY, SERVICE]) {
    for (const file of await files(folder.replace(/\/$/, ''))) {
      read[file] = await readText(file);
    }
  }
  const { texts, real } = versionlessTexts(read);
  /* a finding starts with the file it is about, which is said where it really is */
  const really = finding => {
    const file = /^[^\s:]+/.exec(finding)?.[0];
    return real.has(file) ? real.get(file) + finding.slice(file.length) : finding;
  };
  const crossing = await allowedBy('boundary');
  const plain = Object.fromEntries(Object.entries(texts).map(([file, text]) => [file, bare(text)]));
  return [
    ...Object.entries(texts).flatMap(([file, text]) => findingsIn(file, text, names)),
    ...copiesIn(texts),
    ...declarationsIn(texts),
    ...toolSideIn(texts),
    ...sharedFoldersIn(texts),
    ...outsideToolsIn(texts),
    ...generatedIn([...Object.keys(texts), ...(await files('test/support/tools'))]),
    ...kindNamesIn(texts, await toolNames(), await allowedBy('names')),
    ...layersIn(texts, await allowedBy('layers')),
    ...cyclesIn(texts),
    ...twoWayIn(texts),
    ...crossingsIn(texts, crossing),
    ...coreReachesIn(texts, crossing),
    ...singleUsesIn(plain, await allowedBy('single')),
    ...longIn(texts, await allowedBy('long')),
    ...guideIn(texts),
  ].map(really);
}

if (process.argv[1]?.endsWith('checks.mjs')) {
  const refused = await checkBoundary();
  for (const one of refused) {
    console.error(one);
  }
  process.exit(refused.length ? 1 : 0);
}

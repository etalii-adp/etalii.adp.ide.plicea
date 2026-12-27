/* The names the shared code may not hold: those of the example data, and those of the tools that can be taken away
   (checks.mjs). */
import { readdir } from 'node:fs/promises';
import { posix } from 'node:path';
import { parse } from 'yaml';
import { exampleData, exampleNamed } from './example.mjs';
import { readText } from './files.mjs';
import { versionOf } from './tool-needs.mjs';
import { OWN_FOLDER, bare, foundAt, inCode, reachedBy, tools, written, example } from './checks-shared.mjs';

/* the names the example data gives its projects, its people and its items, read from the examples and its YAML
   files */
export async function exampleNames() {
  const [{ workspace }, { people, settings }] = await Promise.all([exampleData(), exampleNamed()]);
  const names = new Set([...workspace.projects.map(p => p.name), workspace.user.name, ...people]);
  /* an item is named by the .adp of its folder, or by the entry of its file in the .adp of the folder it is in */
  for (const text of Object.values(settings)) {
    const read = parse(text, { uniqueKeys: false }) ?? {};
    for (const named of [read, ...(read.children ?? [])]) {
      if (named.name) {
        names.add(named.name);
      }
    }
  }
  /* a name of one common word says nothing about where it came from */
  return [...names].filter(n => /\s/.test(n));
}

const pattern = names =>
  new RegExp(
    '(?<![\\w-])(' +
      names
        .map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        .sort((a, b) => b.length - a.length)
        .join('|') +
      ')(?![\\w-])',
    'g',
  );

/* The code that is no one tool's names no tool that can be taken away (etalii.adp spec 110, FR-010): outside the folder of
   a tool (src/tools/<set>/<tool>/) no kind name, tool folder or type of
   a tool that is no system tool stands in quotes or in an import, so that taking a tool's folder away leaves nothing
   that still asks for it. A kind name that is an ordinary word too (page, service, source) is refused only where it
   is compared with a kind, given as one or listed as accepted. The system tools are named in src/core/loader/system.ts, and
   what tools.mjs makes while bundling is in no file. What is still allowed is in checks.names.json, each file with the
   names it may still use and why. */
const ORDINARY = new Set([
  ...['agent', 'code', 'component', 'csharp', 'doc', 'entity', 'environment', 'page', 'python', 'release'],
  ...['service', 'source', 'theme', 'typescript', 'table', 'html', 'markdown', 'queue', 'mind', 'knowledge', 'schema'],
  ...['timeline', 'entity'],
]);
/* the tools that are no one tool's own: the generic designers a kind opens in */
const GENERIC = new Set(['form', 'flow', 'check', 'code']);
/* the names of the folders in a folder, but those that start with _ */
const foldersIn = async folder =>
  (await readdir(folder, { withFileTypes: true }))
    .filter(one => one.isDirectory() && !one.name.startsWith('_'))
    .map(one => one.name);
/* the folders of a set, and those of a folder of tools in it (src/tools/external/github/), which has no tool.ts; each by
   where it is in src/tools */
async function toolFoldersIn(root, set) {
  const folders = [];
  for (const name of await foldersIn(posix.join(root, tools, set))) {
    if (name === 'client' || name === 'service') {
      continue;
    }
    const at = posix.join(set, name);
    folders.push(at);
    if (!versionOf(posix.join(root, tools, at))) {
      folders.push(...(await foldersIn(posix.join(root, tools, at))).map(inner => posix.join(at, inner)));
    }
  }
  return folders;
}
/* What a tool is called, by its folder; nothing for a system tool, and for a folder that is no tool. A tool without a
   kind (etalii.adp spec 113, FR-009) is named by its folder alone, and says on its tool.ts whether it is a system
   tool. */
async function namedBy(root, at) {
  const version = versionOf(posix.join(root, tools, at)) ?? '';
  const text = await readText(posix.join(root, tools, at, version, 'tool.ts')).catch(() => undefined);
  if (text === undefined || /^[ \t]*system: true,/m.test(text)) {
    return undefined;
  }
  const opens = text.match(/^[ \t]*tool: '([^']+)'/m)?.[1];
  return {
    name: text.match(/^[ \t]*name: '([^']+)'/m)?.[1],
    folder: posix.basename(at),
    type: at,
    opens: GENERIC.has(opens) ? undefined : opens,
  };
}
/* The name, folder and type of every tool of every set under src/tools, as the checks of names compare them. */
export async function toolNames(root = '.') {
  const named = [];
  for (const set of await foldersIn(posix.join(root, tools))) {
    for (const at of await toolFoldersIn(root, set)) {
      const one = await namedBy(root, at);
      if (one) {
        named.push(one);
      }
    }
  }
  return named;
}

/* a word that names a kind only where it is compared with one, given as one or listed as accepted */
const AS_KIND =
  /(?:\bkind(?:\.name)?\s*[!=]==\s*|\bkind:\s*|\b(?:kindNamed|kind)\(\s*)'([a-z-]+)'|\b(?:accepts|takes):\s*\[([^\]]*)\]/g;
const AS_TOOL = /(?:\btool\s*[!=]==\s*|\btool:\s*|\b(?:ofTool|kindsOf)\(\s*)'([a-z-]+)'/g;
/* The tools that can be taken away, found by any of the ways a text may name one. */
class Tools {
  #names;
  #folders;
  #types;
  /* the name of what a kind opens in, where that is its own tool and no generic designer */
  #opened;
  constructor(named) {
    this.#names = new Map(named.map(one => [one.name, one]));
    this.#folders = new Map(named.map(one => [one.folder, one]));
    this.#types = new Map(named.map(one => [one.type, one]));
    this.#opened = new Map(named.filter(one => one.opens).map(one => [one.opens, one]));
  }
  of(what) {
    return this.#names.get(what) ?? this.#folders.get(what) ?? this.#types.get(what) ?? this.#opened.get(what);
  }
  /* whether a word in quotes names a tool, wherever it stands */
  #isName(word) {
    if (this.#types.has(word) || (this.#folders.has(word) && word.includes('-'))) {
      return true;
    }
    const known = this.#names.has(word) ? !GENERIC.has(word) : this.#opened.has(word);
    return known && !ORDINARY.has(word);
  }
  /* the names in quotes */
  *#quoted(text) {
    for (const m of text.matchAll(/'([a-z][a-z-]*(?:\/[a-z][\w-]*)?)'/g)) {
      if (this.#isName(m[1])) {
        yield [m.index, m[1]];
      }
    }
  }
  /* the names that are ordinary words too, where they stand as a kind or as what a kind opens in */
  *#inPlace(text) {
    for (const m of text.matchAll(AS_KIND)) {
      const listed = m[1] ? [m[1]] : [...(m[2] ?? '').matchAll(/'([a-z-]+)'/g)].map(one => one[1]);
      yield* listed.filter(word => ORDINARY.has(word) && this.#names.has(word)).map(word => [m.index, word]);
    }
    for (const m of text.matchAll(AS_TOOL)) {
      if (ORDINARY.has(m[1]) && this.#opened.has(m[1]) && !GENERIC.has(m[1])) {
        yield [m.index, m[1]];
      }
    }
  }
  /* the tools whose folders are imported from */
  *#imported(file, text) {
    for (const m of text.matchAll(/\bfrom\s+'([^']+)'|\bimport\(\s*'([^']+)'/g)) {
      const to = reachedBy(file, m[1] ?? m[2]);
      const folder = to.match(/^src\/tools\/(?:external\/github|[\w-]+)\/([\w-]+)(\/|$)/)?.[1];
      if (this.#folders.has(folder)) {
        yield [m.index, folder];
      }
    }
  }
  /* every name of a tool in a text, with where it stands: in quotes, as a kind, as what a kind opens in, and in an
     import */
  *in(file, text) {
    yield* this.#quoted(text);
    yield* this.#inPlace(text);
    yield* this.#imported(file, text);
  }
}
/* the exceptions that are no longer needed, which go from the list, so that it only shrinks */
const needless = (texts, allowed) =>
  Object.entries(allowed).flatMap(([file, { names }]) => {
    const text = bare(texts[file] ?? '');
    return names
      .filter(name => !text.includes(name))
      .map(name => `checks.names.json: ${file} no longer names ${name}; take it off the list`);
  });
/* whether a file is code that is no one tool's, and is written by hand */
const isShared = file => /\.tsx?$/.test(file) && inCode(file) && !OWN_FOLDER.test(file) && !file.includes('/gen/');
/* Where code that is no one tool's names a tool that can be taken away, other than where checks.names.json allows
   it. */
export function kindNamesIn(texts, named, allowed = {}) {
  const found = [];
  const known = new Tools(named);
  for (const file of Object.keys(texts).filter(isShared)) {
    const text = bare(texts[file]);
    const may = new Set(allowed[file]?.names);
    for (const [index, what] of known.in(file, text)) {
      if (!may.has(what)) {
        const says = `names ${what}, of the tool src/tools/${known.of(what).type}, which can be taken away; what a kind does differently, its tool declares`;
        found.push(foundAt(file, text, index, says));
      }
    }
  }
  return [...found, ...needless(texts, allowed)];
}
/* a name of the example data outside the examples and what is written of them */
export function exampleNamesIn({ file, text, names }) {
  return names.length && !written.some(dir => file.startsWith(dir))
    ? [...text.matchAll(pattern(names))].map(m =>
        foundAt(
          file,
          text,
          m.index,
          `"${m[0]}" is a name of the example data, outside examples/ and the YAML files of ${example}`,
        ),
      )
    : [];
}

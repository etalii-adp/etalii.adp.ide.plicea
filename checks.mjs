/* What the build refuses before it builds: a page that reaches past the storage boundary, a page that imports from the
   program, a name of the example data anywhere but in the examples and its YAML files, a script that draws without a
   template, a template that holds state, a module of the form of a project on disk that leans on where it runs, and
   a page that imports the reader of HTML, and a file of the administration portal that is a page of the user portal's
   or a copy of one. */
import { readdir, readFile } from 'node:fs/promises';
import { posix } from 'node:path';
import { parse } from 'yaml';
import { exampleData } from './example.mjs';

const src = 'src';
const storage = 'src/storage/';
const example = 'src/storage/backends/_example/';
/* what the build writes: the code of the contract, and the example data as its YAML files have it */
const written = [storage + 'gen/', example + 'gen/'];

async function files(dir) {
  const found = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = dir + '/' + entry.name;
    if (entry.isDirectory()) found.push(...(await files(path)));
    else if (/\.(tsx?|html|css)$/.test(entry.name)) found.push(path);
  }
  return found;
}
/* a source without its comments, with every line still on its own line number */
const bare = text =>
  text
    .replace(/\/\*[\s\S]*?\*\//g, c => c.replace(/[^\n]/g, ' '))
    .replace(/<!--[\s\S]*?-->/g, c => c.replace(/[^\n]/g, ' '));
const lineOf = (text, at) => text.slice(0, at).split('\n').length;

/* What only the storage may use: what a browser keeps, and every way of reaching a network or another tab. */
const KEPT =
  /\b(localStorage|sessionStorage|indexedDB|WebSocket|BroadcastChannel|EventSource|XMLHttpRequest)\b|(?<![.\w])fetch\(|navigator\.(locks|storage|sendBeacon)/g;
/* The modules of the storage a page may import: the stores, what is kept in this browser, the making of ids, and what
   a page and the storage both go by: the rules of the hierarchy, and small things done to a text. */
const OPEN = new Set(['storage', 'storage/index', 'storage/local', 'storage/ids', 'storage/rules', 'storage/text']);

/* the names the example data gives its projects, its people and its items, read from the examples and its YAML
   files */
export async function exampleNames() {
  const { workspace, git, knowledge, examples, administration } = await exampleData();
  const names = new Set([...workspace.projects.map(p => p.name), ...git.people, ...knowledge.project.git.people]);
  /* an item is named by the .adp of its folder, or by the entry of its file in the .adp of the folder it is in */
  for (const [path, text] of [...Object.entries(examples), ...Object.entries(administration)]) {
    if (path !== '.adp' && !path.endsWith('/.adp')) continue;
    const settings = parse(text, { uniqueKeys: false }) ?? {};
    for (const named of [settings, ...(settings.children ?? [])]) if (named.name) names.add(named.name);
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

/* What a script draws is in the template file beside it. A script that sets the HTML of an element itself draws without
   one. */
const DRAWN = /\.(innerHTML|outerHTML|insertAdjacentHTML)\b/g;
/* A template says what something looks like, and asks for what a click does through what it is handed. It holds no
   state and changes none: not the state of the page, not the storage, not what is open or drawn. */
const HELD = /^import\s+(?!type\b)[^;]*?from\s+'(?:[^']*\/)?(state|storage|repaint|open)'/gm;

/* The form of a project on disk is read and written by the storage in the page and by the program on a computer
   alike, so its modules know neither: they import each other, the rules and the ids both sides go by, and the reader
   of YAML. Nothing of Node, of a browser's page or of a backend. The shape of a document that is kept in the form
   itself (a knowledge table) is the shape its tool has, so that one may be imported, as a type and as nothing else.

   One module of the form reads HTML, with a parser that is for Node (spec 099, research R4): it alone imports the
   parser, the program and the build import it, and no page does, so that no page's bundle holds the parser. */
const disk = storage + 'disk/';
const FORM = /^(\.\/[\w-]+|\.\.\/(rules|ids)|yaml)$/;
const HTML_READER = disk + 'page-html';
const HTML_PARSER = 'parse5';
const SHAPES = /\bimport\s+type\s+\{[^}]*\}\s+from\s+'\.\.\/documents'/g;
const IMPORTED = /(?:from|import)\s+'([^']+)'|(?:import|require)\(\s*'([^']+)'\s*\)/g;

/* The program on a person's computer is built from workspace/, beside the pages. It imports what the pages are made
   of; a page imports nothing of it, so that no page holds what reads a disk or keeps an account (research R15). */
const program = 'workspace';

/* The administration portal is drawn by what the user portal is drawn by (spec 101, SC-008): what both use is in a
   common folder, and the portal's own folder holds what is its own. So nothing there imports from a page of the user
   portal, and no file there has the text of a file elsewhere, its comments and its blank space aside. */
const admin = 'src/admin/';
const USER_PAGES = ['src/ide/', 'src/projects/', 'src/login/', 'src/wizard/'];
/* a text that short is the same as another by chance */
const LEAST = 200;
const said = text => bare(text).replace(/\s+/g, ' ').trim();
/* the files of the administration portal that are a copy, from every file by its path and its text */
export function copiesIn(texts) {
  const found = [];
  const elsewhere = new Map();
  for (const [file, text] of Object.entries(texts)) if (!file.startsWith(admin)) elsewhere.set(said(text), file);
  for (const [file, text] of Object.entries(texts)) {
    const same = file.startsWith(admin) && said(text).length >= LEAST && elsewhere.get(said(text));
    if (same) found.push(`${file}: the text of ${same}, comments aside; what both portals use is in a common folder`);
  }
  return found;
}

/* what is wrong with one file, by its path from here and its text; names are the names of the example data */
export function findingsIn(file, source, names) {
  const found = [];
  const text = bare(source);
  for (const m of text.matchAll(IMPORTED)) {
    const named = m[1] ?? m[2];
    const reached = named.startsWith('.') ? posix.join(posix.dirname(file), named) : '';
    if (reached === program || reached.startsWith(program + '/'))
      found.push(`${file}:${lineOf(text, m.index)}: a page imports ${named}, which is the program's; no page holds it`);
    if (file.startsWith(admin) && USER_PAGES.some(page => (reached + '/').startsWith(page)))
      found.push(
        `${file}:${lineOf(text, m.index)}: the administration portal imports ${named}, a page of the user portal; what both use is in a common folder`,
      );
    if (reached.replace(/\.ts$/, '') === HTML_READER)
      found.push(
        `${file}:${lineOf(text, m.index)}: a page imports ${named}, which reads HTML with a parser for Node; no page holds it`,
      );
  }
  if (!file.startsWith(storage)) {
    for (const m of text.matchAll(KEPT))
      found.push(`${file}:${lineOf(text, m.index)}: ${m[0].replace('(', '')} is used outside ${storage}`);
    for (const m of text.matchAll(/from\s+'([^']*\/)?(storage(?:\/[\w./-]+)?)'/g))
      if (!OPEN.has(m[2]))
        found.push(`${file}:${lineOf(text, m.index)}: a page imports ${m[2]}; pages read through storage/index`);
  }
  if (file.startsWith(disk))
    for (const m of text.replace(SHAPES, shape => shape.replace(/[^\n]/g, ' ')).matchAll(IMPORTED))
      if (!FORM.test(m[1] ?? m[2]) && !(file === HTML_READER + '.ts' && (m[1] ?? m[2]) === HTML_PARSER))
        found.push(
          `${file}:${lineOf(text, m.index)}: the form of a project on disk imports ${m[1] ?? m[2]}; it knows neither Node nor a page`,
        );
  if (file.endsWith('.ts') && !file.startsWith(storage))
    for (const m of text.matchAll(DRAWN))
      found.push(`${file}:${lineOf(text, m.index)}: a script sets ${m[1]}; what it draws belongs in its template file`);
  if (file.endsWith('.tsx'))
    for (const m of text.matchAll(HELD))
      found.push(
        `${file}:${lineOf(text, m.index)}: a template imports ${m[1]}; it is handed what it shows and what it can ask for`,
      );
  if (names.length && !written.some(dir => file.startsWith(dir)))
    for (const m of text.matchAll(pattern(names)))
      found.push(
        `${file}:${lineOf(text, m.index)}: "${m[0]}" is a name of the example data, outside examples/ and the YAML files of ${example}`,
      );
  return found;
}

export async function checkBoundary() {
  const found = [];
  const names = await exampleNames();
  const texts = {};
  for (const file of await files(src)) texts[file] = await readFile(file, 'utf8');
  for (const [file, text] of Object.entries(texts)) found.push(...findingsIn(file, text, names));
  return [...found, ...copiesIn(texts)];
}

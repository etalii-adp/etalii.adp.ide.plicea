/* Writes the gatherers of the tools of the user portal (src/tools/adp/tools-*.ts, src/tools/adp/client/tools-*.ts and
   src/tools/adp/service/tools-*.ts) from the tools' folders: node tools.mjs. The user portal's tools are those of
   ADP's set, src/tools/adp/, and of the GitHub set, src/tools/github/, for formats of GitHub's ecosystem (etalii.adp
   spec 112); the gatherers of both are written in ADP's set, and a tool of either is laid out the same way, under its
   own set's folder where src/tools/adp/<tool>/ is named below. A tool is added by adding its folder and
   removed by removing it; no other file names it. A tool's folder holds what the page alone reads in client/, what the
   service alone reads in service/, and what both read beside them; a gatherer is placed the same way in the folder of
   the set. What a tool offers is what its folder holds:

   src/tools/adp/<tool>/disk/tools-kind.ts                        kind, at (its place in the catalogue), offered (its
                                                                  place among the tools a team thinks with, where the
                                                                  wizard offers it)
   src/tools/adp/<tool>/disk/tools-relations.yml                  parents, the tools an element of it can be placed in:
                                                                  the one place a relation is said (tools-relations.ts
                                                                  and the accepts of each tools-settings-schema.json
                                                                  are written from them)
   src/tools/adp/<tool>/disk/tools-starter.ts                     starter, what a new item of it starts with
   src/tools/adp/<tool>/disk/tools-wizard.ts                      wizard, what it brings to the New Project wizard
   src/tools/adp/<tool>/disk/tools-disk.ts                        form (an .adp of its own) or folder (the files of a
                                                                  folder), and unnamed where a file that names no kind
                                                                  is read by it
   src/tools/adp/<tool>/disk/tools-html.ts                        reader, the reader of its folder that reads with a
                                                                  parser for Node
   src/tools/adp/<tool>/tools-document.ts                         the shape of its document
   src/tools/adp/<tool>/service/collaborate/tools-collaborate.ts  form, how a collaboration shares its document
   src/tools/adp/<tool>/service/inside/tools-inside.ts            form, how its document holds the items under one of
                                                                  its items (an ontology model its entity types)
   src/tools/adp/<tool>/client/tools-view.ts                      view, shows, and what else the page knows before it
                                                                  opens
   src/tools/adp/<tool>/client/tools-reads.ts                     reads, what keeps it from reading a document
   src/tools/adp/<tool>/client/tools-properties.ts                properties, the group of an item of it; linked, what a
                                                                  link says
   src/tools/adp/<tool>/client/tools-language.ts                  language, what the code editor highlights its files as

   The gatherers are written, never edited: .gitignore and .prettierignore name them, and npm run generate writes
   them before the type check and the build. --check writes nothing and fails where one differs from what it would
   write. */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { format } from 'prettier';
import { parse } from 'yaml';

const SET = 'src/tools/adp';
/* the sets whose tools the gatherers of SET gather: ADP's own, and the GitHub set */
const SETS = [SET, 'src/tools/github'];
/* what is in the folder of the set and is no tool: the gatherers of each side */
const SIDES = new Set(['client', 'service']);
const HEADER =
  "/* Written by tools.mjs from the folders of the tools: never edit it, add or remove a tool's folders. */\n";

const read = path => (existsSync(path) ? readFileSync(path, 'utf8') : undefined);
/* what a module exports under a name, by a const, a function or a re-export */
const exports = (text, name) =>
  !!text &&
  (new RegExp(`^export (const|function|async function) ${name}\\b`, 'm').test(text) ||
    new RegExp(`^export \\{[^}]*\\bas ${name}\\b[^}]*\\}`, 'm').test(text));
const numberOf = (text, name) => Number(text.match(new RegExp(`^export const ${name} = (\\d+);`, 'm'))?.[1]);

/* every tool of the sets: its folder, the folder of its set from the root and on disk, the name its kind says it has,
   and where it stands */
function tools(root = '.') {
  const found = [];
  const seen = new Map();
  for (const set of SETS)
    for (const folder of existsSync(join(root, set))
      ? readdirSync(join(root, set), { withFileTypes: true })
          .filter(one => one.isDirectory() && !SIDES.has(one.name))
          .map(one => one.name)
          .sort()
      : []) {
      if (seen.has(folder)) throw new Error(`${seen.get(folder)} and ${set} both have a tool ${folder}`);
      seen.set(folder, set);
      found.push(tool(join(root, set), set, folder));
    }
  check(found);
  checkSystem(found, root);
  return found;
}
/* the path of a tool's folder from the folder of the gatherers of SET */
const placed = one => posix.relative(SET, `${one.set}/${one.folder}`);
/* what a gatherer in the folder of SET (side '') or in its client/ or service/ folder imports a file of a tool as */
const fromGatherer = (one, file, side) => {
  const path = posix.join(side ? '..' : '.', placed(one), file);
  return path.startsWith('.') ? path : `./${path}`;
};

/* a tool of a set, from its folder's tools-kind.ts */
function tool(dir, set, folder) {
  const kind = read(join(dir, folder, 'disk/tools-kind.ts'));
  if (!kind) throw new Error(`${folder} has no disk/tools-kind.ts: a tool's folder says what kind it is of there`);
  const name = kind.match(/^\s*name: '([^']+)'/m)?.[1];
  const at = numberOf(kind, 'at');
  if (!name || !Number.isFinite(at)) throw new Error(`${folder}/disk/tools-kind.ts names no kind, or no place (at)`);
  /* the kinds a new one of it takes, as its kind names them */
  const takes = [...(kind.match(/^\s*takes: \[([^\]]*)\]/m)?.[1] ?? '').matchAll(/'([^']+)'/g)].map(one => one[1]);
  const system = /^\s*system: true,/m.test(kind);
  return { folder, set, dir, name, at, offered: numberOf(kind, 'offered'), type: `adp/${folder}`, takes, system };
}
/* the types of the system tools, as src/tools/system.ts names them: the tools that cannot be taken away */
function systemTypes(root) {
  const text = read(join(root, 'src/tools/system.ts')) ?? '';
  return [...text.matchAll(/^export const \w+_TYPE = '([^']+)';/gm)].map(one => one[1]);
}
/* A tool that says it is a system tool is one that system.ts names, and every system tool of these sets has its
   folder: a system tool cannot be taken away, and one that is not named there could be taken away unseen. */
function checkSystem(found, root) {
  const named = systemTypes(root).filter(type => type.startsWith('adp/'));
  for (const one of found)
    if (one.system && !named.includes(one.type))
      throw new Error(`${one.folder} says system: true, and src/tools/system.ts does not name ${one.type}`);
  for (const type of named)
    if (!found.some(one => one.type === type))
      throw new Error(
        `${type} is a system tool (src/tools/system.ts) and has no folder: a system tool cannot be taken away`,
      );
  for (const one of found)
    if (named.includes(one.type) && !one.system)
      throw new Error(
        `${one.folder} is a system tool (src/tools/system.ts) and its tools-kind.ts does not say system: true`,
      );
}
function check(found) {
  for (const [key, of] of [
    ['name', one => one.name],
    ['at', one => one.at],
  ]) {
    const seen = new Map();
    for (const one of found) {
      if (seen.has(of(one))) throw new Error(`${seen.get(of(one))} and ${one.folder} have the same ${key}`);
      seen.set(of(one), one.folder);
    }
  }
  return found;
}

/* What can be placed in what, read from the one place each tool says it: the parents of its tools-relations.yml. A
   tool that is named and is not there (it was removed) is passed over. What a tool allows as its children is what
   names it as a parent, so nothing says a relation twice; what a kind takes when it is new (the takes of its
   tools-kind.ts) is held to it here. */
function relations(all) {
  const types = all.map(one => one.type);
  const parents = {};
  for (const one of all) {
    const path = join(one.dir, one.folder, 'disk/tools-relations.yml');
    const said = parse(read(path) ?? '');
    const side = said?.parents;
    if (said?.tool !== one.type || !side || Array.isArray(side.allowed) === Array.isArray(side.disallowed))
      throw new Error(`${path} does not name ${one.type} with the parents that are allowed, or those that are not`);
    parents[one.type] = types.filter(type =>
      side.allowed ? side.allowed.includes(type) : !side.disallowed.includes(type),
    );
  }
  const children = Object.fromEntries(types.map(type => [type, types.filter(child => parents[child].includes(type))]));
  const named = new Map(all.map(one => [one.name, one.type]));
  for (const one of all)
    for (const taken of one.takes) {
      const type = named.get(taken);
      if (type && !children[one.type].includes(type))
        throw new Error(
          `${one.folder} takes ${taken} (disk/tools-kind.ts), and ${type.slice('adp/'.length)}/disk/tools-relations.yml does not allow ${one.type} as a parent`,
        );
    }
  return { parents, children };
}

/* A tool's settings schema names what a level of it may say it takes (accepts) as the tools its relations allow in it,
   or as those they do not; a file is in a folder without being taken. The names it has are kept in their order, those
   that are no longer allowed leave, and new ones follow. Answers the schema as it is to be written, or undefined
   where it says nothing of what is taken or is as it should be. */
const FILE = 'adp/structure-file';
function accepting(text, type, { children }, types) {
  const schema = JSON.parse(text);
  const items = schema.properties?.accepts?.items;
  const list = items?.enum ?? items?.not?.enum;
  if (!list) return undefined;
  const taken = children[type].filter(child => child !== FILE);
  const wanted = items.enum ? taken : types.filter(one => !taken.includes(one));
  const next = [...list.filter(one => wanted.includes(one)), ...wanted.filter(one => !list.includes(one))];
  if (next.length === list.length && next.every((one, at) => one === list[at])) return undefined;
  if (items.enum) items.enum = next;
  else items.not.enum = next;
  return JSON.stringify(schema, null, 2) + '\n';
}

/* the tools whose file in their folder exports a name, with the identifier each is imported as from a gatherer in
   the folder of the set (side '') or in its client/ or service/ folder */
const having = (all, file, name, side = '') =>
  all
    .filter(one => exports(read(join(one.dir, one.folder, file)), name))
    .map(one => ({
      ...one,
      id: `${name}_${one.name}`,
      from: fromGatherer(one, file.replace(/\.tsx?$/, ''), side),
    }));
const imports = (list, name) => list.map(one => `import { ${name} as ${one.id} } from '${one.from}';`).join('\n');
const record = list => list.map(one => `  ${JSON.stringify(one.name)}: ${one.id},`).join('\n');
const byType = list => list.map(one => `  ${JSON.stringify(one.type)}: ${one.id},`).join('\n');

function gatherers(all, related) {
  const files = {};
  /* a gatherer of what both sides read is in the folder of the set, one of one side in its client/ or service/ */
  const both = (file, text) => (files[`${SET}/${file}`] = HEADER + text);
  const service = (file, text) => (files[`${SET}/service/${file}`] = HEADER + text);
  const client = (file, text) => (files[`${SET}/client/${file}`] = HEADER + text);

  const kinds = having(all, 'disk/tools-kind.ts', 'kind').sort((a, b) => a.at - b.at);
  const offered = kinds.filter(one => Number.isFinite(one.offered)).sort((a, b) => a.offered - b.offered);
  both(
    'tools-kinds.ts',
    `/* Every tool of ADP as the catalogue has it, in the order of the catalogue (the at of each tools-kind.ts). */
import type { ToolKind } from '../kind';
${imports(kinds, 'kind')}

export const KINDS = [
${kinds.map(one => `  ${one.id},`).join('\n')}
] as const satisfies readonly ToolKind[];

/* the tools a team thinks with, in the order the New Project wizard offers them (the offered of each tools-kind.ts) */
export const OFFERED = [
${offered.map(one => `  ${one.id},`).join('\n')}
] as const;
`,
  );

  const listed = of => all.map(one => `  ${JSON.stringify(one.type)}: ${JSON.stringify(of[one.type])},`).join('\n');
  both(
    'tools-relations.ts',
    `/* What an element of each tool of this set can be placed in, and what can be placed in it, by the tool (the type of
   its kind without a version): from the parents each tool names in its disk/tools-relations.yml, which is the one
   place a relation is said. src/tools/relations.ts reads them. */
export const PARENTS: Readonly<Record<string, readonly string[]>> = {
${listed(related.parents)}
};

export const CHILDREN: Readonly<Record<string, readonly string[]>> = {
${listed(related.children)}
};
`,
  );

  const wizards = having(all, 'disk/tools-wizard.ts', 'wizard');
  both(
    'tools-wizard.ts',
    `/* What the tools of this set bring to the New Project wizard (src/tools/kind.ts, WizardPart): the options they are
   chosen by, the languages they name projects and files in, and their recipes, each from the disk/tools-wizard.ts of its
   tool. src/service/backends/common/catalogue/wizard.ts reads them. */
import type { WizardPart } from '../kind';
${imports(wizards, 'wizard')}

export const WIZARD: readonly WizardPart[] = [
${wizards.map(one => `  ${one.id},`).join('\n')}
];
`,
  );

  const starters = having(all, 'disk/tools-starter.ts', 'starter');
  both(
    'tools-starters.ts',
    `/* What a new item starts with, by its kind: each from the folder of its tool. A kind that is not named here starts with
   nothing, and its tool says so itself. */
${imports(starters, 'starter')}

export const STARTERS: Record<string, (name: string) => unknown> = {
${record(starters)}
};
`,
  );

  const forms = having(all, 'disk/tools-disk.ts', 'form');
  const folders = having(all, 'disk/tools-disk.ts', 'folder');
  const unnamed = having(all, 'disk/tools-disk.ts', 'unnamed');
  if (unnamed.length > 1) throw new Error(`${unnamed.map(one => one.folder).join(' and ')} both read unnamed files`);
  both(
    'tools-disk.ts',
    `/* The forms on disk of the tools of this set (src/tools/disk.ts), each from the disk/ folder of its tool:
   those that keep a document as an .adp of its own, and those that keep it as the files of a folder, by the type of
   their kind. src/service/disk/document.ts and src/service/disk/folder.ts read them, with those of the other sets.
   Nothing of a tool is handed on here but its form: what reads or writes a tool's document asks the form. */
import type { DiskForm, FolderForm } from '../disk';
${imports(forms, 'form')}
${imports(folders, 'folder')}

export const FORMS: Readonly<Record<string, DiskForm<unknown>>> = {
${forms.map(one => `  ${JSON.stringify(one.type)}: ${one.id} as DiskForm<unknown>,`).join('\n')}
};

/* what a file that names no kind of these is read as, where a tool reads it (its tools-disk.ts says unnamed) */
export const UNNAMED: string | undefined = ${unnamed.length ? JSON.stringify(unnamed[0].type) : 'undefined'};

export const FOLDERS: Readonly<Record<string, FolderForm<unknown>>> = {
${folders.map(one => `  ${JSON.stringify(one.type)}: ${one.id} as FolderForm<unknown>,`).join('\n')}
};
`,
  );

  const readers = having(all, 'disk/tools-html.ts', 'reader');
  both(
    'tools-html.ts',
    `/* The readers of the tools of this set whose documents are the files of a folder (src/tools/disk.ts,
   FolderReader), by the type of their kind, gathered apart from the rest of the forms on disk because a reader may
   read with a parser for Node (spec 099, research R4): the program and the build import them, and no page does
   (checks.mjs). */
import type { FolderReader } from '../disk';
${imports(readers, 'reader')}

export const READERS: Readonly<Record<string, FolderReader<unknown>>> = {
${readers.map(one => `  ${JSON.stringify(one.type)}: ${one.id} as FolderReader<unknown>,`).join('\n')}
};
`,
  );

  const shared = having(all, 'service/collaborate/tools-collaborate.ts', 'form', 'service');
  service(
    'tools-collaborate.ts',
    `/* The tools of this set whose documents a collaboration shares (spec 102), each with how it is shared: from the
   collaborate/ folder of its tool. src/storage/collaborate/forms.ts reads them. */
import type { SharedForm } from '../../../storage/collaborate/forms';
${imports(shared, 'form')}

export const SHARED: readonly SharedForm[] = [
${shared.map(one => `  ${one.id},`).join('\n')}
];
`,
  );

  const inside = having(all, 'service/inside/tools-inside.ts', 'form', 'service');
  service(
    'tools-inside.ts',
    `/* The tools of this set whose documents hold items of their own, each with how it holds them, by the type of their
   kind: from the inside/ folder of its tool (src/tools/service/inside.ts). src/tools/service/insides.ts reads them. */
import type { InsideForm } from '../../service/inside';
${imports(inside, 'form')}

export const INSIDE: Readonly<Record<string, InsideForm<unknown>>> = {
${inside.map(one => `  ${JSON.stringify(one.type)}: ${one.id} as InsideForm<unknown>,`).join('\n')}
};
`,
  );

  const views = all
    .filter(one => read(join(one.dir, one.folder, 'client/tools-view.ts')))
    .map(one => ({ ...one, id: `view_${one.name}`, from: fromGatherer(one, 'client/tools-view', 'client') }));
  client(
    'tools-views.ts',
    `import type { KINDS } from '../tools-kinds';
${views.map(one => `import * as ${one.id} from '${one.from}';`).join('\n')}
import type { VNode } from 'preact';
import { type DocMode, type KeptView, type Tool, type ToolSetting } from '../../../client/common/tool/kit';

/* the kinds that open in a tool */
type Opening = Extract<(typeof KINDS)[number], { tool: string }>['name'];

/* what the folder of a tool says of how it shows: its view, the ways it shows in, and where it keeps one of them */
interface Shows {
  view: Tool;
  shows: readonly Exclude<DocMode, 'editor'>[];
  /* of whatever document the tool has: the tool reads its own, and nobody else reads one through this */
  kept?: KeptView<any>;
  /* whether it shows its text itself, as something else than what is kept of it */
  ownText?: boolean;
  /* the file of its folder that is its text, where it is kept as more files than one and its text is one of them */
  textFile?: string;
  /* the small picture on the card of an item of it on a canvas, where the tool draws one of its own */
  thumb?: () => VNode;
  /* the settings of its own, which the Settings dialog shows */
  settings?: readonly ToolSetting[];
}

const VIEWS: Record<Opening, Shows> = {
${record(views)}
};

const of = (kind: string): Shows | undefined => (VIEWS as Record<string, Shows | undefined>)[kind];
/* the view of a kind; a kind that opens in no tool has none */
export const viewOf = (kind: string): Tool | undefined => of(kind)?.view;
/* the ways a kind shows in its tool, in the order of their buttons */
export const showsOf = (kind: string): Shows['shows'] => of(kind)?.shows ?? [];
/* where a kind keeps one of them in its document, if it does */
export const keptOf = (kind: string): Shows['kept'] => of(kind)?.kept;
/* whether the tool of a kind shows its text itself */
export const ownTextOf = (kind: string): boolean => !!of(kind)?.ownText;
/* the file of its folder that the text of a kind is, where its tool names one */
export const textFileOf = (kind: string): string | undefined => of(kind)?.textFile;
/* the small picture of a kind's tool on the card of an item on a canvas, where the tool draws one */
export const thumbOf = (kind: string): (() => VNode) | undefined => of(kind)?.thumb;
/* the settings the tool of a kind has of its own, where it has any */
export const settingsOf = (kind: string): readonly ToolSetting[] => of(kind)?.settings ?? [];
`,
  );

  const reads = having(all, 'client/tools-reads.ts', 'reads');
  both(
    'tools-reads.ts',
    `/* What keeps a tool from reading a document, by its kind: each from the folder of its tool. A kind whose tool reads
   real files that are JSON and is not the text editor is named here; the document of any other kind is not looked at.
   A document that is an .adp of its own is read by the form on disk (src/service/disk/document.ts), which says what
   is wrong with its file; a kind whose tool does not read everything that form reads is named here too, and is handed
   the document the form read. */
${imports(reads, 'reads')}

/* the first member that is not what the tool reads, by its path and in words, or undefined where it reads the
   document */
export const READS: Record<string, (document: unknown) => string | undefined> = {
${record(reads)}
};
`,
  );

  const documents = all.filter(one => read(join(one.dir, one.folder, 'tools-document.ts')));
  both(
    'tools-documents.ts',
    `/* The shape of what each tool keeps of an item, where no other tool keeps the same: each from the folder of its tool. */
${documents.map(one => `export type * from '${fromGatherer(one, 'tools-document', '')}';`).join('\n')}
${documents.length ? '' : 'export {};\n'}`,
  );

  const properties = having(all, 'client/tools-properties.ts', 'properties', 'client');
  const linked = having(all, 'client/tools-properties.ts', 'linked', 'client');
  if (linked.length > 1) throw new Error(`${linked.map(one => one.folder).join(' and ')} both say what a link is`);
  client(
    'tools-properties.ts',
    `${imports(properties, 'properties')}
${imports(linked, 'linked')}
import { type Item, type PropGroup } from '../../../client/common/tool/kit';

const PROPERTIES: Record<string, (item: Item) => PropGroup | false> = {
${record(properties)}
};

/* what a link says of itself; it shows as the element it leads to, so it is asked of an item of any kind */
export const linkedOf = ${linked.length ? `(item: Item): PropGroup | false => ${linked[0].id}(item)` : '(_item: Item): PropGroup | false => false'};
/* the group of an item that is of its kind alone, where its tool has one */
export const propertiesOf = (item: Item): PropGroup | false =>
  Object.hasOwn(PROPERTIES, item.kind) && PROPERTIES[item.kind](item);
`,
  );

  const languages = having(all, 'client/tools-language.ts', 'language', 'client');
  client(
    'tools-languages.ts',
    `/* The languages the code editor highlights a text as: each from the folder of the tool of its files. A file is of the
   language its name ends as. */
import type { Language } from '../../client/language';
${imports(languages, 'language')}

export const LANGUAGES: readonly Language[] = [${languages.map(one => one.id).join(', ')}];
`,
  );
  return files;
}

/* writes the gatherers of the set whose folders are under root, or, with check, answers those that differ */
export async function writeGatherers({ root = '.', check = false } = {}) {
  const all = tools(root);
  const options = JSON.parse(readFileSync(join(root, '.prettierrc.json'), 'utf8'));
  const differ = [];
  const related = relations(all);
  const types = all.map(one => one.type);
  for (const one of all) {
    const file = `${one.set}/${one.folder}/disk/tools-settings-schema.json`;
    const text = read(join(root, file));
    const next = text && accepting(text, one.type, related, types);
    if (!next) continue;
    if (check) differ.push(file);
    else writeFileSync(join(root, file), next);
  }
  for (const [file, text] of Object.entries(gatherers(all, related))) {
    const formatted = await format(text, { ...options, parser: 'typescript', filepath: file });
    const path = join(root, file);
    if (read(path) === formatted) continue;
    if (check) differ.push(file);
    else {
      /* the client/ and service/ folders of a set hold nothing but gatherers, which are not in the repository, so a
         fresh checkout has neither */
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, formatted);
    }
  }
  return differ;
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('tools.mjs')) {
  const check = process.argv.includes('--check');
  const differ = await writeGatherers({ check });
  if (differ.length) {
    console.error(
      `These files differ from what the folders of the tools say; run node tools.mjs:\n  ${differ.join('\n  ')}`,
    );
    process.exit(1);
  }
}

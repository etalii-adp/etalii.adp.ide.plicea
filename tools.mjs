/* Writes the gatherers of the tools of ADP's set (src/client/tools/adp/tools-*.ts and src/service/tools/adp/tools-*.ts)
   from the tools' folders: node tools.mjs. A tool is added by adding its folders and removed by removing them; no
   other file names it. What a tool offers is what its folders hold:

   src/service/tools/adp/<tool>/disk/tools-kind.ts        kind, at (its place in the catalogue), offered (its place among
                                                          the tools a team thinks with, where the wizard offers it)
   src/service/tools/adp/<tool>/disk/tools-starter.ts     starter, what a new item of it starts with
   src/service/tools/adp/<tool>/disk/tools-disk.ts        form (an .adp of its own) or folder (the files of a folder), and
                                                          unnamed where a file that names no kind is read by it
   src/service/tools/adp/<tool>/disk/tools-html.ts        reader, the reader of its folder that reads with a parser for Node
   src/service/tools/adp/<tool>/collaborate/tools-collaborate.ts   form, how a collaboration shares its document
   src/service/tools/adp/<tool>/inside/tools-inside.ts     form, how its document holds the items under one of its
                                                          items (an ontology model its entity types)
   src/service/tools/adp/<tool>/example/tools-example.ts   example, what the showcase's example data asks of it (with
                                                          tools-example.yaml beside it, which example.mjs reads)
   src/client/tools/adp/<tool>/tools-view.ts              view, shows, and what else the page knows before it opens
   src/client/tools/adp/<tool>/tools-reads.ts             reads, what keeps it from reading a document
   src/client/tools/adp/<tool>/tools-document.ts          the shape of its document
   src/client/tools/adp/<tool>/tools-properties.ts        properties, the group of an item of it; linked, what a link says
   src/client/tools/adp/<tool>/tools-language.ts          language, what the code editor highlights its files as

   The gatherers are written, never edited: .gitignore and .prettierignore name them, and npm run generate writes
   them before the type check and the build. --check writes nothing and fails where one differs from what it would
   write. */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { format } from 'prettier';

const SERVICE = 'src/service/tools/adp';
const CLIENT = 'src/client/tools/adp';
const HEADER =
  "/* Written by tools.mjs from the folders of the tools: never edit it, add or remove a tool's folders. */\n";

const read = path => (existsSync(path) ? readFileSync(path, 'utf8') : undefined);
/* what a module exports under a name, by a const, a function or a re-export */
const exports = (text, name) =>
  !!text &&
  (new RegExp(`^export (const|function|async function) ${name}\\b`, 'm').test(text) ||
    new RegExp(`^export \\{[^}]*\\bas ${name}\\b[^}]*\\}`, 'm').test(text));
const numberOf = (text, name) => Number(text.match(new RegExp(`^export const ${name} = (\\d+);`, 'm'))?.[1]);

/* every tool of the set: its folder, the name its kind says it has, and where it stands */
function tools(service = SERVICE, client = CLIENT) {
  const folders = new Set(
    [service, client].flatMap(dir =>
      existsSync(dir)
        ? readdirSync(dir, { withFileTypes: true })
            .filter(one => one.isDirectory())
            .map(one => one.name)
        : [],
    ),
  );
  const found = [];
  for (const folder of [...folders].sort()) {
    const kind = read(join(service, folder, 'disk/tools-kind.ts'));
    if (!kind) throw new Error(`${folder} has no disk/tools-kind.ts: a tool's folder says what kind it is of there`);
    const name = kind.match(/^\s*name: '([^']+)'/m)?.[1];
    const at = numberOf(kind, 'at');
    if (!name || !Number.isFinite(at)) throw new Error(`${folder}/disk/tools-kind.ts names no kind, or no place (at)`);
    found.push({ folder, name, at, offered: numberOf(kind, 'offered'), type: `adp/${folder}` });
  }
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

/* the tools whose file in their folder exports a name, with the identifier each is imported as */
const having = (all, dir, file, name) =>
  all
    .filter(one => exports(read(join(dir, one.folder, file)), name))
    .map(one => ({ ...one, id: `${name}_${one.name}`, from: `./${one.folder}/${file.replace(/\.tsx?$/, '')}` }));
const imports = (list, name) => list.map(one => `import { ${name} as ${one.id} } from '${one.from}';`).join('\n');
const record = list => list.map(one => `  ${JSON.stringify(one.name)}: ${one.id},`).join('\n');
const byType = list => list.map(one => `  ${JSON.stringify(one.type)}: ${one.id},`).join('\n');

function gatherers(all) {
  const files = {};
  const service = (file, text) => (files[`${SERVICE}/${file}`] = HEADER + text);
  const client = (file, text) => (files[`${CLIENT}/${file}`] = HEADER + text);

  const kinds = having(all, SERVICE, 'disk/tools-kind.ts', 'kind').sort((a, b) => a.at - b.at);
  const offered = kinds.filter(one => Number.isFinite(one.offered)).sort((a, b) => a.offered - b.offered);
  service(
    'tools-kinds.ts',
    `/* Every tool of ADP as the catalogue has it, in the order of the catalogue (the at of each tools-kind.ts). */
import type { ToolKind } from '../../../client/tools/kind';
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

  const starters = having(all, SERVICE, 'disk/tools-starter.ts', 'starter');
  service(
    'tools-starters.ts',
    `/* What a new item starts with, by its kind: each from the folder of its tool. A kind that is not named here starts with
   nothing, and its tool says so itself. */
${imports(starters, 'starter')}

export const STARTERS: Record<string, (name: string) => unknown> = {
${record(starters)}
};
`,
  );

  const forms = having(all, SERVICE, 'disk/tools-disk.ts', 'form');
  const folders = having(all, SERVICE, 'disk/tools-disk.ts', 'folder');
  const unnamed = having(all, SERVICE, 'disk/tools-disk.ts', 'unnamed');
  if (unnamed.length > 1) throw new Error(`${unnamed.map(one => one.folder).join(' and ')} both read unnamed files`);
  service(
    'tools-disk.ts',
    `/* The forms on disk of the tools of this set (src/service/tools/disk.ts), each from the disk/ folder of its tool:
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

  const readers = having(all, SERVICE, 'disk/tools-html.ts', 'reader');
  service(
    'tools-html.ts',
    `/* The readers of the tools of this set whose documents are the files of a folder (src/service/tools/disk.ts,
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

  const shared = having(all, SERVICE, 'collaborate/tools-collaborate.ts', 'form');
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

  const inside = having(all, SERVICE, 'inside/tools-inside.ts', 'form');
  service(
    'tools-inside.ts',
    `/* The tools of this set whose documents hold items of their own, each with how it holds them, by the type of their
   kind: from the inside/ folder of its tool (src/service/tools/inside.ts). src/service/tools/insides.ts reads them. */
import type { InsideForm } from '../inside';
${imports(inside, 'form')}

export const INSIDE: Readonly<Record<string, InsideForm<unknown>>> = {
${inside.map(one => `  ${JSON.stringify(one.type)}: ${one.id} as InsideForm<unknown>,`).join('\n')}
};
`,
  );

  const examples = having(all, SERVICE, 'example/tools-example.ts', 'example');
  service(
    'tools-examples.ts',
    `/* What each tool of this set provides to the showcase's example data, by the type of its kind: from the example/
   folder of its tool (src/service/tools/example.ts). The example data (src/service/backends/_example/) reads them. */
import type { ToolExample } from '../example';
${imports(examples, 'example')}

export const EXAMPLES: Readonly<Record<string, ToolExample<any>>> = {
${byType(examples)}
};
`,
  );

  const views = all
    .filter(one => read(join(CLIENT, one.folder, 'tools-view.ts')))
    .map(one => ({ ...one, id: `view_${one.name}`, from: `./${one.folder}/tools-view` }));
  client(
    'tools-views.ts',
    `import type { KINDS } from '../../../service/tools/adp/tools-kinds';
${views.map(one => `import * as ${one.id} from '${one.from}';`).join('\n')}
import type { VNode } from 'preact';
import { type DocMode, type KeptView, type Tool } from '../../common/tool/kit';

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
`,
  );

  const reads = having(all, CLIENT, 'tools-reads.ts', 'reads');
  client(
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

  const documents = all.filter(one => read(join(CLIENT, one.folder, 'tools-document.ts')));
  client(
    'tools-documents.ts',
    `/* The shape of what each tool keeps of an item, where no other tool keeps the same: each from the folder of its tool. */
${documents.map(one => `export type * from './${one.folder}/tools-document';`).join('\n')}
${documents.length ? '' : 'export {};\n'}`,
  );

  const properties = having(all, CLIENT, 'tools-properties.ts', 'properties');
  const linked = having(all, CLIENT, 'tools-properties.ts', 'linked');
  if (linked.length > 1) throw new Error(`${linked.map(one => one.folder).join(' and ')} both say what a link is`);
  client(
    'tools-properties.ts',
    `${imports(properties, 'properties')}
${imports(linked, 'linked')}
import { type Item, type PropGroup } from '../../common/tool/kit';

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

  const languages = having(all, CLIENT, 'tools-language.ts', 'language');
  client(
    'tools-languages.ts',
    `/* The languages the code editor highlights a text as: each from the folder of the tool of its files. A file is of the
   language its name ends as. */
import type { Language } from '../language';
${imports(languages, 'language')}

export const LANGUAGES: readonly Language[] = [${languages.map(one => one.id).join(', ')}];
`,
  );
  return files;
}

/* writes the gatherers of the set whose folders are under root, or, with check, answers those that differ */
export async function writeGatherers({ root = '.', check = false } = {}) {
  const all = tools(join(root, SERVICE), join(root, CLIENT));
  const options = JSON.parse(readFileSync(join(root, '.prettierrc.json'), 'utf8'));
  const differ = [];
  for (const [file, text] of Object.entries(gatherers(all))) {
    const formatted = await format(text, { ...options, parser: 'typescript', filepath: file });
    const path = join(root, file);
    if (read(path) === formatted) continue;
    if (check) differ.push(file);
    else writeFileSync(path, formatted);
  }
  return differ;
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('tools.mjs')) {
  const check = process.argv.includes('--check');
  const differ = await writeGatherers({ check });
  if (differ.length) {
    console.error(
      `These gatherers differ from the folders of the tools; run node tools.mjs:\n  ${differ.join('\n  ')}`,
    );
    process.exit(1);
  }
}

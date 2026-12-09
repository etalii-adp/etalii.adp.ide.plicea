/* Writes the gatherers of every set of tools from the statements of the tools' folders: node tools.mjs (etalii.adp
   spec 110, FR-020 to FR-022). A set is a folder of src/core/tools/ whose folders are tools: ADP's set, src/core/tools/adp/, whose
   gatherers gather the GitHub set, src/core/tools/github/, too (etalii.adp spec 112), and the administration portal's,
   src/core/tools/admin/. A tool is added by adding its folder and removed by removing it; no other file names it, and
   nothing is written into a tool's folder. A folder of a set whose name starts with _ is a library, never a tool, and
   a set's client/ and service/ folders hold its gatherers of each side.

   What a tool offers is what its statements say, typed so that the type check proves them:

   src/core/tools/<set>/<tool>/tool.ts            what both sides read (src/core/tools/kind.ts, ToolShared): its kind, where it
                                             stands, what it is made of, what a new one starts with, what it brings to
                                             the New Project wizard, its form on disk. Every tool has it.
   src/core/tools/<set>/<tool>/client/tool.ts     what the pages read (src/core/tools/client/statement.ts, ToolClient)
   src/core/tools/<set>/<tool>/service/tool.ts    what the service reads (src/core/tools/service/statement.ts, ToolService)

   Three files are gathered by their being there, as what they hold is types, or is read by both sides apart from the
   statements, or must stay out of what a page takes in: tools-document.ts, the shape of its document,
   client/tools-reads.ts, what keeps it from reading a document, and disk/tools-html.ts, the reader of its folder that
   reads with a parser for Node. The gatherers of the pages find a tool's kind in its disk/tools-kind.ts, so that a page takes in no form
   on disk.

   The gatherers are written, never edited: .gitignore and .prettierignore name them, and npm run generate (and npm
   install) writes them before the type check and the build. --check writes nothing and fails where one differs from
   what it would write. */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { format } from 'prettier';

/* the sets that are gathered, each in its own folder, and the folders of the tools each gathers */
const SETS = [
  { at: 'src/core/tools/adp', of: ['src/core/tools/adp', 'src/core/tools/github'], called: 'ADP', offers: true },
  { at: 'src/core/tools/admin', of: ['src/core/tools/admin'], called: 'the administration portal' },
  /* the tools of the tests (test/support/tools/README.md), which no entry point of Plicea gives */
  { at: 'test/support/tools', of: ['test/support/tools'], called: 'the tests' },
];
/* what is in the folder of a set and is no tool: the gatherers of each side */
const SIDES = new Set(['client', 'service']);
const HEADER =
  "/* Written by tools.mjs from the statements of the tools: never edit it, add or remove a tool's folder. */\n";

const read = path => (existsSync(path) ? readFileSync(path, 'utf8') : undefined);
const has = (root, path) => existsSync(join(root, path)) || existsSync(join(root, path.replace(/\.ts$/, '.tsx')));

/* every tool of a set's folders: its folder and the folder of its set; a folder without its tool.ts is refused */
function tools(root, set) {
  const found = [];
  const seen = new Map();
  for (const of of set.of)
    for (const folder of existsSync(join(root, of))
      ? readdirSync(join(root, of), { withFileTypes: true })
          .filter(one => one.isDirectory() && !SIDES.has(one.name) && !one.name.startsWith('_'))
          .map(one => one.name)
          .sort()
      : []) {
      if (seen.has(folder)) throw new Error(`${seen.get(folder)} and ${of} both have a tool ${folder}`);
      seen.set(folder, of);
      if (!has(root, `${of}/${folder}/tool.ts`))
        throw new Error(
          `${of}/${folder} has no tool.ts: a tool's folder says what it is there (src/core/tools/kind.ts)`,
        );
      found.push({
        folder,
        of,
        id: folder.replace(/[^a-z0-9]/gi, '_'),
        client: has(root, `${of}/${folder}/client/tool.ts`),
        service: has(root, `${of}/${folder}/service/tool.ts`),
        document: has(root, `${of}/${folder}/tools-document.ts`),
        reads: has(root, `${of}/${folder}/client/tools-reads.ts`),
        reader: has(root, `${of}/${folder}/disk/tools-html.ts`),
      });
    }
  return found;
}

/* what a gatherer in the folder of the set (side '') or in its client/ or service/ folder imports a file of a tool as */
const fromGatherer = (set, one, file, side = '') => {
  const path = posix.join(side ? '..' : '.', posix.relative(set.at, `${one.of}/${one.folder}`), file);
  return path.startsWith('.') ? path : `./${path}`;
};
const list = items => items.map(item => `  ${item},`).join('\n');
/* the tools a team thinks with, of a set that offers them to the New Project wizard */
const OFFERED = `
/* the tools a team thinks with, in the order the New Project wizard offers them (the offered of each tool.ts) */
type Offered = Extract<(typeof TOOLS)[number], { offered: number }>;
export const OFFERED = TOOLS.filter((tool): tool is Offered => 'offered' in tool)
  .sort((one, other) => one.offered - other.offered)
  .map(tool => tool.kind);
`;

function gatherers(set, all) {
  const files = {};
  const both = (file, text) => (files[`${set.at}/${file}`] = HEADER + text);
  const service = (file, text) => (files[`${set.at}/service/${file}`] = HEADER + text);
  const client = (file, text) => (files[`${set.at}/client/${file}`] = HEADER + text);
  const shared = (side = '') =>
    all.map(one => `import { tool as ${one.id} } from '${fromGatherer(set, one, 'tool', side)}';`).join('\n');

  /* what both sides read: every statement, and what is gathered of them */
  both(
    'tools-statements.ts',
    `/* The tools of ${set.called}, each as its tool.ts says it is (src/core/tools/kind.ts, ToolShared), in the order of the
   catalogue (the at of each). */
import type { ToolShared } from '../kind';
${shared()}

const SAID = [
${list(all.map(one => one.id))}
] as const satisfies readonly ToolShared[];

export const TOOLS = [...SAID].sort((one, other) => one.at - other.at);
/* the same, as what any tool says, for what asks of a field that some tools have */
export const STATEMENTS: readonly ToolShared[] = TOOLS;
`,
  );
  both(
    'tools-kinds.ts',
    `/* Every tool of ${set.called} as the catalogue has it, in the order of the catalogue (the at of each tool.ts). */
import { TOOLS } from './tools-statements';

export const KINDS = TOOLS.map(tool => tool.kind);
${set.offers ? OFFERED : ''}`,
  );
  both(
    'tools-wizard.ts',
    `/* What the tools of ${set.called} bring to the New Project wizard (src/core/tools/kind.ts, WizardPart): the options they
   are chosen by, the languages they name projects and files in, and their recipes, each from the tool.ts of its tool.
   src/core/service/backends/common/catalogue/wizard.ts reads them. */
import type { WizardPart } from '../kind';
import { STATEMENTS } from './tools-statements';

export const WIZARD: readonly WizardPart[] = STATEMENTS.flatMap(tool => (tool.wizard ? [tool.wizard] : []));
`,
  );
  both(
    'tools-starters.ts',
    `/* What a new item starts with, by its kind: each from the tool.ts of its tool. A kind that is not named here starts
   with nothing, and its tool says so itself. */
import { STATEMENTS } from './tools-statements';

export const STARTERS: Record<string, (name: string) => unknown> = Object.fromEntries(
  STATEMENTS.flatMap(tool => (tool.starter ? [[tool.kind.name, tool.starter] as const] : [])),
);
`,
  );
  both(
    'tools-disk.ts',
    `/* The forms on disk of the tools of ${set.called} (src/core/tools/disk.ts), each from the tool.ts of its tool: those that
   keep a document as an .adp of its own, and those that keep it as the files of a folder, by the type of their kind.
   src/core/disk/document.ts and src/core/disk/folder.ts read them, with those of the other sets. */
import type { DiskForm, FolderForm } from '../disk';
import { STATEMENTS } from './tools-statements';

const typeOf = (called: string): string => \`adp/\${called}\`;

export const FORMS: Readonly<Record<string, DiskForm<unknown>>> = Object.fromEntries(
  STATEMENTS.flatMap(tool => (tool.form ? [[typeOf(tool.kind.called), tool.form as DiskForm<unknown>] as const] : [])),
);

/* what a file that names no kind of these is read as, where a tool reads it (its tool.ts says unnamed) */
const UNNAMED_BY = STATEMENTS.filter(tool => tool.unnamed);
if (UNNAMED_BY.length > 1) throw new Error(\`\${UNNAMED_BY.map(tool => tool.kind.called).join(' and ')} both read unnamed files\`);
export const UNNAMED: string | undefined = UNNAMED_BY[0] && typeOf(UNNAMED_BY[0].kind.called);

export const FOLDERS: Readonly<Record<string, FolderForm<unknown>>> = Object.fromEntries(
  STATEMENTS.flatMap(tool =>
    tool.folder ? [[typeOf(tool.kind.called), tool.folder as FolderForm<unknown>] as const] : [],
  ),
);
`,
  );
  const reads = all.filter(one => one.reads);
  both(
    'tools-reads.ts',
    `/* What keeps a tool from reading a document, by its kind: each from the client/tools-reads.ts of its tool, which both
   sides read. A kind whose tool reads real files that are JSON and is not the text editor is named here; the document
   of any other kind is not looked at. */
${reads.map(one => `import { kind as kind_${one.id} } from '${fromGatherer(set, one, 'disk/tools-kind')}';\nimport { reads as reads_${one.id} } from '${fromGatherer(set, one, 'client/tools-reads')}';`).join('\n')}

/* the first member that is not what the tool reads, by its path and in words, or undefined where it reads the
   document */
export const READS: Record<string, (document: unknown) => string | undefined> = {
${reads.map(one => `  [kind_${one.id}.name]: reads_${one.id},`).join('\n')}
};
`,
  );
  const documents = all.filter(one => one.document);
  both(
    'tools-documents.ts',
    `/* The shape of what each tool keeps of an item, where no other tool keeps the same: each from the folder of its tool. */
${documents.map(one => `export type * from '${fromGatherer(set, one, 'tools-document')}';`).join('\n')}
${documents.length ? '' : 'export {};\n'}`,
  );

  /* what the service alone reads */
  const served = all.filter(one => one.service);
  const serviceImports = served
    .map(
      one =>
        `import { kind as kind_${one.id} } from '${fromGatherer(set, one, 'disk/tools-kind', 'service')}';\nimport { tool as ${one.id} } from '${fromGatherer(set, one, 'service/tool', 'service')}';`,
    )
    .join('\n');
  service(
    'tools-service.ts',
    `/* What the service reads of the tools of ${set.called}, each from the service/tool.ts of its tool
   (src/core/tools/service/statement.ts, ToolService), with the name of its kind and its type. */
import type { ToolService } from '../../service/statement';
${serviceImports}

export const SERVED: readonly { name: string; type: string; tool: ToolService }[] = [
${list(served.map(one => `{ name: kind_${one.id}.name, type: \`adp/\${kind_${one.id}.called}\`, tool: ${one.id} }`))}
];
`,
  );
  service(
    'tools-collaborate.ts',
    `/* The tools of ${set.called} whose documents a collaboration shares (spec 102), each with how it is shared, from
   its service/tool.ts. src/core/storage/collaborate/forms.ts reads them. */
import type { SharedForm } from '../../../storage/collaborate/forms';
import { SERVED } from './tools-service';

export const SHARED: readonly SharedForm[] = SERVED.flatMap(one => (one.tool.collaborate ? [one.tool.collaborate] : []));
`,
  );
  service(
    'tools-inside.ts',
    `/* The tools of ${set.called} whose documents hold items of their own, each with how it holds them, by the type of
   their kind, from its service/tool.ts (src/core/tools/service/inside.ts). src/core/tools/service/insides.ts reads them. */
import type { InsideForm } from '../../service/inside';
import { SERVED } from './tools-service';

export const INSIDE: Readonly<Record<string, InsideForm<unknown>>> = Object.fromEntries(
  SERVED.flatMap(one => (one.tool.inside ? [[one.type, one.tool.inside as InsideForm<unknown>] as const] : [])),
);
`,
  );
  const readers = all.filter(one => one.reader);
  both(
    'tools-html.ts',
    `/* The readers of the tools of ${set.called} whose documents are the files of a folder (src/core/tools/disk.ts,
   FolderReader), by the type of their kind, each from the disk/tools-html.ts of its tool: a reader may read with a
   parser for Node (spec 099, research R4), so the program and the build import them, and no page does (checks.mjs). */
import type { FolderReader } from '../disk';
${readers.map(one => `import { kind as kind_${one.id} } from '${fromGatherer(set, one, 'disk/tools-kind')}';\nimport { reader as reader_${one.id} } from '${fromGatherer(set, one, 'disk/tools-html')}';`).join('\n')}

export const READERS: Readonly<Record<string, FolderReader<unknown>>> = {
${readers.map(one => `  [\`adp/\${kind_${one.id}.called}\`]: reader_${one.id} as FolderReader<unknown>,`).join('\n')}
};
`,
  );

  service(
    'tools-set.ts',
    `/* The set of ${set.called} as the shared code is given it (src/core/tools/set.ts): an entry point hands it on in its
   tools-given.ts, and no other module imports it. */
import type { ToolSet } from '../../set';
import { KINDS${set.offers ? ', OFFERED' : ''} } from '../tools-kinds';
import { WIZARD } from '../tools-wizard';
import { STARTERS } from '../tools-starters';
import { FOLDERS, FORMS, UNNAMED } from '../tools-disk';
import { READS } from '../tools-reads';
import { SHARED } from './tools-collaborate';
import { INSIDE } from './tools-inside';

export const SET: ToolSet = {
  kinds: KINDS,
  offered: ${set.offers ? 'OFFERED' : '[]'},
  wizard: WIZARD,
  starters: STARTERS,
  forms: FORMS,
  folders: FOLDERS,
  unnamed: UNNAMED,
  reads: READS,
  collaborate: SHARED,
  insides: INSIDE,
};
`,
  );

  /* what the pages alone read */
  const shown = all.filter(one => one.client);
  client(
    'tools-client.ts',
    `/* What the pages read of the tools of ${set.called}, each from the client/tool.ts of its tool
   (src/core/tools/client/statement.ts, ToolClient), by the name of its kind. A page takes in no form on disk: the kind of
   each is read from its disk/tools-kind.ts. */
import type { ToolClient } from '../../client/statement';
${shown.map(one => `import { kind as kind_${one.id} } from '${fromGatherer(set, one, 'disk/tools-kind', 'client')}';\nimport { tool as ${one.id} } from '${fromGatherer(set, one, 'client/tool', 'client')}';`).join('\n')}

export const SHOWN: ReadonlyMap<string, ToolClient> = new Map<string, ToolClient>([
${list(shown.map(one => `[kind_${one.id}.name, ${one.id}]`))}
]);
`,
  );
  client(
    'tools-views.ts',
    `import type { VNode } from 'preact';
import type { ToolClient } from '../../client/statement';
import type { Tool } from '../../../client/common/tool/kit';
import { SHOWN } from './tools-client';

const of = (kind: string): ToolClient | undefined => SHOWN.get(kind);
/* the view of a kind; a kind that opens in no tool has none */
export const viewOf = (kind: string): Tool | undefined => of(kind)?.view;
/* the ways a kind shows in its tool, in the order of their buttons */
export const showsOf = (kind: string): NonNullable<ToolClient['shows']> => of(kind)?.shows ?? [];
/* where a kind keeps one of them in its document, if it does */
export const keptOf = (kind: string): ToolClient['kept'] => of(kind)?.kept;
/* whether the tool of a kind shows its text itself */
export const ownTextOf = (kind: string): boolean => !!of(kind)?.ownText;
/* the file of its folder that the text of a kind is, where its tool names one */
export const textFileOf = (kind: string): string | undefined => of(kind)?.textFile;
/* the small picture of a kind's tool on the card of an item on a canvas, where the tool draws one */
export const thumbOf = (kind: string): (() => VNode) | undefined => of(kind)?.thumb;
/* the settings the tool of a kind has of its own, where it has any */
export const settingsOf = (kind: string): NonNullable<ToolClient['settings']> => of(kind)?.settings ?? [];
/* what the context menu of an item of a kind offers beside what every item has */
export const menuOf = (kind: string): NonNullable<ToolClient['menu']> => of(kind)?.menu ?? (() => []);
`,
  );
  client(
    'tools-properties.ts',
    `import type { Item, PropGroup, ToolHost } from '../../../client/common/tool/kit';
import { SHOWN } from './tools-client';

const LINKED = [...SHOWN.values()].flatMap(tool => (tool.linked ? [tool.linked] : []));
if (LINKED.length > 1) throw new Error('more than one tool says what a link is');
/* what a link says of itself; it shows as the element it leads to, so it is asked of an item of any kind */
export const linkedOf = (item: Item, host: ToolHost): PropGroup | false => (LINKED[0] ? LINKED[0](item, host) : false);
/* the group of an item that is of its kind alone, where its tool has one */
export const propertiesOf = (item: Item, host: ToolHost): PropGroup | false =>
  SHOWN.get(item.kind)?.properties?.(item, host) ?? false;
`,
  );
  client(
    'tools-languages.ts',
    `/* The languages the code editor highlights a text as: each from the client/tool.ts of the tool of its files. A file
   is of the language its name ends as. */
import type { Language } from '../../client/language';
import { SHOWN } from './tools-client';

export const LANGUAGES: readonly Language[] = [...SHOWN.values()].flatMap(tool => (tool.language ? [tool.language] : []));
`,
  );
  return files;
}

/* The gatherers are written as from a set's folder in src/core/tools/; those of a set elsewhere import what is not of the
   set from where it is. */
const AS_IF = 'src/core/tools/_set';
function placed(set, files) {
  if (set.at.startsWith('src/core/tools/')) return files;
  return Object.fromEntries(
    Object.entries(files).map(([file, text]) => {
      const as = AS_IF + file.slice(set.at.length);
      return [
        file,
        text.replace(/(from|import) '(\.\.?\/[^']*)'/g, (all, word, named) => {
          const reached = posix.join(posix.dirname(as), named);
          const real = reached.startsWith(AS_IF + '/') ? set.at + reached.slice(AS_IF.length) : reached;
          const path = posix.relative(posix.dirname(file), real);
          return `${word} '${path.startsWith('.') ? path : './' + path}'`;
        }),
      ];
    }),
  );
}

/* writes the gatherers of every set whose folders are under root, or, with check, answers those that differ */
export async function writeGatherers({ root = '.', check = false } = {}) {
  const options = JSON.parse(readFileSync(join(root, '.prettierrc.json'), 'utf8'));
  const differ = [];
  const written = Object.assign({}, ...SETS.map(set => placed(set, gatherers(set, tools(root, set)))));
  for (const [file, text] of Object.entries(written)) {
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

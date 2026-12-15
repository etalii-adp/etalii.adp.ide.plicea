/* Writes the gatherers of every set of tools from the statements of the tools' folders: node scripts/tools.mjs (etalii.adp
   spec 110, FR-020 to FR-022). A set is a folder of src/tools/ whose folders are tools: ADP's set, src/tools/adp-users/, whose
   gatherers gather the GitHub set, src/tools/github/, too (etalii.adp spec 112), and the administration portal's,
   src/tools/adp-admin/. A tool is added by adding its folder and removed by removing it; no other file names it, and
   nothing is written into a tool's folder. A folder of a set whose name starts with _ is never a tool:
   the set's _client/ and _service/ folders hold its gatherers of each side. Code several tools share is a tool of its
   own, without a kind, which they need as any other (library-geo, library-graph-query).

   What a tool offers is what its statements say, typed so that the type check proves them:

   src/tools/<set>/<tool>/tool.ts            what both sides read (src/tools/kind.ts, ToolShared): its kind, where it
                                             stands, what it depends on. Every tool has it. What a new one starts with,
                                             what it brings to the New Project wizard and its form on disk are in its
                                             disk/ folder (scripts/tool-needs.mjs, DISK_PARTS).
   src/tools/<set>/<tool>/client/client.ts   what the pages read (src/tools/_client/statement.ts, ToolClient)
   src/tools/<set>/<tool>/service/service.ts what the service reads (src/tools/_service/statement.ts, ToolService)

   Three files are gathered by their being there, as what they hold is types, or is read by both sides apart from the
   statements, or must stay out of what a page takes in: document.ts, the shape of its document,
   client/reads.ts, what keeps it from reading a document, and disk/html.ts, the reader of its folder that
   reads with a parser for Node. service/serve.ts, how a tool answers a service of the storage contract, is gathered
   by its being there as well, as it runs in the program and the worker alone (etalii.adp spec 113). A tool's tool.ts says its kind and what it depends on and imports nothing of its own; what its disk/ folder holds
   (what a new item starts with, what it brings the New Project wizard, its form on disk) is put beside it here, so that
   a page that imports a tool.ts for its kind takes in no form on disk.

   The gatherers are written, never edited: .gitignore and .prettierignore name them, and npm run generate (and npm
   install) writes them before the type check and the build. --check writes nothing and fails where one differs from
   what it would write. */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { format } from 'prettier';
import { facesText, laterText, lendingText, lentModules } from './tool-modules.mjs';
import { diskPartsOf } from './tool-needs.mjs';

/* the sets that are gathered, each in its own folder, and the folders of the tools each gathers */
const SETS = [
  /* the tools that can be taken away: the code of their views is loaded when a page first needs it (etalii.adp spec 116,
     part I) */
  {
    at: 'src/tools/adp-users',
    of: ['src/tools/adp-users', 'src/tools/github'],
    called: 'ADP',
    offers: true,
    lazy: true,
    page: 'PAGE_TOOLS',
  },
  /* the administration portal's and the base's tools come with Plicea at its version, and are never taken away; a page
     loads them from their packages as well (src/tools/_client/page-tools.ts), all of them when it starts */
  {
    at: 'src/tools/adp-admin',
    of: ['src/tools/adp-admin'],
    called: 'the administration portal',
    lazy: true,
    page: 'ADMIN_TOOLS',
  },
  /* the tools other tools are made of, which every portal is given and none can place in the hierarchy (etalii.adp
     spec 113): git storage and collaboration */
  { at: 'src/tools/base', of: ['src/tools/base', 'src/tools/ide'], called: 'the base', lazy: true, page: 'BASE_TOOLS' },
  /* the tools of the tests (test/support/tools/README.md), which no entry point of Plicea gives */
  { at: 'test/support/tools', of: ['test/support/tools'], called: 'the tests' },
];
/* what is in the folder of a set and is no tool: the gatherers of each side (the generic designers of the base are a
   tool of their own, src/tools/base/library-designers/) */
const SIDES = new Set(['client', 'service']);
const HEADER =
  "/* Written by tools.mjs from the statements of the tools: never edit it, add or remove a tool's folder. */\n";

/* what a tool's service/service.ts takes from the files of its collaborate and inside capabilities, as form */
const capabilitiesOf = text => ({
  collaborates: /\bcollaborate\b/.test(/export const tool = \{([^}]*)\}/.exec(text)?.[1] ?? ''),
  collaborateFile: /import \{ form as collaborate \} from '\.\/collaborate\/collaborate';/.test(text),
  holds: /\binside\b/.test(/export const tool = \{([^}]*)\}/.exec(text)?.[1] ?? ''),
  insideFile: /import \{ form as inside \} from '\.\/inside\/inside';/.test(text),
});
/* the members of a tool's client (src/tools/_client/statement.ts) that every page reads of every tool at once */
/* what a tool's client says that every page needs before it asks for any kind, each from a file of its own beside its
   client.ts, so that a page that loads the tool's views when first needed takes in that file alone (etalii.adp spec 116,
   part I): the language its files are highlighted as, and what a link says of itself */
const SAID_FIRST = { language: 'client/language', linked: 'client/properties' };
const saysOf = members => Object.keys(SAID_FIRST).filter(name => new RegExp(`\\b${name}\\b`).test(members));
const read = path => (existsSync(path) ? readFileSync(path, 'utf8') : undefined);
/* The name and the type of a tool's kind as its tool.ts writes them, so that a gatherer a page takes in names a kind
   without importing its tool.ts; the type check holds each to what the tool.ts says (gatherers write them with
   satisfies against its type alone). */
function namedIn(text, where) {
  const block = /^export const kind = \{([\s\S]*?)^\}/m.exec(text ?? '')?.[1];
  if (block === undefined) return undefined;
  const name = /^ {2}name: '([^']+)'/m.exec(block)?.[1];
  const called = /^ {2}called: '([^']+)'/m.exec(block)?.[1];
  if (!name || !called) throw new Error(`${where}: its kind writes its name and called on lines of their own, as text`);
  return { name, called };
}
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
        throw new Error(`${of}/${folder} has no tool.ts: a tool's folder says what it is there (src/tools/kind.ts)`);
      found.push({
        folder,
        of,
        id: folder.replace(/[^a-z0-9]/gi, '_'),
        client: has(root, `${of}/${folder}/client/client.ts`),
        /* a tool whose client says what every page needs before it asks for any kind: the language its files are
           highlighted as, or what a link says of itself */
        says: saysOf(
          /export const tool = \{([^}]*)\}/.exec(read(join(root, `${of}/${folder}/client/client.ts`)) ?? '')?.[1] ?? '',
        ).map(name => {
          const file = SAID_FIRST[name];
          if (!new RegExp(`^export const ${name}\\b`, 'm').test(read(join(root, `${of}/${folder}/${file}.ts`)) ?? ''))
            throw new Error(`${of}/${folder}/client/client.ts says ${name}, which its ${file}.ts does not export`);
          return name;
        }),
        service: has(root, `${of}/${folder}/service/service.ts`),
        /* how its documents are shared and hold items of their own, where its service/service.ts takes them from the
           files of those capabilities, which a page then imports without the rest of the service */
        ...capabilitiesOf(read(join(root, `${of}/${folder}/service/service.ts`)) ?? ''),
        /* a tool without a kind says none in its tool.ts (etalii.adp spec 113, FR-007) */
        kind: /^export const kind\b/m.test(read(join(root, `${of}/${folder}/tool.ts`)) ?? ''),
        named: namedIn(read(join(root, `${of}/${folder}/tool.ts`)), `${of}/${folder}/tool.ts`),
        /* what its disk/ folder adds to what its tool.ts says (tool-needs.mjs, DISK_PARTS) */
        disk: diskPartsOf(join(root, of, folder)),
        document: has(root, `${of}/${folder}/document.ts`),
        reads: has(root, `${of}/${folder}/client/reads.ts`),
        /* the tool that reads a file that names no kind, whose form a page needs before it knows what a file is */
        unnamed: diskPartsOf(join(root, of, folder)).some(([part]) => part === 'unnamed'),
        reader: has(root, `${of}/${folder}/disk/html.ts`),
        serve: has(root, `${of}/${folder}/service/serve.ts`),
        part: has(root, `${of}/${folder}/client/part.ts`),
        /* the schema of the settings its .adp keeps, as JSON */
        settings: read(join(root, `${of}/${folder}/settings-schema.json`)),
      });
    }
  /* the schemas the settings schemas of a set's tools are made of, beside its folders */
  found.common = set.of.flatMap(of => read(join(root, of, 'tools-settings-common-schema.json')) ?? []);
  return found;
}

/* what a gatherer in the folder of the set (side '') or in its client/ or service/ folder imports a file of a tool as */
const fromGatherer = (set, one, file, side = '') => {
  const path = posix.join(side ? '..' : '.', posix.relative(set.at, `${one.of}/${one.folder}`), file);
  return path.startsWith('.') ? path : `./${path}`;
};
const list = items => items.map(item => `  ${item},`).join('\n');
/* the gatherers a page read of a set before its source of tools was read alone */
const PAGE_READ = new Set(
  ['client', 'later', 'parts', 'views', 'properties', 'languages'].map(one => `_client/tools-${one}.generated.ts`),
);
/* what a gatherer imports of a tool's capability (collaborate, inside), as form: from the file of its own, where the
   tool's service/service.ts takes it from there, else from that statement */
const capabilityOf = (set, one, capability, side) =>
  (capability === 'collaborate' ? one.collaborateFile : one.insideFile)
    ? { from: fromGatherer(set, one, `service/${capability}/${capability}`, side), named: 'form' }
    : { from: fromGatherer(set, one, 'service/service', side), named: 'tool' };
/* what a gatherer of a set whose tools a page loads from their packages reads them from, as PAGE_TOOLS
   (src/tools/_client/page-tools.ts) */
const pageToolsOf = set =>
  set.page === 'PAGE_TOOLS'
    ? "import { PAGE_TOOLS } from '../../_client/page-tools';"
    : `import { ${set.page} as PAGE_TOOLS } from '../../_client/page-tools';`;
/* What a gatherer names of the kinds of tools as kind_<id>: of a set whose tools a page loads when first needed, their
   name and type written out, each held by the type check to its tool.ts, which is imported for its type alone, so that
   a page that takes the gatherer in takes in no tool.ts (etalii.adp spec 116, part I); of another, the kind itself. */
const kindsNamed = (set, ones, side) =>
  set.lazy
    ? [
        ...ones.map(
          one => `import type { kind as said_kind_${one.id} } from '${fromGatherer(set, one, 'tool', side)}';`,
        ),
        ...ones.map(
          one =>
            `const kind_${one.id} = { name: '${one.named.name}', called: '${one.named.called}' } as const satisfies Pick<typeof said_kind_${one.id}, 'name' | 'called'>;`,
        ),
      ].join('\n')
    : ones.map(one => `import { kind as kind_${one.id} } from '${fromGatherer(set, one, 'tool', side)}';`).join('\n');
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
  /* what a page reads of a set whose tools it loads from their packages is read of the page's source of them
     (src/tools/_client/page-tools.ts, page-views.ts), and the shape of a tool's documents of its own document.ts: no
     gatherer is written for either */
  const unwritten = file =>
    file === 'tools-documents.generated.ts' ||
    (set.lazy && (PAGE_READ.has(file) || file === '_service/tools-collaborate.generated.ts'));
  const both = (file, text) => unwritten(file) || (files[`${set.at}/${file}`] = HEADER + text);
  const service = (file, text) =>
    unwritten(`_service/${file}`) || (files[`${set.at}/_service/${file}`] = HEADER + text);
  const client = (file, text) => unwritten(`_client/${file}`) || (files[`${set.at}/_client/${file}`] = HEADER + text);
  /* each tool's statement: what its tool.ts says, with what its disk/ folder adds */
  const shared = (side = '') =>
    all
      .map(
        one =>
          `import { tool as said_${one.id} } from '${fromGatherer(set, one, 'tool', side)}';\n` +
          one.disk
            .map(
              ([part, file]) =>
                `import { ${part} as ${part}_${one.id} } from '${fromGatherer(set, one, file, side)}';\n`,
            )
            .join('') +
          `const ${one.id} = { ...said_${one.id}${one.disk.map(([part]) => `, ${part}: ${part}_${one.id}`).join('')} } satisfies ToolShared;`,
      )
      .join('\n');

  /* what both sides read: every statement, and what is gathered of them */
  both(
    'tools-statements.generated.ts',
    `/* The tools of ${set.called}, each as its tool.ts says it is (src/tools/kind.ts, ToolShared), in the order of the
   catalogue (the at of each). */
import type { ToolShared } from '../kind';
${shared()}

const SAID = [
${list(all.map(one => one.id))}
] as const satisfies readonly ToolShared[];

const at = (tool: ToolShared): number => tool.at ?? 0;
export const TOOLS = [...SAID].sort((one, other) => at(one) - at(other));
/* the same, as what any tool says, for what asks of a field that some tools have */
export const STATEMENTS: readonly ToolShared[] = TOOLS;
/* each by its folder, as a tool that depends on it names it (src/tools/kind.ts, ToolNeed) */
export const NAMED: Readonly<Record<string, ToolShared>> = {
${list(all.map(one => `'${one.folder}': ${one.id}`))}
};
`,
  );
  both(
    'tools-kinds.generated.ts',
    `/* Every tool of ${set.called} as the catalogue has it, in the order of the catalogue (the at of each tool.ts). */
import type { ToolKind } from '../kind';
import { ${set.offers ? 'TOOLS, ' : ''}STATEMENTS } from './tools-statements.generated';

/* a tool without a kind cannot be placed, and is no kind of the catalogue (etalii.adp spec 113, FR-007) */
export const KINDS: readonly ToolKind[] = STATEMENTS.flatMap(tool => (tool.kind ? [tool.kind] : []));
${set.offers ? OFFERED : ''}`,
  );
  both(
    'tools-wizard.generated.ts',
    `/* What the tools of ${set.called} bring to the New Project wizard (src/tools/kind.ts, WizardPart): the options they
   are chosen by, the languages they name projects and files in, and their recipes, each from the tool.ts of its tool.
   src/core/service/common/catalogue/wizard.ts reads them. */
import type { WizardPart } from '../kind';
import { STATEMENTS } from './tools-statements.generated';

export const WIZARD: readonly WizardPart[] = STATEMENTS.flatMap(tool => (tool.wizard ? [tool.wizard] : []));
`,
  );
  both(
    'tools-starters.generated.ts',
    `/* What a new item starts with, by its kind: each from the tool.ts of its tool. A kind that is not named here starts
   with nothing, and its tool says so itself. */
import { STATEMENTS } from './tools-statements.generated';

export const STARTERS: Record<string, (name: string) => unknown> = Object.fromEntries(
  STATEMENTS.flatMap(tool => (tool.starter && tool.kind ? [[tool.kind.name, tool.starter] as const] : [])),
);
`,
  );
  both(
    'tools-disk.generated.ts',
    `/* The forms on disk of the tools of ${set.called} (src/tools/disk.ts), each from the tool.ts of its tool: those that
   keep a document as an .adp of its own, and those that keep it as the files of a folder, by the type of their kind.
   src/core/disk/document.ts and src/core/disk/folder.ts read them, with those of the other sets. */
import type { DiskForm, FolderForm } from '../disk';
import { STATEMENTS } from './tools-statements.generated';

const typeOf = (called: string): string => \`adp/\${called}\`;

export const FORMS: Readonly<Record<string, DiskForm<unknown>>> = Object.fromEntries(
  STATEMENTS.flatMap(tool =>
    tool.form && tool.kind ? [[typeOf(tool.kind.called), tool.form as DiskForm<unknown>] as const] : [],
  ),
);

/* what a file that names no kind of these is read as, where a tool reads it (its tool.ts says unnamed) */
const UNNAMED_BY = STATEMENTS.flatMap(tool => (tool.unnamed && tool.kind ? [tool.kind] : []));
if (UNNAMED_BY.length > 1) throw new Error(\`\${UNNAMED_BY.map(kind => kind.called).join(' and ')} both read unnamed files\`);
export const UNNAMED: string | undefined = UNNAMED_BY[0] && typeOf(UNNAMED_BY[0].called);

export const FOLDERS: Readonly<Record<string, FolderForm<unknown>>> = Object.fromEntries(
  STATEMENTS.flatMap(tool =>
    tool.folder && tool.kind ? [[typeOf(tool.kind.called), tool.folder as FolderForm<unknown>] as const] : [],
  ),
);
`,
  );
  const reads = all.filter(one => one.reads);
  both(
    'tools-reads.generated.ts',
    `/* What keeps a tool from reading a document, by its kind: each from the client/reads.ts of its tool, which both
   sides read. A kind whose tool reads real files that are JSON and is not the text editor is named here; the document
   of any other kind is not looked at. */
${reads.map(one => `import { kind as kind_${one.id} } from '${fromGatherer(set, one, 'tool')}';\nimport { reads as reads_${one.id} } from '${fromGatherer(set, one, 'client/reads')}';`).join('\n')}

/* the first member that is not what the tool reads, by its path and in words, or undefined where it reads the
   document */
export const READS: Record<string, (document: unknown) => string | undefined> = {
${reads.map(one => `  [kind_${one.id}.name]: reads_${one.id},`).join('\n')}
};
`,
  );
  const documents = all.filter(one => one.document);
  both(
    'tools-documents.generated.ts',
    `/* The shape of what each tool keeps of an item, where no other tool keeps the same: each from the folder of its tool. */
${documents.map(one => `export type * from '${fromGatherer(set, one, 'document')}';`).join('\n')}
${documents.length ? '' : 'export {};\n'}`,
  );

  /* what the service alone reads */
  const served = all.filter(one => one.service);
  const serviceImports = served
    .map(
      one =>
        (one.kind ? `import { kind as kind_${one.id} } from '${fromGatherer(set, one, 'tool', 'service')}';\n` : '') +
        `import { tool as ${one.id} } from '${fromGatherer(set, one, 'service/service', 'service')}';`,
    )
    .join('\n');
  service(
    'tools-service.generated.ts',
    `/* What the service reads of the tools of ${set.called}, each from the service/service.ts of its tool
   (src/tools/_service/statement.ts, ToolService), with the name of its kind and its type, where it has a kind. */
import type { ToolService } from '../../_service/statement';
${serviceImports}

export const SERVED: readonly { name?: string; type?: string; tool: ToolService }[] = [
${list(served.map(one => (one.kind ? `{ name: kind_${one.id}.name, type: \`adp/\${kind_${one.id}.called}\`, tool: ${one.id} }` : `{ tool: ${one.id} }`)))}
];
`,
  );
  /* Of a set whose tools a page loads when first needed, the pages read how its documents are shared and hold items
     of their own from those capabilities' files alone, so that no page carries the rest of a tool's service (etalii.adp
     spec 116, part I); of another, from its service/service.ts. */
  const sharing = served.filter(one => one.collaborates);
  const holding = served.filter(one => one.holds);
  if (set.offers)
    for (const one of [...sharing.filter(one => !one.collaborateFile), ...holding.filter(one => !one.insideFile)])
      throw new Error(
        `${one.of}/${one.folder}/service/service.ts takes collaborate or inside from elsewhere than ./collaborate/collaborate or ./inside/inside, as form`,
      );
  service(
    'tools-collaborate.generated.ts',
    set.lazy
      ? `/* The tools of ${set.called} whose documents a collaboration shares (spec 102), on a page: the kinds they share, by
   name, and how each is shared, by type, once it came, as the source of the page's tools says them (src/tools/_client/
   page-tools.ts; etalii.adp spec 116, part I; src/core/client/common/tools-given.ts). The service's set has them all at
   once (tools-collaborate-all.generated.ts). Collaborate reads them (src/tools/base/collaborate/service/forms.ts). */
import type { Sharing } from '../../../core/storage/collaborate/forms';
${pageToolsOf(set)}

/* the kinds a collaboration shares, by their names, before how they are shared came */
export const SHARING_KINDS: readonly string[] = PAGE_TOOLS.sharingKinds;
/* how each is shared, by the type of its kind, once it came */
export const SHARING_OF: Record<string, Sharing | readonly Sharing[]> = PAGE_TOOLS.sharingOf;
/* the same, as one list, which the set of the pages holds */
export const SHARED: Sharing[] = PAGE_TOOLS.shared;
/* Brings how every kind of the set is shared, where it is not here yet: done once it is, nothing where it is here
   already. SHARING_OF and SHARED are filled in place, so that the set made of them has it at once. */
export const sharingsReady = (): Promise<void> | undefined => PAGE_TOOLS.sharingsReady();
`
      : `/* The tools of ${set.called} whose documents a collaboration shares (spec 102), each with how it is shared, from
   its service/service.ts. Collaborate reads them (src/tools/base/collaborate/service/forms.ts). */
import type { Sharing } from '../../../core/storage/collaborate/forms';
import { SERVED } from './tools-service.generated';

export const SHARED: readonly Sharing[] = SERVED.flatMap(one => (one.tool.collaborate ? [one.tool.collaborate].flat() : []));
`,
  );
  if (set.lazy)
    service(
      'tools-collaborate-all.generated.ts',
      `/* The tools of ${set.called} whose documents a collaboration shares (spec 102), each with how it is shared, from its
   service/collaborate/collaborate.ts, for the set of the service, which has them all at once (tools-set.generated.ts);
   the pages that open a project bring them when a collaboration starts (tools-collaborate.generated.ts). */
import type { Sharing } from '../../../core/storage/collaborate/forms';
${sharing
  .map(one => {
    const { from, named } = capabilityOf(set, one, 'collaborate', 'service');
    return `import { ${named} as ${one.id} } from '${from}';`;
  })
  .join('\n')}

export const SHARED: readonly Sharing[] = [${sharing.map(one => (one.collaborateFile ? one.id : `${one.id}.collaborate`)).join(', ')}].flat();
`,
    );
  service(
    'tools-inside.generated.ts',
    set.lazy
      ? `/* The tools of ${set.called} whose documents hold items of their own, each with how it holds them, by the type of
   their kind, from its service/inside/inside.ts (src/tools/_service/inside.ts). src/tools/_service/insides.ts reads
   them. */
import type { InsideForm } from '../../_service/inside';
${kindsNamed(set, holding, 'service')}
${holding
  .map(one => {
    const { from, named } = capabilityOf(set, one, 'inside', 'service');
    return `import { ${named} as ${one.id} } from '${from}';`;
  })
  .join('\n')}

export const INSIDE: Readonly<Record<string, InsideForm<unknown>>> = {
${list(holding.map(one => `[\`adp/\${kind_${one.id}.called}\`]: ${one.insideFile ? one.id : `${one.id}.inside`} as InsideForm<unknown>`))}
};
`
      : `/* The tools of ${set.called} whose documents hold items of their own, each with how it holds them, by the type of
   their kind, from its service/service.ts (src/tools/_service/inside.ts). src/tools/_service/insides.ts reads them. */
import type { InsideForm } from '../../_service/inside';
import { SERVED } from './tools-service.generated';

export const INSIDE: Readonly<Record<string, InsideForm<unknown>>> = Object.fromEntries(
  SERVED.flatMap(one =>
    one.tool.inside && one.type ? [[one.type, one.tool.inside as InsideForm<unknown>] as const] : [],
  ),
);
`,
  );
  service(
    'tools-agent.generated.ts',
    `/* The tools of ${set.called} that the agent a person set may read and change the documents of, each with what it
   offers the agent, by the type of their kind, from its service/service.ts (src/tools/_service/agent.ts).
   src/tools/_service/agents.ts reads them. */
import type { AgentForm } from '../../_service/agent';
import type { ToolCalls } from '../../_service/tool-service';
import { SERVED } from './tools-service.generated';

export const AGENTS: Readonly<Record<string, AgentForm<unknown>>> = Object.fromEntries(
  SERVED.flatMap(one =>
    one.tool.agent && one.type ? [[one.type, one.tool.agent as AgentForm<unknown>] as const] : [],
  ),
);
/* what the pages of each kind ask its service (src/tools/_service/tool-service.ts), by the type of the kind */
export const CALLS: Readonly<Record<string, ToolCalls>> = Object.fromEntries(
  SERVED.flatMap(one => (one.tool.calls && one.type ? [[one.type, one.tool.calls] as const] : [])),
);
`,
  );
  service(
    'tools-checks.generated.ts',
    `/* The tools of ${set.called} that say what is wrong in the file of a document beside what keeps them from reading
   it, each by the name of its kind, from its service/service.ts (src/tools/_service/statement.ts, DocumentChecks).
   src/core/service/workspace/project.ts runs them whenever such a file is another. */
import type { DocumentChecks, FindingChecks } from '../../_service/statement';
import { SERVED } from './tools-service.generated';

export const CHECKS: Readonly<Record<string, DocumentChecks | FindingChecks>> = Object.fromEntries(
  SERVED.flatMap(one => (one.tool.checks && one.name ? [[one.name, one.tool.checks] as const] : [])),
);
`,
  );
  service(
    'tools-items.generated.ts',
    `/* The tools of ${set.called} whose documents hold items that can be linked with items of other documents, each by
   the name of its kind, from its service/service.ts (src/tools/_service/items.ts, ItemsForm).
   src/core/service/workspace/items.ts reads them. */
import type { ItemsForm } from '../../_service/items';
import { SERVED } from './tools-service.generated';

export const ITEMS: Readonly<Record<string, ItemsForm<unknown>>> = Object.fromEntries(
  SERVED.flatMap(one => (one.tool.items && one.name ? [[one.name, one.tool.items as ItemsForm<unknown>] as const] : [])),
);
`,
  );
  /* The schemas of the settings of the tools, as JSON in a module, so that the service checks an .adp with them whenever
     it is read, as the tests check the example's: no file is read for them where the service runs. */
  const schemas = [...(all.common ?? []), ...all.flatMap(one => (one.settings ? [one.settings] : []))].map(text =>
    JSON.stringify(JSON.parse(text)),
  );
  service(
    'tools-settings.generated.ts',
    `/* The schemas of the settings the .adp of an element of each kind of ${set.called} keeps, each from the
   settings-schema.json of its tool, with those they are made of. src/core/service/workspace/settings-checks.ts checks
   an .adp with them. */
export const SETTINGS_SCHEMAS: readonly object[] = [
${list(schemas)}
];
`,
  );
  const readers = all.filter(one => one.reader);
  both(
    'tools-html.generated.ts',
    `/* The readers of the tools of ${set.called} whose documents are the files of a folder (src/tools/disk.ts,
   FolderReader), by the type of their kind, each from the disk/html.ts of its tool: a reader may read with a
   parser for Node (spec 099, research R4), so the program and the build import them, and no page does (checks.mjs). */
import type { FolderReader } from '../disk';
${readers.map(one => `import { kind as kind_${one.id} } from '${fromGatherer(set, one, 'tool')}';\nimport { reader as reader_${one.id} } from '${fromGatherer(set, one, 'disk/html')}';`).join('\n')}

export const READERS: Readonly<Record<string, FolderReader<unknown>>> = {
${readers.map(one => `  [\`adp/\${kind_${one.id}.called}\`]: reader_${one.id} as FolderReader<unknown>,`).join('\n')}
};
`,
  );

  const stores = all.filter(one => one.serve);
  /* the program takes a set loaded when first needed from its packages, which carry no service of the storage */
  if (set.offers && stores.length)
    throw new Error(
      `${stores.map(one => `${one.of}/${one.folder}`).join(', ')} answer a service of the storage, which a tool of ${set.called} cannot`,
    );
  service(
    'tools-serve.generated.ts',
    `/* The tools of ${set.called} that answer a service of the storage contract, each from the service/serve.ts of its
   tool (etalii.adp spec 113, contracts/store-host.md), gathered by its being there: what answers runs in the program
   and the worker, so no page takes it in. Their entry points hand them on (src/core/service/workspace/store-host.ts). */
import type { StoreHost } from '../../_service/store-host';
${stores.map(one => `import { serve as serve_${one.id} } from '${fromGatherer(set, one, 'service/serve', 'service')}';`).join('\n')}

export const SERVES: readonly ((host: StoreHost) => void)[] = [${stores.map(one => `serve_${one.id}`).join(', ')}];
`,
  );
  service(
    'tools-set.generated.ts',
    `/* The set of ${set.called} as the shared code is given it (src/tools/set.ts): an entry point hands it on in its
   tools-given.ts, and no other module imports it. */
import type { ToolSet } from '../../set';
import { KINDS${set.offers ? ', OFFERED' : ''} } from '../tools-kinds.generated';
import { WIZARD } from '../tools-wizard.generated';
import { STARTERS } from '../tools-starters.generated';
import { FOLDERS, FORMS, UNNAMED } from '../tools-disk.generated';
import { READS } from '../tools-reads.generated';
import { SHARED } from './tools-collaborate${set.lazy ? '-all' : ''}.generated';
import { INSIDE } from './tools-inside.generated';
import { AGENTS, CALLS } from './tools-agent.generated';
import { CHECKS } from './tools-checks.generated';
import { ITEMS } from './tools-items.generated';
import { SETTINGS_SCHEMAS } from './tools-settings.generated';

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
  agents: AGENTS,
  calls: CALLS,
  checks: CHECKS,
  items: ITEMS,
  settingsSchemas: SETTINGS_SCHEMAS,
};
`,
  );

  /* what the pages alone read: of the tools with a kind, by the name of their kind, and of those without one, which
     add ways to the kinds of others (ToolClient.adds), as a list */
  const shown = all.filter(one => one.client && one.kind);
  const adding = all.filter(one => one.client && !one.kind);
  if (set.lazy)
    client(
      'tools-client.generated.ts',
      `/* What the pages read of the tools of ${set.called}, each from the client/client.ts of its tool
   (src/tools/_client/statement.ts, ToolClient), by the name of its kind, as the source of the page's tools says there
   are (src/tools/_client/page-tools.ts): the code of a tool's views is loaded when a page first asks for its kind
   (src/tools/_client/shown.ts). */
import type { ToolClient } from '../../_client/statement';
${pageToolsOf(set)}

export const TOOLS_SHOWN = PAGE_TOOLS.shown;
export const SHOWN: ReadonlyMap<string, ToolClient> = TOOLS_SHOWN.shown;
/* brings the tools of kinds, and says when one came that was asked for */
export const loadKinds = (kinds: Iterable<string>): Promise<boolean> => TOOLS_SHOWN.want(kinds);
export const onToolArrived = (listener: () => void): void => TOOLS_SHOWN.onArrived(listener);

/* the tools without a kind, which add ways to the kinds of others, once they came */
export const ADDING: readonly ToolClient[] = TOOLS_SHOWN.adding;
`,
    );
  else
    client(
      'tools-client.generated.ts',
      `/* What the pages read of the tools of ${set.called}, each from the client/client.ts of its tool
   (src/tools/_client/statement.ts, ToolClient), by the name of its kind. A page takes in no form on disk: the kind of
   each is read from its tool.ts. */
import type { ToolClient } from '../../_client/statement';
import { ShownTools } from '../../_client/shown';
${kindsNamed(set, shown, 'client')}
${[...shown, ...adding].map(one => `import { tool as ${one.id} } from '${fromGatherer(set, one, 'client/client', 'client')}';`).join('\n')}

export const TOOLS_SHOWN = new ShownTools(
  [
${list(shown.map(one => `[kind_${one.id}.name, ${one.id}]`))}
  ],
  new Map<string, () => Promise<ToolClient>>(),
);
export const SHOWN: ReadonlyMap<string, ToolClient> = TOOLS_SHOWN.shown;
/* brings the tools of kinds, and says when one came that was asked for */
export const loadKinds = (kinds: Iterable<string>): Promise<boolean> => TOOLS_SHOWN.want(kinds);
export const onToolArrived = (listener: () => void): void => TOOLS_SHOWN.onArrived(listener);

/* the tools without a kind, which add ways to the kinds of others */
export const ADDING: readonly ToolClient[] = [${adding.map(one => one.id).join(', ')}];
`,
    );
  /* Of a set whose tools a page loads when first needed: what the pages read of each before a document of it is held,
     its form on disk and what keeps it from reading a document, loaded the first time a document of its kind is read
     (etalii.adp spec 116, part I); the form of the tool that reads files that name no kind is there from the start. */
  if (set.lazy) {
    client(
      'tools-later.generated.ts',
      `/* What the pages read of the tools of ${set.called} before a document of a kind is held, as the source of the
   page's tools says there are (src/tools/_client/page-tools.ts): the kind of each, and its form on disk, what keeps it
   from reading a document and how its documents hold items, loaded the first time a document of its kind is read
   (src/core/client/common/tools-given.ts). */
${pageToolsOf(set)}

export type { Later } from '../../_client/page-tools';
/* every kind of the set, as a statement that says its kind's name and type alone */
export const KINDS_ONLY = PAGE_TOOLS.kindsOnly;
/* the forms, what keeps each from reading a document and how documents hold items, filled as they come */
export const FIRST_FORMS = PAGE_TOOLS.forms;
export const FIRST_READS = PAGE_TOOLS.reads;
export const INSIDES = PAGE_TOOLS.insides;
/* by the type of a kind, what brings them */
export const LATER = PAGE_TOOLS.later;
/* the type of the kind a file that names none is read as, once the tools were said */
export const unnamedOf = (): string | undefined => PAGE_TOOLS.unnamed;
`,
    );
    /* the tools as the unit tests take them, from their folders (src/tools/_client/page-tools.ts); no page imports it */
    const sources = all.filter(one => one.kind || one.client || one.part);
    const at = (one, file) => fromGatherer(set, one, file, 'client');
    client(
      'tools-bundled.generated.ts',
      `/* The tools of ${set.called} as the unit tests take them (src/tools/_client/page-tools.ts, PageTool): each part from
   the file of its tool's folder, loaded when it is first needed. A page takes them from their packages
   (src/tools/_client/page-packages.ts) and imports this not. */
${sources.some(one => one.disk.some(([part]) => part === 'form')) ? "import type { DiskForm } from '../../disk';" : ''}
${sources.some(one => one.holds) ? "import type { InsideForm } from '../../_service/inside';" : ''}
import type { PageTool } from '../../_client/page-tools';
${sources
  .filter(one => one.says.includes('language'))
  .map(one => `import { language as language_${one.id} } from '${at(one, 'client/language')}';`)
  .join('\n')}
${kindsNamed(
  set,
  sources.filter(one => one.kind),
  'client',
)}

export const BUNDLED: readonly PageTool[] = [
${list(
  sources
    .map(one =>
      [
        `tool: '${one.folder}'`,
        ...(one.kind ? [`kind: kind_${one.id}`] : []),
        ...(one.unnamed ? ['unnamed: true'] : []),
        ...(one.says.includes('language') ? [`language: language_${one.id}`] : []),
        ...(one.client ? [`client: async () => (await import('${at(one, 'client/client')}')).tool`] : []),
        ...(one.disk.some(([part]) => part === 'form')
          ? [`form: async () => (await import('${at(one, 'disk/disk')}')).form as DiskForm<unknown>`]
          : []),
        ...(one.reads ? [`reads: async () => (await import('${at(one, 'client/reads')}')).reads`] : []),
        ...(one.collaborates
          ? [
              `collaborate: async () => (await import('${capabilityOf(set, one, 'collaborate', 'client').from}')).${one.collaborateFile ? 'form' : 'tool.collaborate'}`,
            ]
          : []),
        ...(one.holds
          ? [
              `inside: async () => (await import('${capabilityOf(set, one, 'inside', 'client').from}')).${one.insideFile ? 'form' : 'tool.inside'} as InsideForm<unknown>`,
            ]
          : []),
        ...(one.says.includes('linked')
          ? [`linked: async () => (await import('${at(one, 'client/properties')}')).linked`]
          : []),
        ...(one.part ? [`part: async () => (await import('${at(one, 'client/part')}')).part`] : []),
      ].join(', '),
    )
    .map(fields => `{ ${fields} }`),
)}
];
`,
    );
  }
  /* what the tools add to the page itself, each from the client/part.ts of its tool (etalii.adp spec 113,
     contracts/page-part.md), gathered by its being there */
  const parts = all.filter(one => one.part);
  client(
    'tools-parts.generated.ts',
    `/* What the tools of ${set.called} add to the page besides views of their items, each from the client/part.ts of its
   tool (etalii.adp spec 113, contracts/page-part.md): the page starts each and draws it when it draws. */
import type { PagePart } from '../../../core/client/common/tool/kit';
${
  set.lazy
    ? `${pageToolsOf(set)}

/* as the source of the page's tools says them (src/tools/_client/page-tools.ts), once they came (allReady) */
export const PARTS: readonly PagePart[] = PAGE_TOOLS.parts;`
    : `${parts.map(one => `import { part as ${one.id} } from '${fromGatherer(set, one, 'client/part', 'client')}';`).join('\n')}

export const PARTS: readonly PagePart[] = [${parts.map(one => one.id).join(', ')}];`
}
`,
  );
  client(
    'tools-views.generated.ts',
    `import type { VNode } from 'preact';
import type { ToolClient } from '../../_client/statement';
import type { Tool } from '../../../core/client/common/tool/kit';
import { ADDING, SHOWN, TOOLS_SHOWN } from './tools-client.generated';

const of = (kind: string): ToolClient | undefined => TOOLS_SHOWN.of(kind);
/* the ways the tools without a kind add to the kinds of others, of kinds that have a tool here, as far as they came */
const addedTo = (kind: string) =>
  SHOWN.has(kind) ? ADDING.flatMap(tool => tool.adds ?? []).filter(added => added.kind === kind) : [];
/* the view of a kind; a kind that opens in no tool has none */
export const viewOf = (kind: string): Tool | undefined => of(kind)?.view;
/* the ways a kind shows in, in the order of their buttons: its tool's, and right of them those others add to it */
export const showsOf = (kind: string): NonNullable<ToolClient['shows']> => {
  const own = of(kind)?.shows ?? [];
  const added = addedTo(kind).map(one => one.way).filter(way => !own.includes(way));
  return added.length ? [...own, ...added] : own;
};
/* what draws a way another tool adds to a kind, where it is one */
export const addedOf = (kind: string, way: string): Tool | undefined =>
  of(kind)?.shows?.includes(way as never) ? undefined : addedTo(kind).find(one => one.way === way)?.view;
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
export const menuOf = (kind: string): NonNullable<ToolClient['menu']> => {
  const menus = [of(kind)?.menu, ...addedTo(kind).map(one => one.menu)].flatMap(menu => (menu ? [menu] : []));
  return (item, host) => menus.flatMap(menu => menu(item, host));
};
`,
  );
  client(
    'tools-properties.generated.ts',
    `import type { Item, PropGroup, ToolHost } from '../../../core/client/common/tool/kit';
${
  set.lazy
    ? `${pageToolsOf(set)}
import { TOOLS_SHOWN } from './tools-client.generated';

/* what the tool says that says what a link is, once it came (src/tools/_client/page-tools.ts) */
const LINKED = PAGE_TOOLS.linked;`
    : `import { SHOWN, TOOLS_SHOWN } from './tools-client.generated';

const LINKED = [...SHOWN.values()].flatMap(tool => (tool.linked ? [tool.linked] : []));
if (LINKED.length > 1) throw new Error('more than one tool says what a link is');`
}
/* what a link says of itself; it shows as the element it leads to, so it is asked of an item of any kind */
export const linkedOf = (item: Item, host: ToolHost): PropGroup | false => (LINKED[0] ? LINKED[0](item, host) : false);
/* the group of an item that is of its kind alone, where its tool has one */
export const propertiesOf = (item: Item, host: ToolHost): PropGroup | false =>
  TOOLS_SHOWN.of(item.kind)?.properties?.(item, host) ?? false;
`,
  );
  client(
    'tools-languages.generated.ts',
    `/* The languages the code editor highlights a text as: each from the client/language.ts (in a set loaded when first
   needed) or the client/client.ts of the tool of its files. A file
   is of the language its name ends as. */
import type { Language } from '../../_client/language';
${
  set.lazy
    ? `${pageToolsOf(set)}

/* the languages, as the source of the page's tools says them (src/tools/_client/page-tools.ts): there once it said them */
export const LANGUAGES: readonly Language[] = PAGE_TOOLS.languages;
export const languagesReady = (): Promise<void> | undefined => undefined;`
    : `import { SHOWN } from './tools-client.generated';

export const LANGUAGES: readonly Language[] = [...SHOWN.values()].flatMap(tool => (tool.language ? [tool.language] : []));
export const languagesReady = (): Promise<void> | undefined => undefined;`
}
`,
  );
  return files;
}

/* The gatherers are written as from a set's folder in src/tools/; those of a set elsewhere import what is not of the
   set from where it is. */
const AS_IF = 'src/tools/_set';
function placed(set, files) {
  if (set.at.startsWith('src/tools/')) return files;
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

/* where gatherers were written before, and are written no more: a set's client/ and service/ (now _client/ and
   _service/), and the sets' former folders (src/tools/adp, admin, client and service). git leaves what it ignores
   behind when the files beside it move, so what an earlier tools.mjs wrote is taken away here, file by file and only
   where it says that tools.mjs wrote it, and a folder that is left empty goes with it. */
const FORMER = ['src/tools/adp', 'src/tools/admin', 'src/tools/client', 'src/tools/service', 'src/tools/designers'];
function removeFormer(root, written) {
  const folders = [
    ...SETS.flatMap(set => [
      set.at,
      `${set.at}/client`,
      `${set.at}/service`,
      `${set.at}/_client`,
      `${set.at}/_service`,
    ]),
    'src/tools/_client',
    'src/tools/_service',
    ...FORMER.flatMap(at => [at, `${at}/client`, `${at}/service`]),
  ];
  for (const folder of folders) {
    const at = join(root, folder);
    if (!existsSync(at)) continue;
    for (const one of readdirSync(at, { withFileTypes: true }))
      if (
        one.isFile() &&
        one.name.endsWith('.ts') &&
        !(`${folder}/${one.name}` in written) &&
        read(join(at, one.name))?.startsWith(HEADER.slice(0, 30))
      )
        rmSync(join(at, one.name));
  }
  /* the deepest first, so that a former set's folder is empty once its client/ and service/ are gone */
  for (const folder of [...folders].reverse()) {
    const at = join(root, folder);
    if (existsSync(at) && !readdirSync(at).length) rmdirSync(at);
  }
}

/* writes the gatherers of every set whose folders are under root, or, with check, answers those that differ */
export async function writeGatherers({ root = '.', check = false } = {}) {
  const options = JSON.parse(readFileSync(join(root, '.prettierrc.json'), 'utf8'));
  const differ = [];
  const found = SETS.map(set => tools(root, set));
  /* a tool is named by its folder in every set (a needs names it so, etalii.adp spec 113, research R3), so no two sets
     have a tool of the same name */
  const where = new Map();
  for (const [at, all] of found.entries())
    for (const one of all) {
      if (where.has(one.folder) && where.get(one.folder) !== SETS[at].at)
        throw new Error(`${where.get(one.folder)} and ${one.of} both have a tool ${one.folder}`);
      where.set(one.folder, SETS[at].at);
    }
  const written = Object.assign({}, ...SETS.map((set, at) => placed(set, gatherers(set, found[at]))));
  /* what Plicea lends the code of a version of a tool it loads, on each side (tool-modules.mjs) */
  const lent = lentModules(root);
  for (const side of ['client', 'service'])
    written[`src/tools/_${side}/tools-modules.generated.ts`] = HEADER + lendingText(side, lent[side]);
  written['src/tools/_service/tools-modules-later.generated.ts'] = HEADER + laterText(lent.service);
  /* and the public faces of the tools on the service's side, for a program made with the sets as their gatherers make
     them (src/core/service/workspace/tools-given.ts) */
  written['src/tools/_service/tools-faces.generated.ts'] = HEADER + facesText(root);
  /* and what it lends the services of the storage contract the tools answer, which the program and the online
     version's worker run (src/core/service/workspace/tools-packaged.ts) */
  written['src/tools/_service/tools-serve-modules.generated.ts'] = HEADER + lendingText('service', lent.serve);
  for (const [file, text] of Object.entries(written)) {
    const formatted = await format(text, { ...options, parser: 'typescript', filepath: file });
    const path = join(root, file);
    if (read(path) === formatted) continue;
    if (check) differ.push(file);
    else {
      /* the _client/ and _service/ folders of a set hold nothing but gatherers, which are not in the repository, so a
         fresh checkout has neither */
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, formatted);
    }
  }
  if (!check) removeFormer(root, written);
  return differ;
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('tools.mjs')) {
  const check = process.argv.includes('--check');
  const differ = await writeGatherers({ check });
  if (differ.length) {
    console.error(
      `These files differ from what the folders of the tools say; run node scripts/tools.mjs:\n  ${differ.join('\n  ')}`,
    );
    process.exit(1);
  }
}

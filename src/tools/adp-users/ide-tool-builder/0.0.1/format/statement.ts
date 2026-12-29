/* What a tool says of itself, written from its .adpt file: its tool.ts (src/core/platform/kind.ts, ToolShared), its
   package.json. The Tool builder writes both each time the code is made, copied, checked or built, so that nobody changes
   them by hand and the .adpt file says it all. */
import type { BuilderDocument } from '../document';
import { RANGE, shortOf } from '../document';
import { literal, quoted } from './literal';

const WORDS = { diagram: 'Diagram', designer: 'Designer', editor: 'Editor' } as const;
/* where a tool that says nothing of it stands in the catalogue: after those Plicea comes with */
const LAST = 9000;
const filled = <V>(list: readonly V[] | undefined): readonly V[] | undefined => (list?.length ? list : undefined);

/** The kind of item it is, for a tool that is applied to a file or a folder. */
export function kindOf(doc: BuilderDocument): Record<string, unknown> | undefined {
  const { applies } = doc;
  if (applies.to !== 'file' && applies.to !== 'folder') {
    return undefined;
  }
  const stored = applies.to === 'file' ? applies.file : filled(applies.holds);
  return {
    name: doc.tool,
    label: doc.name,
    icon: doc.icon,
    colour: doc.colour,
    ...(stored ? { stored } : {}),
    ...(filled(applies.also) ? { also: applies.also } : {}),
    ...(doc.is === 'none' ? {} : { tool: doc.tool, word: WORDS[doc.is] }),
    ...(filled(applies.takes) ? { takes: applies.takes } : {}),
    ...(stored ? { files: true } : {}),
    ...(applies.text ? { text: true } : {}),
    ...(applies.holdsFiles ? { holdsFiles: true } : {}),
    ...(applies.holdsGroups ? { holdsGroups: true } : {}),
    ...(applies.everywhere ? { everywhere: true } : {}),
    ...(applies.adopts ? { adopts: true } : {}),
    ...doc.kind,
  };
}

interface Part {
  readonly name: string;
  readonly said: string;
  readonly type: string;
  readonly about: string;
  readonly value: unknown;
}

function partsOf(doc: BuilderDocument): Part[] {
  const kind = kindOf(doc);
  const more = doc.more ?? {};
  const label = !kind && typeof more.label === 'string' && !more.named;
  const parts: Part[] = [];
  const add = (name: string, type: string, about: string, value: unknown, said = type): void => {
    if (value !== undefined) {
      parts.push({ name, said, type, about, value });
    }
  };
  add('kind', 'ToolKind', 'the kind of item it is', kind);
  if (kind) {
    add('at', '', 'where it stands in the catalogue', doc.at ?? LAST);
  } else if (!label) {
    add('named', 'ToolNamed', 'what its settings and its functions of the agent go by', {
      ...(more.named as object | undefined),
      name: doc.tool,
      says: shortOf(doc),
      label: doc.name,
    });
  }
  if (doc.applies.to === 'items') {
    add('addedTo', 'ToolAddedTo', 'what a person adds it to, with Add Tool', {
      label: doc.name,
      kinds: doc.applies.kinds ?? [],
    });
  }
  /* a range is said where it is not the usual one, as in every tool Plicea comes with */
  const needs = doc.needs.map(({ range, ...need }) => (range === RANGE ? need : { ...need, range }));
  add('needs', 'ToolNeed', 'the tools it is made with', needs, 'readonly ToolNeed[]');
  add('io', 'ToolIo', "what its service reaches beyond the project's files", doc.reaches);
  add('discovery', 'ToolDiscovery', 'what a person finds it by', {
    purpose: doc.purpose,
    about: doc.about || `${doc.name}.`,
    keywords: doc.keywords,
    ...(more.discovery as object | undefined),
  });
  add('runsOn', 'ToolPlace', 'where it runs', doc.runsOn, 'readonly ToolPlace[]');
  add('tag', '', 'how far it is, as Settings > Tools shows it', doc.tag === '' ? undefined : doc.tag);
  return parts;
}

/** Whether a tool can be loaded at all: what a person finds of it in the catalogue is its kind, and the rest its name. */
const MADE = new Set(['named', 'discovery']);

/** The text of its tool.ts. */
export function toolText(doc: BuilderDocument): string {
  const parts = partsOf(doc);
  const rest = Object.entries(doc.more ?? {}).filter(([key]) => !MADE.has(key));
  const types = [...new Set(['ToolShared', ...parts.map(one => one.type).filter(Boolean)])].sort((one, other) =>
    one < other ? -1 : 1,
  );
  const imported = types.map(one => `  ${one},`).join('\n');
  const members = [...parts.map(one => one.name), ...rest.map(([key, value]) => `${key}: ${literal(value, 2)}`)];
  return `/* What ${doc.name} says of itself (src/core/platform/kind.ts, ToolShared). The Tool builder writes this file from the
   .adpt file of the tool: change that one, and this follows. */
import type {
${imported}
} from ${quoted('../../../../core/platform/kind')};

${parts
  .map(({ name, said, about, value }) =>
    said
      ? `/* ${about} */\nexport const ${name} = ${literal(value, 0, name.length + 60)} as const satisfies ${said};`
      : `/* ${about} */\nexport const ${name} = ${literal(value)};`,
  )
  .join('\n\n')}

export const tool = { ${members.join(', ')} } satisfies ToolShared;
`;
}

/** The text of its package.json, as a package of npm: what it is and the tools it needs. */
export function packageText(doc: BuilderDocument): string {
  const named = (tool: string): string => `@etalii/adp-plicea-tool-${tool}`;
  const optional = doc.needs.filter(one => one.optional);
  return `${JSON.stringify(
    {
      name: named(doc.tool),
      version: doc.version,
      description: doc.about || `${doc.name}, a tool of Plicea.`,
      keywords: ['plicea', 'plicea-tool', 'adp'],
      type: 'module',
      files: ['tool.json', '*.js', 'style.css', 'settings-schema.json', 'docs/'],
      ...(doc.needs.length
        ? { peerDependencies: Object.fromEntries(doc.needs.map(one => [named(one.tool), one.range])) }
        : {}),
      ...(optional.length
        ? { peerDependenciesMeta: Object.fromEntries(optional.map(one => [named(one.tool), { optional: true }])) }
        : {}),
    },
    null,
    2,
  )}\n`;
}

/** The files the Tool builder writes itself, by their paths in the folder of the code. */
export function writtenFiles(doc: BuilderDocument): Record<string, string> {
  return { 'tool.ts': toolText(doc), 'package.json': packageText(doc) };
}

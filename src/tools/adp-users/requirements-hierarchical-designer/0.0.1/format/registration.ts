/* The registration of a requirement document (etalii.adp definitions/designers/hierarchical-requirement.md, "The
   registration"): an .adp file beside the Markdown file whose line 1 is the designer type. It holds only what an agent
   does not need to read: the colours and order of the tag, category and state lists, what is collapsed, the stored
   filters and the widths of the columns of items. A block is absent or complete, and one the designer does not know
   is kept as written. Nothing here knows a page, a disk or Plicea. */
import { linesOf, lowerAscii, ORIGIN } from './body';
import { nth } from '../../../../../core/platform/present';

export const COLOURS = [
  'default',
  'gray',
  'brown',
  'orange',
  'yellow',
  'green',
  'blue',
  'purple',
  'pink',
  'red',
] as const;

/* the blocks the designer knows, in the order they are written in */
export const BLOCKS = ['tags', 'categories', 'states', 'collapsed', 'filters', 'widths'] as const;
export type BlockName = (typeof BLOCKS)[number];

/* what a list holds while its block is absent */
export const INITIAL: Readonly<Record<string, ReadonlyArray<readonly [string, string]>>> = {
  tags: [],
  categories: [
    ['functional', 'blue'],
    ['non-functional', 'purple'],
    ['technical', 'brown'],
  ],
  states: [
    ['proposed', 'gray'],
    ['accepted', 'green'],
    ['rejected', 'red'],
    ['done', 'blue'],
  ],
};

export interface Block {
  name: string;
  /* its entries, each a key and a value; a line that is none is kept as it is (raw) */
  entries: Array<{ key: string; value: string; raw?: string }>;
}

export interface Registration {
  /* whether there is a file */
  exists: boolean;
  /* the lines between line 1 and the first block, as written: `body: <file name>` among them */
  head: string[];
  blocks: Block[];
  eol: string;
  /* the blocks the designer does not know, by their names */
  unknown: string[];
  /* why it cannot be read, or empty */
  unreadable: string;
}

/* whether a text is a registration of FBL: line 1 is a designer type and nothing else */
export const isRegistration = (text: string): boolean => /^\uFEFF?[a-z0-9][\w.-]*\/[\w.-]+[ \t]*(\r?\n|$)/i.test(text);

/* The registration beside a requirements body: its head, its blocks and what Plicea does not know of it. */
export function readRegistration(text: string | undefined): Registration {
  const registration: Registration = {
    exists: text !== undefined,
    head: [],
    blocks: [],
    eol: '\n',
    unknown: [],
    unreadable: '',
  };
  if (text === undefined) {
    return registration;
  }
  const lines = linesOf(text);
  registration.eol = lines.find(line => line.eol)?.eol ?? '\n';
  if ((lines[0]?.text ?? '').replace(/^\uFEFF/, '').trim() !== ORIGIN) {
    registration.unreadable = `Its first line is not ${ORIGIN}.`;
    return registration;
  }
  let block: Block | null = null;
  for (const { text: line } of lines.slice(1)) {
    const header = /^([A-Za-z][\w-]*):[ \t]*$/.exec(line);
    if (header) {
      block = { name: nth(header, 1), entries: [] };
      registration.blocks.push(block);
      continue;
    }
    if (!block) {
      registration.head.push(line);
      continue;
    }
    if (line.trim() === '') {
      continue;
    }
    const at = line.lastIndexOf(': ');
    if (/^ {2}\S/.test(line) && at > 2) {
      block.entries.push({ key: line.slice(2, at), value: line.slice(at + 2).trim() });
    } else {
      block.entries.push({ key: '', value: '', raw: line });
    }
  }
  registration.unknown = registration.blocks
    .map(one => one.name)
    .filter(name => !(BLOCKS as readonly string[]).includes(name));
  return registration;
}

/* The registration as it is written, with the body it is beside. */
export function writeRegistration(registration: Registration, bodyName: string): string {
  const head = registration.exists ? registration.head.filter(line => line.trim() !== '') : [`body: ${bodyName}`];
  const lines = [ORIGIN, ...head];
  for (const block of registration.blocks) {
    lines.push(`${block.name}:`);
    for (const entry of block.entries) {
      lines.push(entry.raw ?? `  ${entry.key}: ${entry.value}`);
    }
  }
  return lines.map(line => line + registration.eol).join('');
}

export const blockOf = (registration: Registration, name: string): Block | undefined =>
  registration.blocks.find(block => block.name === name);

/* a copy of a registration to change: its blocks are its own */
export const copyOf = (registration: Registration): Registration => ({
  ...registration,
  head: [...registration.head],
  blocks: registration.blocks.map(block => ({ name: block.name, entries: block.entries.map(entry => ({ ...entry })) })),
});

/* the block of a name, made where there is none, at its place among the blocks the designer knows */
export function blockFor(registration: Registration, name: BlockName, initial: () => Block['entries']): Block {
  const held = blockOf(registration, name);
  if (held) {
    return held;
  }
  const block: Block = { name, entries: initial() };
  const later = new Set<string>(BLOCKS.slice(BLOCKS.indexOf(name) + 1));
  const at = registration.blocks.findIndex(one => later.has(one.name));
  if (at < 0) {
    registration.blocks.push(block);
  } else {
    registration.blocks.splice(at, 0, block);
  }
  return block;
}

/* the entry of a block by its key, compared as names are: ignoring the case of ASCII letters */
export const entryOf = (block: Block | undefined, key: string): Block['entries'][number] | undefined =>
  block?.entries.find(entry => !entry.raw && lowerAscii(entry.key) === lowerAscii(key));

/* the file a registration is kept in, beside its document: web-shop.adp for web-shop.md */
export const registrationPath = (bodyFile: string): string => bodyFile.replace(/\.(md|markdown)$/i, '') + '.adp';

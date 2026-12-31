/* The icons Plicea has, read from the sources of the symbols of the IDE (ide-symbols): the ones of its page, those of
   its library, and those of each domain, with the words each is found by. */
import type { CodeFinding, FoundIcons, ToolCode } from '../format/work';
import type { Plicea } from './plicea';

interface Icon {
  readonly name: string;
  readonly label: string;
  readonly words: string;
}
const MOST = 120;
/* 'folder:Folder;directory' in the lists of the library */
const LISTED = /\b([a-z][a-z0-9-]*):([A-Z][^;'|\n]*);([^'|\n]*)/g;
const DRAWN = /^ {2}'?([a-z][a-z0-9-]*)'?:/gm;

const kept = new WeakMap<Plicea, ReadonlyMap<string, Icon>>();
function iconsOf(known: Plicea): ReadonlyMap<string, Icon> {
  const there = kept.get(known);
  if (there) {
    return there;
  }
  const at = known.tools.get('ide-symbols') ?? '';
  const text = (file: string): string => known.files[`${at}/${file}`] ?? '';
  const icons = new Map<string, Icon>();
  const add = (icon: Icon): void => {
    const was = icons.get(icon.name);
    icons.set(icon.name, was ? { ...was, words: `${was.words} ${icon.words}` } : icon);
  };
  for (const [, name = '', label = '', words = ''] of text('service/icon-library.ts').matchAll(LISTED)) {
    add({ name, label, words });
  }
  const domains = JSON.parse(text('service/icon-domains.json') || '[]') as ReadonlyArray<{
    readonly words: string;
    readonly icons: readonly Icon[];
  }>;
  domains.forEach(domain => {
    domain.icons.forEach(({ name, label, words }) => {
      add({ name, label, words: `${words} ${domain.words}` });
    });
  });
  /* what is drawn and in no list is an icon as well, by its name alone */
  for (const file of ['client/icons.ts', 'service/icon-library.ts']) {
    for (const [, name = ''] of text(file).matchAll(DRAWN)) {
      if (!icons.has(name)) {
        add({ name, label: name.replace(/-/g, ' '), words: '' });
      }
    }
  }
  kept.set(known, icons);
  return icons;
}

/** The icons that have every word asked. */
export function iconsFor(known: Plicea, asked: string): FoundIcons {
  const words = asked.toLowerCase().split(/\s+/).filter(Boolean);
  const found = [...iconsOf(known).values()].filter(one =>
    words.every(word => `${one.name} ${one.label} ${one.words}`.toLowerCase().includes(word)),
  );
  return {
    icons: found.slice(0, MOST).map(({ name, label }) => ({ name, label })),
    more: Math.max(0, found.length - MOST),
  };
}

/** What is wrong with the icon the tool has: there is none of that name. */
export const unknownIcon = (known: Plicea, { doc }: ToolCode): CodeFinding[] =>
  iconsOf(known).has(doc.icon)
    ? []
    : [
        {
          path: '',
          line: 1,
          column: 1,
          message: `Plicea has no icon called ${doc.icon}, so the tool shows as a plain file. Choose another one.`,
          severity: 'warning',
        },
      ];

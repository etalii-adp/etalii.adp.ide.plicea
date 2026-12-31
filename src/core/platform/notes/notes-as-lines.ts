/* A note as an entry of a list in YAML on a line of its own, for the files whose writer keeps every entry on one line. */
import type { KeptNote } from './notes';

/** The keys of a note, in the order they are written. */
export const NOTE_KEYS = ['id', 'text', 'colour', 'x', 'y', 'width', 'height', 'author', 'addedAt'] as const;

/* a word that reads as a text without quotes: none that begins as a number does, or that YAML reads otherwise */
const said = (value: string | number): string =>
  typeof value === 'number' || /^(?!(?:true|false|null|yes|no|on|off)$)[a-z][a-z0-9]*$/.test(value)
    ? String(value)
    : JSON.stringify(value);

/** The line of a note. */
export const noteLine = (note: Readonly<KeptNote>): string =>
  `  - { ${NOTE_KEYS.flatMap(key => {
    const value = note[key];
    return value === undefined
      ? []
      : `${key}: ${key === 'text' || key === 'author' ? JSON.stringify(value) : said(value)}`;
  }).join(', ')} }`;

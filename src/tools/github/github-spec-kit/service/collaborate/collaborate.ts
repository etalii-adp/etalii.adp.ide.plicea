/* How a Spec Kit item is shared by a collaboration (spec 102, applied to etalii.adp spec 112): the text of its
   .speckit.yaml and each file of its project, an object of its own named by its path, so that a task one person ticks
   and another another, in one tasks.md at once, are both kept: a change of a file carries the text it was changed
   from, and the host merges both, as the blocks of a text document are merged. The host's page hands the files
   (src/core/client/common/collaborate/session.ts, `files`); a guest's page reads them from its document (../../shared.ts).
   Nothing here reads a disk, draws, or knows a network. */
import type { SharedForm } from '../../../../../core/storage/collaborate/forms';
import { jsonForm } from '../../../../../core/storage/collaborate/json-form';
import type { Lines, Shared } from '../../../../../core/storage/collaborate/patch';
import { mergedText } from '../../../../../core/storage/collaborate/text';
import { isShared, projectFiles, rootOf, sharedOfText, sharedText, type SharedSpecKit } from '../../document';

/* the item's own text, or a file of its project by its path; null is a file whose text is not shared */
interface Part {
  id: string;
  path: string;
  text: string | null;
  /* of the item's own part: the files the host's page cannot save */
  unwritable?: string[];
  /* what a participant changed the text from, as a change travels; never held */
  was?: string;
}
const ITEM = 'item';
const MOST_PATH = 1024;
const MOST_TEXT = 1024 * 1024;
const KEYS = new Set(['id', 'path', 'text', 'unwritable', 'was']);
/* an id of the protocol for a path: a word of letters and digits (FNV-1a, two rounds) */
function idOf(path: string): string {
  let one = 0x811c9dc5;
  let two = 0x01000193;
  for (let at = 0; at < path.length; at++) {
    one = Math.imul(one ^ path.charCodeAt(at), 0x01000193) >>> 0;
    two = Math.imul(two ^ path.charCodeAt(at), 0x811c9dc5) >>> 0;
  }
  return `f${one.toString(36)}${two.toString(36)}`;
}

const lineOf = (part: Part): string =>
  JSON.stringify({
    id: part.id,
    path: part.path,
    text: part.text,
    ...(part.unwritable ? { unwritable: part.unwritable } : {}),
    ...(part.was !== undefined ? { was: part.was } : {}),
  });
function objectOf(line: string): Part | undefined {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return undefined;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const part = value as Record<string, unknown>;
  if (Object.keys(part).some(key => !KEYS.has(key))) return undefined;
  if (typeof part.path !== 'string' || part.path.length > MOST_PATH || part.path.includes('\0')) return undefined;
  if (part.id !== (part.path ? idOf(part.path) : ITEM)) return undefined;
  if (part.text !== null && (typeof part.text !== 'string' || part.text.length > MOST_TEXT)) return undefined;
  if (part.path && part.path.split('/').some(step => step === '..' || step === '')) return undefined;
  if (part.was !== undefined && (typeof part.was !== 'string' || part.was.length > MOST_TEXT)) return undefined;
  const unwritable = part.unwritable;
  if (
    unwritable !== undefined &&
    (part.path ||
      !Array.isArray(unwritable) ||
      unwritable.length > 100_000 ||
      unwritable.some(one => typeof one !== 'string' || one.length > MOST_PATH))
  )
    return undefined;
  return {
    id: part.id,
    path: part.path,
    text: part.text as string | null,
    ...(unwritable ? { unwritable: unwritable as string[] } : {}),
    ...(part.was !== undefined ? { was: part.was as string } : {}),
  };
}
const LINES: Lines<Part> = {
  lineOf,
  objectOf,
  settled: shared => ({
    objects: [...shared.objects]
      .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
      .map(({ was: _was, ...part }) => part),
  }),
  sent: (part, before) =>
    before && typeof before.text === 'string' && before.text !== part.text ? { ...part, was: before.text } : part,
  merged: (held, incoming) => {
    const { was, ...part } = incoming;
    if (was === undefined || was === held.text || held.text === null || part.text === null) return part;
    return { ...part, text: mergedText(was, held.text, part.text) };
  },
};

const sharedOf = (doc: SharedSpecKit): Shared<Part> => ({
  objects: [
    { id: ITEM, path: '', text: doc.text, unwritable: [...doc.unwritable] },
    ...Object.entries(doc.files).map(([path, text]) => ({ id: idOf(path), path, text })),
  ],
});
function docOf(shared: Shared<Part>): SharedSpecKit {
  const doc: SharedSpecKit = { text: '', files: {}, unwritable: [] };
  for (const part of shared.objects)
    if (!part.path) {
      doc.text = part.text ?? '';
      doc.unwritable = [...(part.unwritable ?? [])];
    } else doc.files[part.path] = part.text;
  return doc;
}

const base = jsonForm<SharedSpecKit, Part>({
  kind: 'speckit',
  fileKind: 'adp/github-spec-kit@0.0.1',
  called: 'Spec Kit',
  lines: LINES,
  isDocument: isShared,
  empty: () => ({ text: '', files: {}, unwritable: [] }),
  sharedOf: doc => sharedOf(doc),
  docOf,
  wrong: 'The Spec Kit cannot be read.',
});

export const form: SharedForm = {
  ...base,
  /* the files of the level the item shows: those of the project its text names */
  files: (doc, paths) => projectFiles(rootOf(isShared(doc) ? doc.text : typeof doc === 'string' ? doc : ''), paths),
  /* a guest's page holds the item as one text, which it reads with its files (../../shared.ts) */
  pageText: (_identity, shared) => sharedText(docOf(shared as Shared<Part>)),
  pageDoc: text => {
    const doc = sharedOfText(text);
    return doc ? { doc } : { error: 'The Spec Kit cannot be read.' };
  },
};

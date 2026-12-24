/* How a Spec Kit item is shared by a collaboration (spec 102, applied to etalii.adp spec 112): the text of its
   .speckit.yaml and each file of its project, an object of its own named by its path, so that a task one person ticks
   and another another, in one tasks.md at once, are both kept: a change of a file carries the text it was changed
   from, and the host merges both, as the blocks of a text document are merged. The host's page hands the files
   (src/tools/base/collaborate/client/session.ts, `files`); a guest's page reads them from its document (../../shared.ts).
   Nothing here reads a disk, draws, or knows a network. */
import type { Sharing } from '../../../../../../ide/ide-collaboration/0.0.1/public';

import type { Lines, Shared } from '../../../../../../ide/ide-collaboration/0.0.1/public';
import { mergedText } from '../../../../../../ide/ide-hierarchy/0.0.1/service/public';
import { isShared, projectFiles, rootOf, sharedOfText, sharedText, type SharedSpecKit } from '../../document';
import { shortGuidOf } from '../../../../../../../core/platform/ids';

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
/* an id of the protocol for a path: the ShortGuid made from it, the same on every load (src/core/platform/ids.ts) */
const idOf = (path: string): string => shortGuidOf(`spec-kit/${path}`);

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
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }
  const part = value as Record<string, unknown>;
  if (Object.keys(part).some(key => !KEYS.has(key))) {
    return undefined;
  }
  if (typeof part.path !== 'string' || part.path.length > MOST_PATH || part.path.includes('\0')) {
    return undefined;
  }
  if (part.id !== (part.path ? idOf(part.path) : ITEM)) {
    return undefined;
  }
  if (part.text !== null && (typeof part.text !== 'string' || part.text.length > MOST_TEXT)) {
    return undefined;
  }
  if (part.path && part.path.split('/').some(step => step === '..' || step === '')) {
    return undefined;
  }
  if (part.was !== undefined && (typeof part.was !== 'string' || part.was.length > MOST_TEXT)) {
    return undefined;
  }
  const unwritable = part.unwritable;
  if (
    unwritable !== undefined &&
    (part.path ||
      !Array.isArray(unwritable) ||
      unwritable.length > 100_000 ||
      unwritable.some(one => typeof one !== 'string' || one.length > MOST_PATH))
  ) {
    return undefined;
  }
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
    if (was === undefined || was === held.text || held.text === null || part.text === null) {
      return part;
    }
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
  for (const part of shared.objects) {
    if (!part.path) {
      doc.text = part.text ?? '';
      doc.unwritable = [...(part.unwritable ?? [])];
    } else {
      doc.files[part.path] = part.text;
    }
  }
  return doc;
}

export const form: Sharing = kit => ({
  ...kit.jsonForm<SharedSpecKit, Part>({
    kind: 'speckit',
    fileKind: 'adp/github-spec-kit@0.0.1',
    called: 'Spec Kit',
    lines: LINES,
    isDocument: isShared,
    empty: () => ({ text: '', files: {}, unwritable: [] }),
    sharedOf: doc => sharedOf(doc),
    docOf,
    wrong: 'The Spec Kit cannot be read.',
  }),
  /* what is in a Spec Kit is written by the skills and by hand, in its files: the guests read it (Peter, 2026-12-24) */
  lookedAt: true,
  /* the files of the level the item shows: those of the project its text names */
  files: (doc, paths) => projectFiles(rootOf(isShared(doc) ? doc.text : typeof doc === 'string' ? doc : ''), paths),
  /* a guest's page holds the item as one text, which it reads with its files (../../shared.ts) */
  pageText: (_identity, shared) => sharedText(docOf(shared as Shared<Part>)),
  pageDoc: text => {
    const doc = sharedOfText(text);
    return doc ? { doc } : { error: 'The Spec Kit cannot be read.' };
  },
});

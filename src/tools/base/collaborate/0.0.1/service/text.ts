/* A text document as a shared document (etalii.adp spec 107, FR-036, research R6): a Markdown or HTML document is its
   blocks, each an object with an id and an order, whose texts put together in their order are the file's text to the
   character. A block is a run of lines up to and with the blank line after it, so that a person who types in one
   paragraph changes one object, and two who type in two paragraphs change two. The ids are made when the document is
   shared and live as long as the collaboration; they are never written to the file.

   Two people typing in one block at once: a change of a block carries the text it was changed from (`was`), and the
   host, where its block is no longer that text, merges the change with its own since (src/core/storage/merge-text.ts). Each is the one stretch
   between what the two texts start and end with alike, as a person types in one place at a time; where the stretches
   do not overlap both are kept, and where they do, both are kept as well, the one the host held first first. No
   character either typed is lost. Nothing here knows a kind, draws, or knows a network. */
import type { DocumentIdentity } from '../../../../ide/ide-hierarchy/0.0.1/service/public';
import { blocksIn, mergedText } from '../../../../ide/ide-hierarchy/0.0.1/service/public';
import type { SharedForm } from '../../../../ide/ide-collaboration/0.0.1/public';
import type { Lines, Shared } from '../../../../ide/ide-collaboration/0.0.1/public';
import { newShortGuid } from '../../../../../core/platform/ids';
import { nth } from '../../../../../core/platform/present';

export interface TextBlock {
  id: string;
  order: number;
  text: string;
  /* what a participant changed the block from, as a change travels; never held */
  was?: string;
}
export type TextShared = Shared<TextBlock>;

/* an id a block may have: what an id of the protocol may be */
const ID = /^[A-Za-z0-9_-]{1,64}$/;
/* a new block's id: a ShortGuid, as every id (src/core/platform/ids.ts) */
const newBlockId = newShortGuid;
/* the most a block holds, as the most a text document holds */
const MOST_TEXT = 2 * 1024 * 1024;
const KEYS = new Set(['id', 'order', 'text', 'was']);

/* ---- the blocks as objects ------------------------------------------------------------------------------------ */

/* a block as one line: its members in one order, so that the same block is the same line */
const lineOf = (block: TextBlock): string =>
  JSON.stringify({
    id: block.id,
    order: block.order,
    text: block.text,
    ...(block.was !== undefined ? { was: block.was } : {}),
  });
/* the block a line holds, where it is one a text document can hold */
function objectOf(line: string): TextBlock | undefined {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return undefined;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }
  const block = value as Record<string, unknown>;
  if (Object.keys(block).some(key => !KEYS.has(key))) {
    return undefined;
  }
  if (typeof block.id !== 'string' || !ID.test(block.id)) {
    return undefined;
  }
  if (typeof block.order !== 'number' || !Number.isFinite(block.order)) {
    return undefined;
  }
  if (typeof block.text !== 'string' || block.text.length > MOST_TEXT || block.text.includes('\0')) {
    return undefined;
  }
  if (block.was !== undefined && (typeof block.was !== 'string' || block.was.length > MOST_TEXT)) {
    return undefined;
  }
  return {
    id: block.id,
    order: block.order,
    text: block.text,
    ...(block.was !== undefined ? { was: block.was } : {}),
  };
}

/* the blocks in their order, an id that is twice there kept once */
function settled(document: TextShared): TextShared {
  const seen = new Set<string>();
  const objects = [...document.objects]
    .sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .filter(block => !seen.has(block.id) && !!seen.add(block.id))
    .map(({ was: _was, ...block }) => block);
  return { ...document, objects };
}

export const TEXT_LINES: Lines<TextBlock> = {
  lineOf,
  objectOf,
  settled,
  /* a change of a block carries what it was changed from */
  sent: (block, before) => (before && before.text !== block.text ? { ...block, was: before.text } : block),
  /* a block the host holds otherwise than the participant changed it from: both changes */
  merged: (held, incoming) => {
    const { was, ...block } = incoming;
    if (was === undefined || was === held.text) {
      return block;
    }
    return { ...block, text: mergedText(was, held.text, block.text) };
  },
};

/* The text as blocks, each block of before that is still there keeping its id and its order: the blocks the two
   start and end with alike keep theirs, the ones between are taken in their order, and a block more gets an order
   between those of its neighbours. */
export function sharedOfText(text: string, before?: TextShared): TextShared {
  const texts = blocksIn(text);
  const old = before ? settled(before).objects : [];
  let start = 0;
  while (start < old.length && start < texts.length && nth(old, start).text === texts[start]) {
    start++;
  }
  let end = 0;
  while (
    end < old.length - start &&
    end < texts.length - start &&
    nth(old, old.length - 1 - end).text === texts[texts.length - 1 - end]
  ) {
    end++;
  }
  const objects: TextBlock[] = [];
  for (let at = 0; at < start; at++) {
    objects.push({ ...nth(old, at) });
  }
  const between = old.slice(start, old.length - end);
  const kept = texts.slice(start, texts.length - end);
  /* the orders the new blocks come between */
  const low = start ? nth(old, start - 1).order : (old[0]?.order ?? 1) - 1;
  const high = end ? nth(old, old.length - end).order : (old.at(-1)?.order ?? 0) + 1;
  kept.forEach((one, at) => {
    const reused = between[at];
    if (reused) {
      objects.push({ id: reused.id, order: reused.order, text: one });
    } else {
      const after = objects.at(-1)?.order ?? low;
      objects.push({ id: newBlockId(), order: after + (high - after) / 2, text: one });
    }
  });
  for (let at = old.length - end; at < old.length; at++) {
    objects.push({ ...nth(old, at) });
  }
  /* the orders of a text nothing was shared of yet: one after another */
  if (!before) {
    objects.forEach((block, at) => (block.order = at + 1));
  }
  return { objects };
}
/* the text the blocks make */
export const textOfShared = (shared: TextShared): string =>
  settled(shared)
    .objects.map(block => block.text)
    .join('');

/* ---- how a text document is shared ------------------------------------------------------------------------------ */

/* A text document's form of sharing: its kind, the kind its file names and what it is called. A guest is welcomed
   with what identifies it and its blocks, ids and orders and all; a guest's page reads the document as its text. */
export function textForm(kind: string, fileKind: string, called: string): SharedForm {
  const unread = `The ${called} cannot be read.`;
  return {
    kind,
    fileKind,
    called,
    lines: TEXT_LINES,
    sharedOf: (doc, before) => sharedOfText(typeof doc === 'string' ? doc : '', before as TextShared | undefined),
    docOf: shared => textOfShared(shared as TextShared),
    welcomeText: (identity, shared) =>
      JSON.stringify({
        identity: { id: identity.id, name: identity.name, kind: identity.kind },
        blocks: (shared as TextShared).objects.map(lineOf),
      }),
    welcomed: text => {
      try {
        const read = JSON.parse(text) as { identity?: Partial<DocumentIdentity>; blocks?: unknown };
        const { id, name, kind: named } = read.identity ?? {};
        if (
          typeof id !== 'string' ||
          typeof name !== 'string' ||
          typeof named !== 'string' ||
          !Array.isArray(read.blocks)
        ) {
          return { error: unread };
        }
        const objects: TextBlock[] = [];
        for (const line of read.blocks) {
          const block = typeof line === 'string' ? objectOf(line) : undefined;
          if (!block) {
            return { error: `A part of the ${called} cannot be read.` };
          }
          objects.push(block);
        }
        return { identity: { header: [], id, name, kind: named }, shared: settled({ objects }) };
      } catch {
        return { error: unread };
      }
    },
    pageText: (_identity, shared) => textOfShared(shared as TextShared),
    pageDoc: text => (text.includes('\0') ? { error: unread } : { doc: text }),
  };
}
/* A file of source as a shared document: a text a project opens as text, of which it holds many. */
export const sourceForm = (kind: string, fileKind: string, called: string): SharedForm => ({
  ...textForm(kind, fileKind, called),
  ofText: true,
  many: true,
});

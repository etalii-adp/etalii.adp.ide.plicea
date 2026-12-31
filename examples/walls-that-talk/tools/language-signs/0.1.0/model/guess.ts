/* Which sign a mark could be: it is held against the outline of every sign, and against every mark a person said is
   that sign, so the set gets better with each text that is read. */
import type { Mark, Sign, Text, ToolDocument } from '../document';
import { alike, drawn, lookOf, turned } from './look';

export interface Guess {
  readonly sign: string;
  /** How much they are alike, from 0 to 1. */
  readonly like: number;
  /** Whether it is alike to a mark somebody named, and not to the outline of the sign. */
  readonly found: boolean;
}
const outlined = new Map<string, string | undefined>();
/** How the outline of a sign looks. */
export function shapeLook(shape: string): string | undefined {
  if (!outlined.has(shape)) {
    outlined.set(shape, lookOf(drawn(shape)));
  }
  return outlined.get(shape);
}
interface Example {
  readonly sign: string;
  readonly look: string;
  readonly found: boolean;
}
/* what a sign is known to look like, all as in a line that runs to the right */
const examples = (doc: ToolDocument, but: string): Example[] => [
  ...doc.signs.flatMap(({ id, shape, kind }: Sign) => {
    const look = shape && kind !== 'frame' ? shapeLook(shape) : undefined;
    return look ? [{ sign: id, look, found: false }] : [];
  }),
  ...doc.texts.flatMap(text =>
    (text.marks ?? []).flatMap(({ id, sign, sure, look }: Mark) =>
      id !== but && sign && sure && look
        ? [{ sign, look: (text.runs ?? doc.runs) === 'left' ? turned(look) : look, found: true }]
        : [],
    ),
  ),
];
/** The signs a mark could be, the likeliest first. */
export function guessesOf(doc: ToolDocument, text: Text, mark: Pick<Mark, 'id' | 'look'>, most = 5): Guess[] {
  if (!mark.look) {
    return [];
  }
  const look = (text.runs ?? doc.runs) === 'left' ? turned(mark.look) : mark.look;
  const best = new Map<string, Guess>();
  for (const one of examples(doc, mark.id)) {
    const like = alike(look, one.look);
    if (like > (best.get(one.sign)?.like ?? 0) || (one.found && like > 0 && like === best.get(one.sign)?.like)) {
      best.set(one.sign, { sign: one.sign, like, found: one.found });
    }
  }
  return [...best.values()].sort((one, other) => other.like - one.like || Number(other.found) - Number(one.found)).slice(0, most);
}
/** How much alike they have to be for the tool to fill a sign in by itself, for a person to look at. */
export const ENOUGH = 0.5;

/* A command where music is read, and what is made of it. */
import { type Cursor, type fromOf, spanning } from '../read';
import type { EventDraft, Music } from '../../music';

/** A command as it stands where music is read. */
export interface Command {
  readonly cursor: Cursor;
  /* without its backslash */
  readonly name: string;
  readonly from: ReturnType<typeof fromOf>;
}

/** Says that a command is none of those that were looked for. */
export const OTHER = 'other';

/** An event with a value, from one place in the text until another. */
export const eventOf = (
  kind: EventDraft['kind'],
  value: string,
  from: Command['from'],
  until: Command['from'],
): Music => ({
  t: 'event',
  event: { kind, value, marks: [], from: spanning(from, until) },
});

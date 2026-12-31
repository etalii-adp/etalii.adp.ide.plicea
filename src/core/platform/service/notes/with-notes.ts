/* The notes of the diagrams of a tool, as its service has them (src/core/platform/notes/notes.ts): a tool that keeps
   notes hands what it says of itself to the service through withNotes, which adds what the agent does with them and what
   the Problems say of them, the same for every tool. How a collaboration shares them is added where the tool says how it
   shares its document (collaborate.ts, sharedWithNotes), since a page takes that file alone. */
import type { FindingChecks } from '../statement';
import type { AgentForm } from '../agent';
import { NOTES_MEMBER, type NotesIn } from '../../notes/notes';
import { type NotesAcross, agentWithNotes } from './agent';
import { notesFound } from './checks';

/** What a tool says of its notes. */
export interface NotesSaid {
  /* what a person calls its document, as "timeline" */
  readonly called: string;
  /* where the places of its notes are counted from, as "the middle of the central topic" */
  readonly zero: string;
  /* where one x of a note is no pixel: what it is, counted from where, and where a note without a place goes across */
  readonly across?: NotesAcross;
  /* where its agent form holds the document in a member of something of its own, as { identity, graph }: that member */
  readonly held?: string;
  /* how its text keeps them (notes-in-text.ts), where its document is a text; else they are its member notes */
  readonly text?: NotesIn<string>;
}

/* the notes of a document that is a member of what holds it */
const notesUnder = (key: string): NotesIn<unknown> => {
  const under = (holder: unknown): object => (holder as Record<string, object>)[key] ?? {};
  return {
    of: holder => NOTES_MEMBER.of(under(holder)),
    with: (holder, notes) => ({ ...(holder as object), [key]: NOTES_MEMBER.with({ ...under(holder) }, notes) }),
  };
};

/** What the agent does with the documents of a tool and how they are checked. */
interface OwnSaid<D> {
  readonly agent: AgentForm<D>;
  readonly checks?: FindingChecks;
}

/** What the agent does with the documents of a tool and how they are checked, with their notes. */
export function withNotes<D>({ agent, checks }: OwnSaid<D>, said: NotesSaid): Required<OwnSaid<D>> {
  const inText = said.text;
  const held: object = inText ?? (said.held ? notesUnder(said.held) : NOTES_MEMBER);
  return {
    agent: agentWithNotes(agent, held as NotesIn<D>, said),
    checks: file => {
      const notes = notesFound(
        inText ? inText.of(file.text) : (file.document as { notes?: unknown } | undefined)?.notes,
      );
      const own = checks?.(file) ?? [];
      return own instanceof Promise ? own.then(found => [...found, ...notes]) : [...own, ...notes];
    },
  };
}

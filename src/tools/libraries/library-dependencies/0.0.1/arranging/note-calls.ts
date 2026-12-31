/* What the agent does with the notes of a diagram that has no document of its own kind, as one that is read of a source
   and kept beside it: the functions every diagram has (src/core/platform/service/notes/agent.ts), as calls of the tool's service, and one that says
   which notes there are, which no description of a document does here. */
import type { ToolCall, ToolCalls } from '../../../../../core/platform/service/tool-call';
import type { ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import type { NotesIn } from '../../../../../core/platform/notes/notes';
import { present } from '../../../../../core/platform/present';
import type { AgentFunction } from '../../../../../core/platform/service/agent';
import {
  type Counted,
  noteFunctions,
  notesDescribed,
  notesMeta,
} from '../../../../../core/platform/service/notes/agent';

/** How such a diagram is read and written, and what is said of its notes. */
export interface NotesCalled<D> extends Counted {
  readonly notes: NotesIn<D>;
  readonly called: string;
  readonly read: (host: ToolServiceHost) => Promise<D>;
  readonly save: (host: ToolServiceHost, label: string, doc: D) => Promise<void>;
}

/** The calls that work on the notes of such a diagram. */
export function noteCalls<D>({ notes, called, read, save, ...counted }: NotesCalled<D>): ToolCalls {
  const meta = notesMeta(called);
  const callOf = (fn: AgentFunction<D>): ToolCall<Readonly<Record<string, unknown>>, string> => {
    const said = present(meta[fn.name], fn.name);
    return {
      title: said.title,
      arguments: fn.parameters,
      run: async (args, host) => {
        const done = fn.run(await read(host), args);
        if (done.document !== undefined) {
          await save(host, done.label ?? said.title, done.document);
        }
        return done.said;
      },
      agent: { description: fn.description, meta: said, said: answer => answer },
    };
  };
  const title = `Read the notes of a ${called}`;
  const read_notes: ToolCall<Record<string, never>, string> = {
    title,
    arguments: { type: 'object', properties: {} },
    run: async (_, host) => notesDescribed(notes, counted, await read(host)).trim() || 'There are no notes.',
    agent: {
      description: 'Lists the free notes of the diagram: what each says, its color, where it is and how large.',
      meta: { title, effect: { does: 'reads' } },
      said: answer => answer,
    },
  };
  return { read_notes, ...Object.fromEntries(noteFunctions(notes, counted).map(fn => [fn.name, callOf(fn)])) };
}

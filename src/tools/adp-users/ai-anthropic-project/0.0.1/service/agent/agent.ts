/* What a Claude project item offers the agent a person set (src/core/platform/service/agent.ts, etalii.adp spec 119,
   contracts/agent.md): which Claude project it shows, the functions that choose one and choose none, and the functions
   that read its threads and a thread's conversation as the program last kept them for the person. What reaches the
   source, as reading a thread anew, sending a message and the plan usage, are calls of its service (service/calls/).
   Nothing here reads a disk: what was kept is handed in. */
import { perhaps } from '../../../../../../core/platform/present';
import type { AgentForm, AgentFunction } from '../../../../../../core/platform/service/agent';
import { agentFunction as fn, textArg, withMeta } from '../../../../../../core/platform/service/agent-kit';
import type { AgentContext } from '../../../../../../core/platform/service/agent';
import { keptName, SOURCE_IDS, type KeptProject, type Message, type Part, type Thread } from '../../format/read';
import { chosenOf, withChosen, type ClaudeProjectDocument } from '../../document';
import { meta } from './meta';
import { ignored } from '../../../../../../core/log';

type Doc = ClaudeProjectDocument;

/* What the agent is told of the document: which Claude project it shows, or that none was chosen. */
export function describe(doc: Doc): string {
  const chosen = chosenOf(doc);
  return chosen
    ? `It shows the Claude project "${chosen.name}" (id ${chosen.id}).`
    : 'It shows no Claude project yet: none was chosen.';
}

/* the kept data of the item's project, of whichever source read it last */
const keepsOf = (doc: Doc): readonly string[] => {
  const chosen = chosenOf(doc);
  return chosen ? SOURCE_IDS.map(source => keptName(source, chosen.id)) : [];
};
function keptOf(doc: Doc, context: AgentContext | undefined): KeptProject {
  const chosen = chosenOf(doc);
  if (!chosen) {
    throw new Error('The item shows no Claude project: choose one first.');
  }
  let newest: KeptProject | undefined;
  for (const text of Object.values(context?.kept ?? {})) {
    if (!text) {
      continue;
    }
    try {
      const kept = JSON.parse(text) as KeptProject;
      if (perhaps<unknown>(kept.version) === 1 && (!newest || kept.read > newest.read)) {
        newest = kept;
      }
    } catch (error) {
      /* what cannot be read is not shown */ ignored('ai-anthropic-project/agent')(error);
    }
  }
  if (!newest) {
    throw new Error(`Nothing of "${chosen.name}" was read yet: claude_project_threads reads its threads.`);
  }
  return newest;
}
const numberArg = (args: Readonly<Record<string, unknown>>, name: string, fallback: number): number =>
  typeof args[name] === 'number' ? args[name] : fallback;

/** A part of a message in a line or a few: text as it is, a tool's call folded to one line. */
export function partText(part: Part): string {
  if (part.kind === 'text') {
    return part.text;
  }
  if (part.name === 'result') {
    return `[${part.failed ? 'tool failed' : 'tool result'}: ${oneLine(part.result ?? '')}]`;
  }
  return `[tool ${part.name}: ${oneLine(part.input)}]`;
}
const oneLine = (text: string): string => {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length > 160 ? `${line.slice(0, 160)}…` : line;
};
/** A message in words: who wrote it, when, and its parts. */
export const messageText = (message: Message): string =>
  `${message.from ?? (message.role === 'user' ? 'User' : message.role === 'assistant' ? 'Claude' : 'Tool')}${message.at ? ` (${message.at})` : ''}: ${message.parts.map(partText).join('\n')}`;

/** Threads in a line each, at most so many. */
export const threadsText = (threads: readonly Thread[], most: number): string =>
  threads.length
    ? threads
        .slice(0, most)
        .map(one => `- ${one.title} (id ${one.id}, ${one.state}${one.updated ? `, ${one.updated}` : ''})`)
        .join('\n')
    : 'No thread fits.';

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'choose_project',
    'Chooses the Claude project the item shows, by its id, with what it is called.',
    {
      project: { type: 'string', description: 'The id of the Claude project.' },
      name: { type: 'string', description: 'What the project is called; its id where it is left out.' },
    },
    ['project'],
    (before, args) => {
      const id = textArg(args, 'project');
      const name = textArg(args, 'name', true) || id;
      return {
        document: withChosen(before, { id, name }),
        said: `It shows the Claude project "${name}" (id ${id}).`,
        label: `Choose project ${name}`,
      };
    },
  ),
  {
    ...fn(
      'list_threads',
      'Lists the threads of the Claude project the item shows, as the program last read them: id, title, state and when each last changed, newest first.',
      {
        state: { type: 'string', description: 'Only threads in this state.', enum: ['running', 'idle', 'ended'] },
        limit: {
          type: 'integer',
          description: 'The most threads to list; 50 where it is left out.',
          minimum: 1,
          maximum: 200,
        },
      },
      [],
      (before, args, context) => {
        const kept = keptOf(before, context);
        const state = textArg(args, 'state', true);
        return {
          said: threadsText(
            kept.threads.filter(one => !state || one.state === state),
            numberArg(args, 'limit', 50),
          ),
        };
      },
    ),
    keeps: keepsOf,
  },
  {
    ...fn(
      'read_thread',
      'Reads the last messages of a thread of the Claude project the item shows, as the program last read them, with each tool call folded to one line.',
      {
        thread: { type: 'string', description: 'The id of the thread, as list_threads gives it.' },
        last: {
          type: 'integer',
          description: 'How many of its last messages; 20 where it is left out.',
          minimum: 1,
          maximum: 500,
        },
      },
      ['thread'],
      (before, args, context) => {
        const kept = keptOf(before, context);
        const thread = textArg(args, 'thread');
        const said = kept.messages[thread];
        const known = kept.threads.find(one => one.id === thread);
        if (!said && !known) {
          throw new Error(`The project has no thread ${thread}: list_threads gives the ids.`);
        }
        if (!said) {
          return {
            said: `The conversation of "${known?.title ?? thread}" was not read yet: claude_project_messages reads it.`,
          };
        }
        const last = said.items.slice(-numberArg(args, 'last', 20));
        return { said: last.map(messageText).join('\n\n') || 'The thread has no messages yet.' };
      },
    ),
    keeps: keepsOf,
  },
  fn('clear_project', 'Chooses no Claude project: the item shows nothing until one is chosen.', {}, [], before => ({
    document: withChosen(before, null),
    said: 'It shows no Claude project.',
    label: 'Clear project',
  })),
];

export const agent: AgentForm<Doc> = {
  name: 'claude_project',
  about:
    'A Claude project item names one Claude project, by its id, and shows its threads and conversations, which are read from Anthropic and are not in the file. A new item names none and shows nothing until a project is chosen.',
  read: source => source,
  write: doc => doc,
  describe,
  functions: withMeta(functions, meta),
};

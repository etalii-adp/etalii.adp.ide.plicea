/* What a Claude project item offers the agent a person set (src/tools/_service/agent.ts): which Claude project it
   shows, and the functions that choose one and choose none. The threads of the project are read from Anthropic by the
   page, and are no part of the file. Nothing here reads a disk. */
import type { AgentForm, AgentFunction } from '../../../../_service/agent';
import { agentFunction as fn, textArg, withMeta } from '../../../../_service/agent-kit';
import { chosenOf, withChosen, type ClaudeProjectDocument } from '../../document';
import { meta } from './meta';

type Doc = ClaudeProjectDocument;

export function describe(doc: Doc): string {
  const chosen = chosenOf(doc);
  return chosen
    ? `It shows the Claude project "${chosen.name}" (id ${chosen.id}).`
    : 'It shows no Claude project yet: none was chosen.';
}

export const functions: readonly AgentFunction<Doc>[] = [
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
  fn('clear_project', 'Chooses no Claude project: the item shows nothing until one is chosen.', {}, [], before => ({
    document: withChosen(before, null),
    said: 'It shows no Claude project.',
    label: 'Clear project',
  })),
];

export const agent: AgentForm<Doc> = {
  name: 'claudeproject',
  about:
    'A Claude project item names one Claude project, by its id, and shows its threads and conversations, which are read from Anthropic and are not in the file. A new item names none and shows nothing until a project is chosen.',
  read: source => source,
  write: doc => doc,
  describe,
  functions: withMeta(functions, meta),
};

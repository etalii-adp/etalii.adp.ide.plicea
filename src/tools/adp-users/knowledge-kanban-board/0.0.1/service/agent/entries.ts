/* What the agent can do with the columns and the swimlanes of a Kanban board: add, change, move and take them away. */
import type { AgentFunction, AgentParameter } from '../../../../../../core/platform/service/agent';
import { agentFunction, copyOf, textArg } from '../../../../../../core/platform/service/agent-kit';
import type { KanbanColumn, KanbanLane } from '../../document';
import { countIn } from '../../format/board';
import { addColumn, addLane, heirOf, moveEntry, removeParts } from '../../format/operations';
import { COLOR, COLUMN, LANE, LIMIT, NAME, isGiven, setEntry } from './arguments';
import { type Doc, columnNamed, laneNamed } from './describe';

/* the columns and the swimlanes, each as its functions name it */
interface Kind {
  readonly word: 'column' | 'swimlane';
  readonly named: (doc: Doc, name: string) => KanbanColumn | KanbanLane;
  readonly list: (doc: Doc) => Array<KanbanColumn | KanbanLane>;
  readonly add: (doc: Doc, before?: string) => string;
  readonly which: AgentParameter;
  readonly about: Readonly<Record<string, AgentParameter>>;
  /* where one that is added or moved comes */
  readonly order: string;
  readonly gone: string;
  /* why one cannot go, and what became of what was in it */
  readonly left: (doc: Doc, id: string) => string;
}
const KINDS: readonly Kind[] = [
  {
    word: 'column',
    named: columnNamed,
    list: doc => doc.columns,
    add: (doc, before) => addColumn(doc, {}, before),
    which: COLUMN,
    about: { name: NAME, limit: LIMIT, color: COLOR },
    order: 'The column it comes before, by its id or its name; it comes last, at the right, where it is not given.',
    gone: 'Takes a column away. The items in it go to the column before it, or after it where it is the first.',
    left: (doc, id) => {
      const count = countIn(doc, id);
      const heir = doc.columns[heirOf(doc, id)];
      if (count && !heir) {
        throw new Error('It is the last column and has items in it: add another column first.');
      }
      return count ? ` Its ${count} ${count === 1 ? 'item is' : 'items are'} in "${heir?.name ?? ''}" now.` : '';
    },
  },
  {
    word: 'swimlane',
    named: laneNamed,
    list: doc => doc.lanes,
    add: (doc, before) => addLane(doc, {}, before),
    which: LANE,
    about: { name: NAME, color: COLOR },
    order: 'The swimlane it comes before, by its id or its name; it comes last, at the bottom, where it is not given.',
    gone: 'Takes a swimlane away. The items in it stay on the board, in no swimlane.',
    left: (doc, id) => {
      const count = doc.items.filter(item => item.lane === id).length;
      return count ? ` Its ${count} ${count === 1 ? 'item is' : 'items are'} in no swimlane now.` : '';
    },
  },
];

const functionsOf = (kind: Kind): ReadonlyArray<AgentFunction<Doc>> => {
  const { word, named, list, add, which, about, order, gone, left } = kind;
  const before = { type: 'string', description: order } as const;
  return [
    agentFunction<Doc>(`add_board_${word}`, `Adds a ${word}.`, { ...about, before }, ['name'], (was, args) => {
      const doc = copyOf(was);
      const name = textArg(args, 'name');
      const next = isGiven(args, 'before') ? named(doc, textArg(args, 'before')).id : undefined;
      const id = add(doc, next);
      setEntry(doc, id, args);
      return { document: doc, said: `Added the ${word} "${name}" (id ${id}).`, label: `Add ${name}` };
    }),
    agentFunction<Doc>(
      `change_board_${word}`,
      `Changes a ${word}. What is not given stays as it is.`,
      { [word]: which, ...about },
      [word],
      (was, args) => {
        const doc = copyOf(was);
        const one = named(doc, textArg(args, word));
        const called = one.name;
        if (!setEntry(doc, one.id, args)) {
          throw new Error(`Say what to change: ${Object.keys(about).join(', ')}.`);
        }
        return { document: doc, said: `Changed the ${word} "${called}".`, label: `Change ${called}` };
      },
    ),
    agentFunction<Doc>(
      `move_board_${word}`,
      `Moves a ${word} to another place in their order, with everything in it.`,
      { [word]: which, before },
      [word],
      (was, args) => {
        const doc = copyOf(was);
        const one = named(doc, textArg(args, word));
        moveEntry(list(doc), one.id, isGiven(args, 'before') ? named(doc, textArg(args, 'before')).id : undefined);
        const names = list(doc).map(({ name }) => `"${name}"`);
        return {
          document: doc,
          said: `The ${word}s are now, in their order: ${names.join(', ')}.`,
          label: `Move ${one.name}`,
        };
      },
    ),
    agentFunction<Doc>(`remove_board_${word}`, gone, { [word]: which }, [word], (was, args) => {
      const doc = copyOf(was);
      const one = named(doc, textArg(args, word));
      const went = left(doc, one.id);
      removeParts(doc, [one.id]);
      return { document: doc, said: `Took the ${word} "${one.name}" away.${went}`, label: `Remove ${one.name}` };
    }),
  ];
};
export const entries: ReadonlyArray<AgentFunction<Doc>> = KINDS.flatMap(functionsOf);

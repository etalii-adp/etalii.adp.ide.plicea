/* How the agent brings a whole target audience personas diagram in, as one change. */
import type { AgentFunction, AgentParameter } from '../../../../../../core/platform/service/agent';
import {
  MOST_IMPORTED,
  agentFunction,
  copyOf,
  importEach,
  refusedSaid,
  textArg,
} from '../../../../../../core/platform/service/agent-kit';
import { MANY } from '../../disk/values';
import { addEntry, entryNamed } from '../../format/entries';
import { addPersona, addTopic, join, opinionAt } from '../../format/operations';
import { arrange } from '../../format/arrange';
import { nth } from '../../../../../../core/platform/present';
import { COLOR_OF, DESCRIPTIONS, ICON_OF, NAME, PERSONA, SAYS, SORT, TOPIC, setGiven, sortArg } from './arguments';
import { type Args, type Doc, personaAt, topicAt } from './describe';

const listed = (
  description: string,
  properties: NonNullable<AgentParameter['properties']>,
  required: readonly string[],
) =>
  ({ type: 'array', maxItems: MOST_IMPORTED, description, items: { type: 'object', properties, required } }) as const;

/* a name nothing of a list has yet */
function fresh(list: ReadonlyArray<{ name: string }>, entry: Args): string {
  const name = textArg(entry, 'name');
  if (list.some(one => one.name.toLowerCase() === name.toLowerCase())) {
    throw new Error(`"${name}" is in the diagram already`);
  }
  return name;
}
/* what each list of an import adds, in the order they need each other; what it throws refuses the entry alone */
const LISTS = ['entries', 'topics', 'personas', 'opinions'] as const;
const TAKES: Readonly<Record<(typeof LISTS)[number], (doc: Doc, entry: Args) => void>> = {
  entries: (doc, entry) => {
    const [sort, name] = [sortArg(entry), textArg(entry, 'name')];
    if (entryNamed(doc, sort, name)) {
      throw new Error(`the ${MANY[sort]} have an entry called "${name}" already`);
    }
    addEntry(doc, sort, name);
  },
  topics: (doc, entry) => {
    setGiven(doc, addTopic(doc, { x: 0, y: 0 }, fresh(doc.topics, entry)), entry);
  },
  personas: (doc, entry) => {
    setGiven(doc, addPersona(doc, { x: 0, y: 0 }, fresh(doc.personas, entry)), entry);
  },
  opinions: (doc, entry) => {
    const [persona, topic] = [personaAt(doc, textArg(entry, 'persona')), topicAt(doc, textArg(entry, 'topic'))];
    if (opinionAt(doc, nth(doc.personas, persona).id, nth(doc.topics, topic).id) >= 0) {
      throw new Error('that persona has an opinion on that topic already');
    }
    setGiven(doc, join(doc, `p.${persona}`, `t.${topic}`), entry);
  },
};

export const importing: ReadonlyArray<AgentFunction<Doc>> = [
  agentFunction<Doc>(
    'import_diagram',
    `Imports many entries, topics, personas and opinions at once, as one change, and lays the diagram out. An opinion names a persona and a topic of the diagram or of these lists by name; descriptions name entries of the diagram or of the list. What cannot be imported is refused alone, each with its list, its place in it and why; the others are imported. ${MOST_IMPORTED} at most in each list.`,
    {
      entries: listed(
        'Entries to describe everything of a sort by.',
        { of: SORT, name: { type: 'string', description: 'What the entry is called, as "Goals".' } },
        ['of', 'name'],
      ),
      topics: listed(
        'What the personas have an opinion on.',
        { name: NAME, color: COLOR_OF, icon: ICON_OF, descriptions: DESCRIPTIONS },
        ['name'],
      ),
      personas: listed('The target audience.', { name: NAME, color: COLOR_OF, descriptions: DESCRIPTIONS }, ['name']),
      opinions: listed(
        'What a persona thinks of a topic; one for each pair at most.',
        { persona: PERSONA, topic: TOPIC, name: SAYS, color: COLOR_OF, descriptions: DESCRIPTIONS },
        ['persona', 'topic'],
      ),
    },
    [],
    (before, args) => {
      let doc = copyOf(before);
      const refused: string[] = [];
      let taken = 0;
      for (const list of LISTS) {
        if (args[list] === undefined || args[list] === null || (Array.isArray(args[list]) && !args[list].length)) {
          continue;
        }
        importEach(args, list, (entry, place) => {
          const tried = copyOf(doc);
          try {
            TAKES[list](tried, entry);
            doc = tried;
            taken += 1;
          } catch (error) {
            refused.push(
              `${list} ${place}: ${(error instanceof Error ? error.message : String(error)).replace(/\.$/, '')}`,
            );
          }
        });
      }
      if (!taken) {
        throw new Error(`Nothing was imported. ${refusedSaid(refused)}`.trim());
      }
      arrange(doc);
      return {
        document: doc,
        said: [`Imported ${taken} of the parts given.`, refusedSaid(refused)].filter(Boolean).join(' '),
        label: `Import ${taken} part${taken === 1 ? '' : 's'}`,
      };
    },
  ),
];

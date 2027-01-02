/* What the agent can do with the entries of a target audience personas diagram, and how it writes under them. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import { agentFunction, copyOf, numberArg, textArg } from '../../../../../../core/platform/service/agent-kit';
import { MANY } from '../../disk/values';
import {
  addEntry,
  entriesOf,
  entryNamed,
  moveEntry,
  removeEntry,
  renameEntry,
  writtenUnder,
} from '../../format/entries';
import { listOf } from '../../format/operations';
import { DESCRIPTIONS, ENTRY, OPINION, PERSONA, SORT, TOPIC, eachOf, sortArg, writeTexts } from './arguments';
import { type Doc, elementIn, entryIn } from './describe';

const PLACE_IN = {
  type: 'integer',
  minimum: 1,
  description: 'Its place among the entries of its sort, counted from 1.',
} as const;
/* the place that is given, counted from 0 */
const placeIn = (args: Readonly<Record<string, unknown>>): number | undefined => {
  const place = numberArg(args, 'place');
  if (place !== undefined && (!Number.isInteger(place) || place < 1)) {
    throw new Error('place is a whole number from 1 on.');
  }
  return place === undefined ? undefined : place - 1;
};

export const entries: ReadonlyArray<AgentFunction<Doc>> = [
  agentFunction<Doc>(
    'add_entry',
    'Adds an entry, as Goals, to everything of a sort: to all topics, all personas or all opinions, and to those added later. Write under it with describe_elements.',
    {
      of: SORT,
      name: { type: 'string', description: 'What the entry is called, as "Goals" or "How to reach them".' },
      place: PLACE_IN,
    },
    ['of', 'name'],
    (before, args) => {
      const doc = copyOf(before);
      const [sort, name, place] = [sortArg(args), textArg(args, 'name'), placeIn(args)];
      if (entryNamed(doc, sort, name)) {
        throw new Error(`The ${MANY[sort]} have an entry called "${name}" already.`);
      }
      const id = addEntry(doc, sort, name);
      if (place !== undefined) {
        moveEntry(doc, id, place);
      }
      return {
        document: doc,
        said: `Added the entry "${name}" (id ${id}) to all ${MANY[sort]}.`,
        label: `Add ${name}`,
      };
    },
  ),
  agentFunction<Doc>(
    'change_entry',
    'Gives an entry another name, or another place among those of its sort, for everything of that sort. What is written under it stays.',
    {
      of: SORT,
      entry: ENTRY,
      name: { type: 'string', description: 'What it is to be called.' },
      place: PLACE_IN,
    },
    ['of', 'entry'],
    (before, args) => {
      const doc = copyOf(before);
      const sort = sortArg(args);
      const id = entryIn(doc, sort, textArg(args, 'entry'));
      const was = entriesOf(doc, sort).find(one => one.id === id)?.name ?? '';
      const [name, place] = [textArg(args, 'name', true), placeIn(args)];
      if (!name && place === undefined) {
        throw new Error('Say what to change: name or place.');
      }
      const other = name ? entryNamed(doc, sort, name) : undefined;
      if (other && other.id !== id) {
        throw new Error(`The ${MANY[sort]} have an entry called "${name}" already.`);
      }
      renameEntry(doc, id, name);
      if (place !== undefined) {
        moveEntry(doc, id, place);
      }
      return { document: doc, said: `Changed the entry "${was}" of all ${MANY[sort]}.`, label: `Change ${was}` };
    },
  ),
  agentFunction<Doc>(
    'remove_entry',
    'Takes an entry away from everything of a sort, with all that is written under it. Tell the person how many lose a text before you do so.',
    { of: SORT, entry: ENTRY },
    ['of', 'entry'],
    (before, args) => {
      const doc = copyOf(before);
      const sort = sortArg(args);
      const id = entryIn(doc, sort, textArg(args, 'entry'));
      const was = entriesOf(doc, sort).find(one => one.id === id)?.name ?? '';
      const [texts, many] = [writtenUnder(doc, id), listOf(doc, sort).length];
      removeEntry(doc, id);
      return {
        document: doc,
        said: `Took the entry "${was}" away from ${many === 1 ? `the one ${sort}` : `all ${many} ${MANY[sort]}`}, with ${texts} text${texts === 1 ? '' : 's'} written under it.`,
        label: `Remove ${was}`,
      };
    },
  ),
  agentFunction<Doc>(
    'describe_elements',
    'Writes under the entries of one or several topics, personas and opinions, as one change. A mistake in one changes nothing.',
    {
      elements: {
        type: 'array',
        maxItems: 200,
        description: 'What to describe: each a topic, a persona, or an opinion, with its descriptions.',
        items: {
          type: 'object',
          properties: { topic: TOPIC, persona: PERSONA, opinion: OPINION, descriptions: DESCRIPTIONS },
          required: ['descriptions'],
        },
      },
    },
    ['elements'],
    (before, args) => {
      const doc = copyOf(before);
      const called: string[] = [];
      eachOf(args, 'elements', one => {
        const [element, name] = elementIn(doc, one);
        if (!writeTexts(doc, element, one)) {
          throw new Error('Give its descriptions, each with its entry and its text.');
        }
        called.push(name);
      });
      if (!called.length) {
        throw new Error('Give at least one of elements.');
      }
      return {
        document: doc,
        said: `Described ${called.join(', ')}.`,
        label: called.length === 1 ? `Describe ${called[0] ?? ''}` : `Describe ${called.length} elements`,
      };
    },
  ),
];

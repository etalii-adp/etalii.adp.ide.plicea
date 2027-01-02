/* How the agent brings a whole socio-technical configuration in, as one change, and how it asks what topics share
   without changing anything. */
import type { AgentFunction, AgentParameter } from '../../../../../../core/platform/service/agent';
import {
  MOST_IMPORTED,
  agentFunction,
  copyOf,
  importEach,
  numberArg,
  refusedSaid,
  textArg,
  textsArg,
} from '../../../../../../core/platform/service/agent-kit';
import { addElement, addRing, addSegment, addTopic, markAlike, setElement } from '../../format/operations';
import { sharedBy } from '../../format/parts';
import { STATE_SAID, counted, placeNamed, topicNamed } from '../../format/words';
import { nth } from '../../../../../../core/platform/present';
import {
  COLOR,
  ELEMENT,
  LOOKS,
  NAME,
  PLACE,
  STATE,
  TOPIC,
  TOPICS,
  WHY,
  colorArg,
  made,
  setTexts,
  stateArg,
  topicsArg,
} from './arguments';
import { type Args, type Doc, elementAt, placeId, sharedSaid, topicAt } from './describe';

const listOf = (
  description: string,
  properties: NonNullable<AgentParameter['properties']>,
  required: readonly string[],
) =>
  ({ type: 'array', maxItems: MOST_IMPORTED, description, items: { type: 'object', properties, required } }) as const;

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();
/* a name nothing of a list has yet */
function fresh(list: ReadonlyArray<{ name: string }>, entry: Args, what: string): string {
  const name = textArg(entry, 'name');
  if (list.some(one => same(one.name, name))) {
    throw new Error(`The ${what} "${name}" is in the configuration already`);
  }
  return name;
}
type List = 'rings' | 'topics' | 'elements' | 'alike';
const LISTS: readonly List[] = ['rings', 'topics', 'elements', 'alike'];
/* what each list of an import adds; what it throws refuses the entry alone, which is then taken back */
const TAKES: Readonly<Record<List, (doc: Doc, entry: Args) => void>> = {
  rings: (doc, entry) => {
    const at = made(addRing(doc, fresh(doc.rings, entry, 'ring')));
    for (const name of textsArg(entry, 'segments')) {
      addSegment(doc, at, name);
    }
  },
  topics: (doc, entry) => {
    setTexts(doc, addTopic(doc, fresh(doc.topics, entry, 'topic'), colorArg(entry)), entry);
  },
  /* an element the configuration has already, by its name and its place, is shared by the topics that are named too */
  elements: (doc, entry) => {
    const [name, place] = [textArg(entry, 'name'), placeId(doc, textArg(entry, 'place'))];
    const topics = topicsArg(doc, entry, 'topics') ?? [];
    if (!topics.length) {
      throw new Error('Name at least one topic that rests on it');
    }
    const had = doc.elements.findIndex(one => same(one.name, name) && one.in === place);
    const element =
      had < 0
        ? addElement(doc, { name, in: place, topics, state: stateArg(entry) })
        : setElement(doc, had, { topics: [...nth(doc.elements, had).topics, ...topics], state: stateArg(entry) });
    setTexts(doc, element, { note: entry.note, icon: entry.icon });
  },
  alike: (doc, entry) => {
    const [a, b] = [elementAt(doc, textArg(entry, 'element')), elementAt(doc, textArg(entry, 'other'))];
    if (a === b) {
      throw new Error('Name two different elements');
    }
    markAlike(doc, a, b, textArg(entry, 'why', true) || undefined);
  },
};

export const importing: ReadonlyArray<AgentFunction<Doc>> = [
  agentFunction<Doc>(
    'import_configuration',
    `Imports many rings, topics, elements and likenesses at once, as one change. An element names its place and its topics by their names, of the configuration or of these lists. An element the configuration has already in that place, by its name, is not added again: the topics named then share it. Leave rings out to keep the rings the configuration has. What cannot be imported is refused alone, each with its list, its place in it and why; the others are imported. ${MOST_IMPORTED} at most in each list.`,
    {
      rings: listOf(
        'Rings to add outside those that are there, from the inside outward.',
        {
          name: NAME,
          segments: { type: 'array', items: { type: 'string' }, description: 'The names of its segments.' },
        },
        ['name'],
      ),
      topics: listOf('What the configuration is about: each gets a wheel.', { name: NAME, color: COLOR, ...LOOKS }, [
        'name',
      ]),
      elements: listOf(
        'What the topics rest on. Give an element once, with every topic that rests on it.',
        { name: NAME, place: PLACE, topics: TOPICS, state: STATE, ...LOOKS },
        ['name', 'place', 'topics'],
      ),
      alike: listOf(
        'Elements that look alike without being the same.',
        { element: ELEMENT, other: { ...ELEMENT, description: 'The element it looks like.' }, why: WHY },
        ['element', 'other'],
      ),
    },
    [],
    (before, args) => {
      let doc = copyOf(before);
      let taken = 0;
      const refused: string[] = [];
      for (const list of LISTS) {
        if (args[list] === undefined || args[list] === null) {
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
      return {
        document: doc,
        said: [`Imported ${taken} of the parts given.`, sharedSaid(doc), refusedSaid(refused)]
          .filter(Boolean)
          .join(' '),
        label: `Import ${counted(taken, 'part')}`,
      };
    },
  ),
  agentFunction<Doc>(
    'find_shared',
    'Tells what topics share, and changes nothing. With topic and other: the elements both rest on. With topic alone: what it shares with each other topic, and what only it rests on. With neither: every element that at least `least` topics rest on (2 where it is not given), the most shared first.',
    {
      topic: TOPIC,
      other: { ...TOPIC, description: 'A second topic, by its id or its name.' },
      least: { type: 'integer', minimum: 2, description: 'How many topics rest on an element at least.' },
    },
    [],
    (before, args) => {
      const doc = before;
      const line = (at: number): string => {
        const one = nth(doc.elements, at);
        return `- "${one.name}" (id ${one.id}) in ${placeNamed(doc, one.in)}, ${STATE_SAID[one.state].label.toLowerCase()}, of ${one.topics.map(id => `"${topicNamed(doc, id)}"`).join(', ')}`;
      };
      const [first, second] = [textArg(args, 'topic', true), textArg(args, 'other', true)];
      if (!first) {
        const least = numberArg(args, 'least', true) ?? 2;
        const found = doc.elements
          .map((one, at) => [one.topics.length, at] as const)
          .filter(([count]) => count >= least)
          .sort((a, b) => b[0] - a[0]);
        return {
          said: found.length
            ? [
                `${counted(found.length, 'element')} that at least ${least} topics rest on:`,
                ...found.map(([, at]) => line(at)),
              ].join('\n')
            : `No element is shared by ${least} topics or more.`,
        };
      }
      const topic = nth(doc.topics, topicAt(doc, first));
      if (second) {
        const other = nth(doc.topics, topicAt(doc, second));
        const shared = sharedBy(doc, topic.id, other.id);
        return {
          said: shared.length
            ? [
                `"${topic.name}" and "${other.name}" share ${counted(shared.length, 'element')}:`,
                ...shared.map(line),
              ].join('\n')
            : `"${topic.name}" and "${other.name}" share nothing.`,
        };
      }
      const alone = doc.elements.flatMap((one, at) =>
        one.topics.length === 1 && one.topics[0] === topic.id ? [at] : [],
      );
      const pairs = doc.topics
        .filter(one => one.id !== topic.id)
        .map(
          one =>
            `- with "${one.name}": ${
              sharedBy(doc, topic.id, one.id)
                .map(at => `"${nth(doc.elements, at).name}"`)
                .join(', ') || 'nothing'
            }`,
        );
      return {
        said: [
          `What "${topic.name}" shares:`,
          ...pairs,
          `What only "${topic.name}" rests on:`,
          ...(alone.length ? alone.map(line) : ['- nothing']),
        ].join('\n'),
      };
    },
  ),
];

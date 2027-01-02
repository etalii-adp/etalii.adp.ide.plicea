/* What the agent can do with a socio-technical configuration: its parts one by one here, a whole one and what is
   shared in importing.ts. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import { agentFunction, copyOf, textArg, textsArg } from '../../../../../../core/platform/service/agent-kit';
import {
  addElement,
  addRing,
  addSegment,
  addTopic,
  arrange,
  attached,
  markAlike,
  merge,
  moveRing,
  moveSegment,
  moveTopic,
  removeElements,
  setElement,
  setTopic,
} from '../../format/operations';
import { segmentsOf } from '../../format/parts';
import { STATE_SAID, counted, placeNamed } from '../../format/words';
import { nth } from '../../../../../../core/platform/present';
import {
  COLOR,
  ELEMENT,
  LOOKS,
  MIDDLE,
  NAME,
  PLACE,
  POSITION,
  RING,
  SEGMENT,
  STATE,
  TOPIC,
  TOPICS,
  WHY,
  colorArg,
  made,
  middleArg,
  positionArg,
  setTexts,
  stateArg,
  topicsArg,
} from './arguments';
import { type Args, type Doc, elementAt, placeId, ringAt, segmentAt, sharedSaid, topicAt } from './describe';
import { importing } from './importing';

const maybe = (args: Args, name: string): string => textArg(args, name, true);

const topics: ReadonlyArray<AgentFunction<Doc>> = [
  agentFunction<Doc>(
    'add_topic',
    'Adds a topic, which gets a wheel of its own with every ring and segment of the configuration. Without a color it takes one no other topic has; without x and y the wheels stand in a circle.',
    { name: NAME, color: COLOR, ...LOOKS, ...MIDDLE },
    ['name'],
    (before, args) => {
      const doc = copyOf(before);
      const element = addTopic(doc, textArg(args, 'name'), colorArg(args));
      setTexts(doc, element, args);
      setTopic(doc, made(element), middleArg(args) ?? {});
      const topic = nth(doc.topics, made(element));
      return { document: doc, said: `Added the topic "${topic.name}" (id ${topic.id}).`, label: `Add ${topic.name}` };
    },
  ),
  agentFunction<Doc>(
    'change_topic',
    'Changes a topic: its name, color, note, icon, the place of its wheel, or its place in the order of the wheels. What is not given stays.',
    { topic: TOPIC, name: NAME, color: COLOR, ...LOOKS, ...MIDDLE, position: POSITION },
    ['topic'],
    (before, args) => {
      const doc = copyOf(before);
      const at = topicAt(doc, textArg(args, 'topic'));
      const was = nth(doc.topics, at).name;
      const [color, middle, position] = [colorArg(args), middleArg(args), positionArg(args)];
      const texts = setTexts(doc, `t.${at}`, args);
      if (!texts && !color && !middle && position === undefined) {
        throw new Error('Say what to change: name, color, note, icon, x and y, or position.');
      }
      setTopic(doc, at, { ...(color ? { color } : {}), ...(middle ?? {}) });
      if (position !== undefined) {
        moveTopic(doc, at, position);
      }
      return { document: doc, said: `Changed the topic "${was}".`, label: `Change ${was}` };
    },
  ),
];

const rings: ReadonlyArray<AgentFunction<Doc>> = [
  agentFunction<Doc>(
    'add_ring',
    'Adds a ring to every wheel: outermost, or at a position counted from the middle (1 is the middle). With segments it is cut into those; without, an element is in the ring itself.',
    {
      name: NAME,
      position: POSITION,
      segments: { type: 'array', items: { type: 'string' }, description: 'The names of the segments it is cut into.' },
    },
    ['name'],
    (before, args) => {
      const doc = copyOf(before);
      const at = made(addRing(doc, textArg(args, 'name'), positionArg(args)));
      for (const name of textsArg(args, 'segments')) {
        addSegment(doc, at, name);
      }
      const ring = nth(doc.rings, at);
      return { document: doc, said: `Added the ring "${ring.name}" (id ${ring.id}).`, label: `Add ${ring.name}` };
    },
  ),
  agentFunction<Doc>(
    'change_ring',
    'Changes a ring: its name, or its position counted from the middle. What is not given stays.',
    { ring: RING, name: NAME, position: POSITION },
    ['ring'],
    (before, args) => {
      const doc = copyOf(before);
      const at = ringAt(doc, textArg(args, 'ring'));
      const was = nth(doc.rings, at).name;
      const position = positionArg(args);
      if (!setTexts(doc, `r.${at}`, args) && position === undefined) {
        throw new Error('Say what to change: name or position.');
      }
      if (position !== undefined) {
        moveRing(doc, at, position);
      }
      return { document: doc, said: `Changed the ring "${was}".`, label: `Change ${was}` };
    },
  ),
  agentFunction<Doc>(
    'add_segment',
    'Cuts a segment into a ring, in every wheel: the last of the ring, or at a position among its segments. The first segment of a ring takes the elements that were in the ring.',
    { ring: RING, name: NAME, position: POSITION },
    ['ring', 'name'],
    (before, args) => {
      const doc = copyOf(before);
      const ring = ringAt(doc, textArg(args, 'ring'));
      const segment = nth(doc.segments, made(addSegment(doc, ring, textArg(args, 'name'), positionArg(args))));
      return {
        document: doc,
        said: `Added the segment "${segment.name}" (id ${segment.id}) to "${nth(doc.rings, ring).name}".`,
        label: `Add ${segment.name}`,
      };
    },
  ),
  agentFunction<Doc>(
    'change_segment',
    'Changes a segment: its name, the ring it is in, or its position among the segments of its ring. Its elements go with it. What is not given stays.',
    { segment: SEGMENT, name: NAME, ring: RING, position: POSITION },
    ['segment'],
    (before, args) => {
      const doc = copyOf(before);
      const at = segmentAt(doc, textArg(args, 'segment'));
      const was = nth(doc.segments, at).name;
      const [ring, position] = [maybe(args, 'ring'), positionArg(args)];
      const texts = setTexts(doc, `s.${at}`, args);
      if (!texts && !ring && position === undefined) {
        throw new Error('Say what to change: name, ring or position.');
      }
      if (ring || position !== undefined) {
        moveSegment(doc, at, { ring: ring ? nth(doc.rings, ringAt(doc, ring)).id : undefined, place: position });
      }
      return { document: doc, said: `Changed the segment "${was}".`, label: `Change ${was}` };
    },
  ),
];

const elements: ReadonlyArray<AgentFunction<Doc>> = [
  agentFunction<Doc>(
    'add_element',
    'Adds an element: something one or more topics rest on, in a segment or in a ring that is not cut. Before you add one, read the configuration: where an element with that meaning is there already, let the topic share it with change_element (add_topics) rather than add a second.',
    { name: NAME, place: PLACE, topics: TOPICS, state: STATE, ...LOOKS },
    ['name', 'place', 'topics'],
    (before, args) => {
      const doc = copyOf(before);
      const of = topicsArg(doc, args, 'topics') ?? [];
      if (!of.length) {
        throw new Error('Name at least one topic that rests on it.');
      }
      const element = addElement(doc, {
        name: textArg(args, 'name'),
        in: placeId(doc, textArg(args, 'place')),
        topics: of,
        state: stateArg(args),
      });
      setTexts(doc, element, args);
      const one = nth(doc.elements, made(element));
      return {
        document: doc,
        said: `Added "${one.name}" (id ${one.id}) in ${placeNamed(doc, one.in)}, for ${counted(one.topics.length, 'topic')}. ${sharedSaid(doc)}`,
        label: `Add ${one.name}`,
      };
    },
  ),
  agentFunction<Doc>(
    'change_element',
    'Changes an element: its name, its place, how it stands, its note or icon, and the topics that rest on it: topics sets them all, add_topics lets more topics share it, remove_topics takes it out of topics. What is not given stays.',
    {
      element: ELEMENT,
      name: NAME,
      place: PLACE,
      state: STATE,
      topics: { ...TOPICS, description: 'All the topics that rest on it, in the place of those it has.' },
      add_topics: { ...TOPICS, description: 'Topics that rest on it too: they then share it.' },
      remove_topics: { ...TOPICS, description: 'Topics that no longer rest on it.' },
      ...LOOKS,
    },
    ['element'],
    (before, args) => {
      const doc = copyOf(before);
      const at = elementAt(doc, textArg(args, 'element'));
      const one = nth(doc.elements, at);
      const was = one.name;
      const [place, state] = [maybe(args, 'place'), stateArg(args)];
      const [all, more, fewer] = ['topics', 'add_topics', 'remove_topics'].map(name => topicsArg(doc, args, name));
      const texts = setTexts(doc, `e.${at}`, args);
      if (!texts && !place && !state && !all && !more && !fewer) {
        throw new Error('Say what to change: name, place, state, topics, add_topics, remove_topics, note or icon.');
      }
      const of = [...(all ?? one.topics), ...(more ?? [])].filter(id => !fewer?.includes(id));
      if (!of.length) {
        throw new Error('An element rests in at least one topic: remove it with remove_part where no topic needs it.');
      }
      setElement(doc, at, { in: place ? placeId(doc, place) : undefined, state, topics: of });
      return {
        document: doc,
        said: `Changed "${was}": ${STATE_SAID[one.state].label.toLowerCase()}, in ${placeNamed(doc, one.in)}, for ${counted(one.topics.length, 'topic')}.`,
        label: `Change ${was}`,
      };
    },
  ),
  agentFunction<Doc>(
    'mark_alike',
    'Says that two elements look alike without being the same, and why: they keep their own names, places and topics, and each shows a mark. Where the two are one and the same thing, use merge_elements. With alike false the two are no longer said to be alike.',
    {
      element: ELEMENT,
      other: { ...ELEMENT, description: 'The element it looks like, by its id or its name.' },
      why: WHY,
      alike: { type: 'boolean', description: 'false to take the likeness away.' },
    },
    ['element', 'other'],
    (before, args) => {
      const doc = copyOf(before);
      const [a, b] = [elementAt(doc, textArg(args, 'element')), elementAt(doc, textArg(args, 'other'))];
      const [one, other] = [nth(doc.elements, a).name, nth(doc.elements, b).name];
      if (a === b) {
        throw new Error('Name two different elements.');
      }
      const element = markAlike(
        doc,
        a,
        b,
        args.why === undefined || args.why === null ? undefined : maybe(args, 'why'),
      );
      if (args.alike === false) {
        removeElements(doc, [element]);
        return {
          document: doc,
          said: `"${one}" and "${other}" are no longer said to be alike.`,
          label: 'Remove likeness',
        };
      }
      return { document: doc, said: `"${one}" and "${other}" are said to be alike.`, label: 'Mark alike' };
    },
  ),
  agentFunction<Doc>(
    'merge_elements',
    'Makes one element of two that turned out to be the same thing: the first stays, with the topics of both, and the other goes. The topics of both then share it.',
    {
      element: { ...ELEMENT, description: 'The element that stays, by its id or its name.' },
      other: { ...ELEMENT, description: 'The element that goes into it.' },
    },
    ['element', 'other'],
    (before, args) => {
      const doc = copyOf(before);
      const [keep, other] = [elementAt(doc, textArg(args, 'element')), elementAt(doc, textArg(args, 'other'))];
      if (keep === other) {
        throw new Error('Name two different elements.');
      }
      const gone = nth(doc.elements, other).name;
      const kept = nth(doc.elements, made(merge(doc, keep, other)));
      return {
        document: doc,
        said: `"${gone}" is now part of "${kept.name}", which ${counted(kept.topics.length, 'topic')} rest on. ${sharedSaid(doc)}`,
        label: `Merge into ${kept.name}`,
      };
    },
  ),
];

/* the one part the arguments of remove_part name, and what it is called */
function removed(doc: Doc, args: Args): [element: string, called: string] {
  const named = ['topic', 'ring', 'segment', 'element'].filter(one => maybe(args, one));
  const [what] = named;
  if (named.length !== 1 || !what) {
    throw new Error('Name one part: a topic, a ring, a segment or an element.');
  }
  const finders = { topic: topicAt, ring: ringAt, segment: segmentAt, element: elementAt } as const;
  const lists = { topic: doc.topics, ring: doc.rings, segment: doc.segments, element: doc.elements } as const;
  const kind = what as keyof typeof finders;
  const at = finders[kind](doc, textArg(args, kind));
  return [`${kind.charAt(0)}.${at}`, `the ${kind} "${nth<{ name: string }>(lists[kind], at).name}"`];
}

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
  ...topics,
  ...rings,
  ...elements,
  ...importing,
  agentFunction<Doc>(
    'remove_part',
    'Takes one part away: a topic (with the elements only it rests on), a ring (with its segments and what is in them), a segment (with what is in it; the last segment of a ring leaves its elements to the ring) or an element.',
    { topic: TOPIC, ring: RING, segment: SEGMENT, element: ELEMENT },
    [],
    (before, args) => {
      const doc = copyOf(before);
      const [element, called] = removed(doc, args);
      const going = attached(doc, element);
      const lastOfRing =
        element.startsWith('s.') && segmentsOf(doc, nth(doc.segments, made(element)).ring).length === 1;
      removeElements(doc, [element]);
      return {
        document: doc,
        said: `Took ${called} away${going ? `, with ${counted(going, 'element')}` : ''}${lastOfRing ? '; its ring is no longer cut' : ''}. ${sharedSaid(doc)}`,
        label: `Remove ${called}`,
      };
    },
  ),
  agentFunction<Doc>(
    'arrange_wheels',
    'Lets the wheels stand in a circle again, in the order of the topics, as Arrange in a Circle does for a person.',
    {},
    [],
    before => {
      const doc = copyOf(before);
      arrange(doc);
      return { document: doc, said: 'The wheels stand in a circle.', label: 'Arrange in a circle' };
    },
  ),
];

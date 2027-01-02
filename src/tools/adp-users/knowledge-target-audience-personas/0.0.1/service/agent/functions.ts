/* What the agent can do with a target audience personas diagram: its topics, personas and opinions one by one here, its
   entries in entries.ts, and a whole one in importing.ts. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import { agentFunction, copyOf, textArg } from '../../../../../../core/platform/service/agent-kit';
import {
  addPersona,
  addTopic,
  attached,
  join,
  joinSaid,
  opinionAt,
  opinionNamed,
  removeElements,
  setEnds,
} from '../../format/operations';
import { arrange } from '../../format/arrange';
import { PERSONA_BOX, TOPIC_BOX } from '../../format/places';
import { nth } from '../../../../../../core/platform/present';
import {
  COLOR_OF,
  DESCRIPTIONS,
  ICON_OF,
  NAME,
  OPINION,
  PERSONA,
  PLACE,
  SAYS,
  TOPIC,
  made,
  placeArg,
  pointArg,
  setGiven,
} from './arguments';
import { type Args, type Doc, elementIn, opinionIn, personaAt, topicAt } from './describe';
import { entries } from './entries';
import { importing } from './importing';

/* a place that is given is meant, also over something that is there */
const settle = (one: { x: number; y: number }, args: Args): boolean => {
  const place = placeArg(args);
  Object.assign(one, place);
  return Object.keys(place).length > 0;
};
/* under what is there of a sort */
const below = (list: ReadonlyArray<{ y: number }>, height: number): number =>
  list.length ? Math.max(...list.map(one => one.y)) + height + 40 : 0;

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
  agentFunction<Doc>(
    'add_topic',
    'Adds a topic: what personas have an opinion on. Without x and y it finds a place.',
    { name: NAME, color: COLOR_OF, icon: ICON_OF, descriptions: DESCRIPTIONS, ...PLACE },
    ['name'],
    (before, args) => {
      const doc = copyOf(before);
      const at = pointArg(args) ?? {
        x: doc.topics[0]?.x ?? PERSONA_BOX.width + 180,
        y: below(doc.topics, TOPIC_BOX.height),
      };
      const element = addTopic(doc, at, textArg(args, 'name'));
      const topic = nth(doc.topics, made(element));
      setGiven(doc, element, args);
      settle(topic, args);
      return {
        document: doc,
        said: `Added the topic "${topic.name}" (id ${topic.id}).`,
        label: `Add ${topic.name}`,
      };
    },
  ),
  agentFunction<Doc>(
    'change_topic',
    'Changes a topic: its name, color, icon, descriptions or place on the canvas. What is not given stays.',
    { topic: TOPIC, name: NAME, color: COLOR_OF, icon: ICON_OF, descriptions: DESCRIPTIONS, ...PLACE },
    ['topic'],
    (before, args) => {
      const doc = copyOf(before);
      const at = topicAt(doc, textArg(args, 'topic'));
      const topic = nth(doc.topics, at);
      const was = topic.name;
      const [set, moved] = [setGiven(doc, `t.${at}`, args), settle(topic, args)];
      if (!set && !moved) {
        throw new Error('Say what to change: name, color, icon, descriptions, x or y.');
      }
      return { document: doc, said: `Changed the topic "${was}".`, label: `Change ${was}` };
    },
  ),
  agentFunction<Doc>(
    'add_persona',
    'Adds a persona: one group of people of the target audience, as one imagined person. Without x and y it finds a place. Give it an opinion with add_opinion.',
    { name: NAME, color: COLOR_OF, descriptions: DESCRIPTIONS, ...PLACE },
    ['name'],
    (before, args) => {
      const doc = copyOf(before);
      const at = pointArg(args) ?? { x: doc.personas[0]?.x ?? 0, y: below(doc.personas, PERSONA_BOX.height) };
      const element = addPersona(doc, at, textArg(args, 'name'));
      const persona = nth(doc.personas, made(element));
      setGiven(doc, element, args);
      settle(persona, args);
      return {
        document: doc,
        said: `Added the persona "${persona.name}" (id ${persona.id}).`,
        label: `Add ${persona.name}`,
      };
    },
  ),
  agentFunction<Doc>(
    'change_persona',
    'Changes a persona: its name, color, descriptions or place on the canvas. What is not given stays. Its icon is always that of a person.',
    { persona: PERSONA, name: NAME, color: COLOR_OF, descriptions: DESCRIPTIONS, ...PLACE },
    ['persona'],
    (before, args) => {
      const doc = copyOf(before);
      const at = personaAt(doc, textArg(args, 'persona'));
      const persona = nth(doc.personas, at);
      const was = persona.name;
      const [set, moved] = [setGiven(doc, `p.${at}`, args), settle(persona, args)];
      if (!set && !moved) {
        throw new Error('Say what to change: name, color, descriptions, x or y.');
      }
      return { document: doc, said: `Changed the persona "${was}".`, label: `Change ${was}` };
    },
  ),
  agentFunction<Doc>(
    'add_opinion',
    'Gives a persona an opinion on a topic. A persona has one opinion on a topic at most; change that one with change_opinion.',
    { persona: PERSONA, topic: TOPIC, name: SAYS, color: COLOR_OF, descriptions: DESCRIPTIONS },
    ['persona', 'topic'],
    (before, args) => {
      const doc = copyOf(before);
      const [persona, topic] = [personaAt(doc, textArg(args, 'persona')), topicAt(doc, textArg(args, 'topic'))];
      if (opinionAt(doc, nth(doc.personas, persona).id, nth(doc.topics, topic).id) >= 0) {
        throw new Error('That persona has an opinion on that topic already: change it with change_opinion.');
      }
      const element = join(doc, `p.${persona}`, `t.${topic}`);
      setGiven(doc, element, args);
      const opinion = nth(doc.opinions, made(element));
      return {
        document: doc,
        said: `Added the opinion ${joinSaid(doc, opinion)} (id ${opinion.id})${opinion.name ? `: "${opinion.name}"` : ''}.`,
        label: `Add ${opinionNamed(doc, opinion)}`,
      };
    },
  ),
  agentFunction<Doc>(
    'change_opinion',
    'Changes an opinion: what it says, its color, its descriptions, or the persona or topic it joins. What is not given stays.',
    {
      opinion: OPINION,
      persona: PERSONA,
      topic: TOPIC,
      name: SAYS,
      color: COLOR_OF,
      descriptions: DESCRIPTIONS,
      new_persona: { ...PERSONA, description: 'Another persona whose opinion it is to be.' },
      new_topic: { ...TOPIC, description: 'Another topic it is to be on.' },
    },
    [],
    (before, args) => {
      const doc = copyOf(before);
      const at = opinionIn(doc, args);
      const opinion = nth(doc.opinions, at);
      const was = opinionNamed(doc, opinion);
      const [persona, topic] = [textArg(args, 'new_persona', true), textArg(args, 'new_topic', true)];
      if (persona || topic) {
        const to = {
          persona: persona ? nth(doc.personas, personaAt(doc, persona)).id : opinion.persona,
          topic: topic ? nth(doc.topics, topicAt(doc, topic)).id : opinion.topic,
        };
        const held = opinionAt(doc, to.persona, to.topic);
        if (held >= 0 && held !== at) {
          throw new Error('That persona has an opinion on that topic already.');
        }
        setEnds(doc, at, to);
      }
      if (!setGiven(doc, `o.${at}`, args) && !persona && !topic) {
        throw new Error('Say what to change: name, color, descriptions, new_persona or new_topic.');
      }
      return { document: doc, said: `Changed the opinion "${was}".`, label: `Change ${was}` };
    },
  ),
  ...entries,
  ...importing,
  agentFunction<Doc>(
    'remove_element',
    'Takes one topic, persona or opinion away, with what is described of it. A topic and a persona go with their opinions. Give both persona and topic for the opinion that joins them.',
    { topic: TOPIC, persona: PERSONA, opinion: OPINION },
    [],
    (before, args) => {
      const doc = copyOf(before);
      const [element, called] = elementIn(doc, args);
      const going = attached(doc, element);
      removeElements(doc, [element]);
      return {
        document: doc,
        said: `Took ${called} away${going ? `, with ${going} opinion${going === 1 ? '' : 's'}` : ''}.`,
        label: `Remove ${called}`,
      };
    },
  ),
  agentFunction<Doc>(
    'set_layout',
    'Tidies the canvas up, as Tidy Up does for a person: as a graph, with everything near what it is joined with and as few lines crossing as can be.',
    {},
    [],
    before => {
      const doc = copyOf(before);
      arrange(doc);
      return { document: doc, said: 'Tidied the canvas up.', label: 'Tidy up' };
    },
  ),
];

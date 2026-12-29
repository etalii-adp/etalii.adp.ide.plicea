/* What the agent can do with a values compass. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import { type Args, type Doc, clearedArg, standing, valueAt } from './describe';
import {
  MOST_IMPORTED,
  agentFunction,
  copyOf,
  importEach,
  numberArg,
  refusedSaid,
  textArg,
} from '../../../../../../core/platform/service/agent-kit';
import {
  addValue,
  alike,
  attached,
  comparisonOf,
  comparisonSaid,
  nameOf,
  placeOf,
  removeElements,
  setBecause,
  setReflect,
  setText,
  startOver,
  weigh,
} from '../../format/operations';
import { progressOf } from '../../format/standing';
import { REFLECT, SCALES, TEXTS } from '../../disk/values';
import { nth } from '../../../../../../core/platform/present';

const VALUE = { type: 'string', description: 'A value, by its id or its name.' } as const;
const NAME = { type: 'string', description: 'What it is called: a word or two, as "Honesty".' } as const;
const WORDS = {
  description: { type: 'string', description: 'What is meant by it.' },
  lacking: { type: 'string', description: 'What there is where there is too little of it, as cowardice for courage.' },
  excess: { type: 'string', description: 'What there is where there is too much of it, as recklessness for courage.' },
  situation: { type: 'string', description: 'The situation in which the person lives by it.' },
  example: { type: 'string', description: 'An example of living by it, in the words of the person.' },
} as const;
const ANSWERS = ['much more', 'more', 'as much', 'less', 'much less', 'skipped'] as const;
const COMPARISON = {
  value: VALUE,
  against: { ...VALUE, description: 'The value it is compared with, by its id or its name.' },
  matters: {
    type: 'string',
    enum: [...ANSWERS],
    description: 'How much the first value matters against the second, as the person said it.',
  },
  because: { type: 'string', description: 'Why, in the words of the person; leave it out where nobody said.' },
} as const;

/* sets the texts of a value that are given, and says whether any was */
function texts(doc: Doc, at: number, args: Args): boolean {
  let any = false;
  for (const one of TEXTS) {
    const text = clearedArg(args, one);
    if (text !== undefined) {
      setText(doc, at, one, text);
      any = true;
    }
  }
  return any;
}
/* a name no value of the compass has yet, but for the one at a place */
function freshName(doc: Doc, name: string, but = -1): string {
  if (doc.values.some((one, at) => at !== but && alike(one.name, name))) {
    throw new Error(`A value called "${name}" is there already.`);
  }
  return name;
}
/* records one comparison, and says it */
function compared(doc: Doc, args: Args): string {
  const [value, against] = [
    nth(doc.values, valueAt(doc, textArg(args, 'value'))),
    nth(doc.values, valueAt(doc, textArg(args, 'against'))),
  ];
  if (value.id === against.id) {
    throw new Error('A value is not compared with itself.');
  }
  const given = textArg(args, 'matters');
  const answer = ANSWERS.find(one => one === given);
  if (!answer) {
    throw new Error(`matters is one of ${ANSWERS.join(', ')}.`);
  }
  const less = answer === 'less' || answer === 'much less';
  const by =
    answer === 'as much' ? 'equal' : answer === 'skipped' ? answer : answer.startsWith('much') ? 'much' : 'more';
  const at = placeOf(weigh(doc, less ? value.id : against.id, less ? against.id : value.id, by))?.at ?? -1;
  const because = clearedArg(args, 'because');
  if (because !== undefined) {
    setBecause(doc, at, because);
  }
  return comparisonSaid(doc, nth(doc.comparisons, at));
}

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
  agentFunction<Doc>(
    'add_values',
    `Adds values to weigh, each with a name and where it is known what is meant by it. A name that is there already is refused alone. ${MOST_IMPORTED} at most.`,
    {
      values: {
        type: 'array',
        minItems: 1,
        maxItems: MOST_IMPORTED,
        description: 'The values to add.',
        items: { type: 'object', properties: { name: NAME, ...WORDS }, required: ['name'] },
      },
    },
    ['values'],
    (before, args) => {
      const doc = copyOf(before);
      const { taken, refused } = importEach(args, 'values', entry => {
        /* what it says is read before it is added, so that one that is refused leaves nothing */
        TEXTS.forEach(one => clearedArg(entry, one));
        const at = placeOf(addValue(doc, freshName(doc, textArg(entry, 'name'))))?.at ?? -1;
        texts(doc, at, entry);
      });
      if (!taken) {
        throw new Error(`Nothing was added. ${refusedSaid(refused)}`.trim());
      }
      return {
        document: doc,
        said: [`Added ${taken} value${taken === 1 ? '' : 's'}.`, standing(doc), refusedSaid(refused)]
          .filter(Boolean)
          .join(' '),
        label: `Add ${taken} value${taken === 1 ? '' : 's'}`,
      };
    },
  ),
  agentFunction<Doc>(
    'change_value',
    'Changes the name of a value or what is said of it: what is meant by it, and as a virtue what too little and too much of it is, the situation and an example. What is not given stays; an empty text takes one away.',
    { value: VALUE, name: NAME, ...WORDS },
    ['value'],
    (before, args) => {
      const doc = copyOf(before);
      const at = valueAt(doc, textArg(args, 'value'));
      const value = nth(doc.values, at);
      const [was, name] = [value.name, textArg(args, 'name', true)];
      const changed = texts(doc, at, args);
      if (!name && !changed) {
        throw new Error(`Say what to change: name, ${TEXTS.join(', ')}.`);
      }
      value.name = name ? freshName(doc, name, at) : was;
      return { document: doc, said: `Changed "${was}".`, label: `Change ${was}` };
    },
  ),
  agentFunction<Doc>(
    'next_comparisons',
    'Tells which two values are to be compared next, in the order the tool asks them, and changes nothing. What was skipped comes last.',
    { count: { type: 'integer', minimum: 1, maximum: 20, description: 'How many to tell; 1 where it is not given.' } },
    [],
    (doc, args) => {
      const count = numberArg(args, 'count', true) ?? 1;
      if (count < 1 || count > 20) {
        throw new Error('count is a whole number from 1 to 20.');
      }
      const { open, skipped } = progressOf(doc);
      const next = [...open, ...skipped]
        .slice(0, count)
        .map(([one, other]) => `"${nameOf(doc, one)}" or "${nameOf(doc, other)}"`);
      return {
        said: next.length
          ? `Which matters more: ${next.join('; ')}? ${standing(doc)}`
          : `There is nothing left to compare. ${standing(doc)}`,
      };
    },
  ),
  agentFunction<Doc>(
    'record_comparisons',
    'Records what the person answered when they compared two values, or several such answers. An answer that is there already is replaced. Never record an answer the person did not give.',
    {
      comparisons: {
        type: 'array',
        minItems: 1,
        maxItems: MOST_IMPORTED,
        description: 'The answers.',
        items: { type: 'object', properties: COMPARISON, required: ['value', 'against', 'matters'] },
      },
    },
    ['comparisons'],
    (before, args) => {
      const doc = copyOf(before);
      const said: string[] = [];
      const { taken, refused } = importEach(args, 'comparisons', entry => {
        clearedArg(entry, 'because');
        said.push(compared(doc, entry));
      });
      if (!taken) {
        throw new Error(`Nothing was recorded. ${refusedSaid(refused)}`.trim());
      }
      return {
        document: doc,
        said: [`Recorded: ${said.join('; ')}.`, standing(doc), refusedSaid(refused)].filter(Boolean).join(' '),
        label: taken === 1 ? 'Compare two values' : `Record ${taken} comparisons`,
      };
    },
  ),
  agentFunction<Doc>(
    'change_compass',
    'Changes what the compass asks: its scale, and how many of the most valued are thought through as virtues. The answers stay as they are.',
    {
      scale: {
        type: 'string',
        enum: [...SCALES],
        description: 'choice asks which value matters more, degrees also whether by much.',
      },
      reflect: {
        type: 'integer',
        minimum: REFLECT.least,
        maximum: REFLECT.most,
        description: 'How many of the most valued are thought through as virtues.',
      },
    },
    [],
    (before, args) => {
      const doc = copyOf(before);
      const [given, reflect] = [textArg(args, 'scale', true), numberArg(args, 'reflect', true)];
      const scale = SCALES.find(one => one === given);
      if (given && !scale) {
        throw new Error(`scale is one of ${SCALES.join(', ')}.`);
      }
      if (reflect !== undefined && (reflect < REFLECT.least || reflect > REFLECT.most)) {
        throw new Error(`reflect is a whole number from ${REFLECT.least} to ${REFLECT.most}.`);
      }
      if (!scale && reflect === undefined) {
        throw new Error('Say what to change: scale or reflect.');
      }
      doc.scale = scale ?? doc.scale;
      if (reflect !== undefined) {
        setReflect(doc, reflect);
      }
      return {
        document: doc,
        said: `The scale is ${doc.scale}, and the first ${doc.reflect} are thought through as virtues. ${standing(doc)}`,
        label: 'Change what is asked',
      };
    },
  ),
  agentFunction<Doc>(
    'remove_element',
    'Takes a value away with every comparison of it, or, where against is given, only the comparison of the two, so that it is asked again.',
    { value: VALUE, against: COMPARISON.against },
    ['value'],
    (before, args) => {
      const doc = copyOf(before);
      const at = valueAt(doc, textArg(args, 'value'));
      const value = nth(doc.values, at);
      const against = textArg(args, 'against', true);
      if (!against) {
        const going = attached(doc, `v.${at}`);
        removeElements(doc, [`v.${at}`]);
        return {
          document: doc,
          said: `Took "${value.name}" away${going ? `, with ${going} comparison${going === 1 ? '' : 's'} of it` : ''}. ${standing(doc)}`,
          label: `Remove ${value.name}`,
        };
      }
      const other = nth(doc.values, valueAt(doc, against));
      const comparison = comparisonOf(doc, value.id, other.id);
      if (comparison < 0) {
        throw new Error(`"${value.name}" and "${other.name}" are not compared yet.`);
      }
      removeElements(doc, [`c.${comparison}`]);
      return {
        document: doc,
        said: `Took the comparison of "${value.name}" and "${other.name}" away. ${standing(doc)}`,
        label: `Remove the comparison of ${value.name} and ${other.name}`,
      };
    },
  ),
  agentFunction<Doc>(
    'start_over',
    'Takes every comparison away and keeps the values with what is said of them, to weigh them again. Use it only where the person asks for it.',
    {},
    [],
    before => {
      const doc = copyOf(before);
      if (!doc.comparisons.length) {
        throw new Error('There is no comparison to take away.');
      }
      startOver(doc);
      return { document: doc, said: `Every comparison is gone. ${standing(doc)}`, label: 'Start over' };
    },
  ),
];

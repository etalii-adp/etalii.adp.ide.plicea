/* What the functions of a tension graph for the agent take, and the parts of their work that several of them do. */
import {
  type Args,
  type Doc,
  boundArg,
  certaintyArg,
  clearedArg,
  influenceAt,
  percentArg,
  valueAt,
  wishArgs,
  wishAt,
} from './describe';
import { importEach, textArg } from '../../../../../../core/platform/service/agent-kit';
import { addInfluence, addWish, placeOf, setInfluence, setWish, whyNotInfluence } from '../../format/operations';
import { followersOf } from '../../format/tension';
import { CERTAINTIES, MOST } from '../../disk/values';
import { nth } from '../../../../../../core/platform/present';

export const VALUE = { type: 'string', description: 'A value, by its id or its name.' } as const;
export const PARTY = { type: 'string', description: 'A party or a need, by its id or its name.' } as const;
export const NAME = { type: 'string', description: 'What it is called: a few words.' } as const;
export const ENDS = {
  low: { type: 'string', description: 'What its low end, 0, is called, as "free".' },
  high: { type: 'string', description: 'What its high end, 100, is called, as "expensive".' },
} as const;
export const AT = {
  type: 'integer',
  minimum: 0,
  maximum: 100,
  description: 'Where it is set, from 0 to 100.',
} as const;
export const DECIDED = { type: 'boolean', description: 'Whether somebody decided it, so that it holds.' } as const;
export const NEED = {
  type: 'boolean',
  description: 'true for a need of the situation, which nobody speaks for, instead of a party.',
} as const;
export const WISH = {
  wants: { type: 'integer', minimum: 0, maximum: 100, description: 'Where the party wants the value.' },
  room: {
    type: 'integer',
    minimum: 0,
    maximum: 50,
    description: 'How far to both sides of that it can live with; 15 where it is not given.',
  },
  strength: { type: 'integer', minimum: 1, maximum: 5, description: 'How much it matters; 2 where it is not given.' },
  because: { type: 'string', description: 'Why it wants that, in its own words; leave it out where nobody asked.' },
} as const;
export const INFLUENCE = {
  effect: {
    type: 'integer',
    minimum: -100,
    maximum: 100,
    description:
      'How much of a change of the one shows in the other, in percent; below 0 where more of the one is less of the other.',
  },
  certainty: { type: 'string', enum: [...CERTAINTIES], description: 'How sure it is; a guess where it is not given.' },
  claimed: { type: 'string', description: 'Who says so, or where it is written.' },
} as const;

/* the place an operation answered */
export const made = (element: string): number => placeOf(element)?.at ?? -1;

/* adds or changes the wish of a party of a value, and says it */
export function wishes(doc: Doc, party: number, value: number, args: Args): string {
  const to = wishArgs(args);
  const had = wishAt(doc, party, value);
  if (had < 0 && to.wants === undefined) {
    throw new Error('Say where the party wants the value (wants).');
  }
  const at = had < 0 ? made(addWish(doc, party, value)) : had;
  setWish(doc, at, to);
  const wish = nth(doc.wishes, at);
  return `"${nth(doc.parties, party).name}" wants "${nth(doc.values, value).name}" at ${wish.wants}, with room ${wish.room} and strength ${wish.strength}`;
}
/* adds or changes the influence of a value on another, and says it */
export function influences(doc: Doc, from: number, to: number, args: Args): string {
  const why = whyNotInfluence(doc, nth(doc.values, from).id, nth(doc.values, to).id);
  if (why) {
    throw new Error(why);
  }
  const effect = boundArg(args, 'effect', -MOST, MOST);
  const [certainty, claimed] = [certaintyArg(args), clearedArg(args, 'claimed')];
  const had = influenceAt(doc, from, to);
  if (had < 0 && effect === undefined) {
    throw new Error('Say how much of a change shows in the other value (effect).');
  }
  const at = had < 0 ? made(addInfluence(doc, from, to)) : had;
  setInfluence(doc, at, {
    ...(effect === undefined ? {} : { effect }),
    ...(certainty === undefined ? {} : { certainty }),
    ...(claimed === undefined ? {} : { claimed }),
  });
  return `"${nth(doc.values, to).name}" follows from "${nth(doc.values, from).name}", with effect ${nth(doc.influences, at).effect}`;
}
/* what a list of settings says, by the ids of its values; a value that follows from others is refused */
export function settingsArg(doc: Doc, args: Args): { set: Map<string, number>; said: string } {
  const set = new Map<string, number>();
  const followers = followersOf(doc);
  importEach(args, 'settings', entry => {
    const value = nth(doc.values, valueAt(doc, textArg(entry, 'value')));
    const at = percentArg(entry, 'at');
    if (at === undefined) {
      throw new Error('at says where the value is set.');
    }
    if (followers.has(value.id)) {
      throw new Error(`"${value.name}" follows from other values and cannot be set.`);
    }
    set.set(value.id, at);
  });
  const said = doc.values.flatMap(value => (set.has(value.id) ? [`${value.name} at ${set.get(value.id)}`] : []));
  /* a setting that was refused is no part of a trial that is told as one */
  if (set.size < (args.settings as unknown[]).length) {
    throw new Error(
      'Every setting names another value of the graph that does not follow from others, and where it is set.',
    );
  }
  return { set, said: said.join(', ') };
}
export const SETTINGS = {
  type: 'array',
  minItems: 1,
  description: 'The values that are set, and where. One that is left out stays where it is.',
  items: { type: 'object', properties: { value: VALUE, at: AT }, required: ['value', 'at'] },
} as const;

/* What the agent can do with a tension graph: its parts one by one here, a whole one in importing.ts, and its settings in
   trying.ts. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  type Args,
  type Doc,
  attemptAt,
  boundArg,
  flagArg,
  influenceAt,
  leftOut,
  partyAt,
  percentArg,
  valueAt,
  wishAt,
} from './describe';
import { agentFunction, copyOf, textArg } from '../../../../../../core/platform/service/agent-kit';
import { addParty, addValue, attached, placeValue, removeElements, setDecided } from '../../format/operations';
import { followersOf } from '../../format/tension';
import { nth } from '../../../../../../core/platform/present';
import { ENDS, INFLUENCE, WISH, VALUE, PARTY, NAME, AT, DECIDED, NEED, made, wishes, influences } from './arguments';
import { importing } from './importing';
import { trying } from './trying';

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
  agentFunction<Doc>(
    'add_value',
    'Adds a value, after every one round the wheel, set at 50 where nothing else is said.',
    { name: NAME, ...ENDS, at: AT, decided: DECIDED },
    ['name'],
    (before, args) => {
      const doc = copyOf(before);
      const value = nth(doc.values, made(addValue(doc, textArg(args, 'name'))));
      value.low = textArg(args, 'low', true) || value.low;
      value.high = textArg(args, 'high', true) || value.high;
      value.at = percentArg(args, 'at') ?? value.at;
      if (flagArg(args, 'decided')) {
        value.decided = true;
      }
      return {
        document: doc,
        said: `Added the value "${value.name}" (id ${value.id}) at ${value.at}.`,
        label: `Add ${value.name}`,
      };
    },
  ),
  agentFunction<Doc>(
    'change_value',
    'Changes a value: its name, its ends, its place round the wheel, where it is set, or whether it is decided. What is not given stays as it is.',
    {
      value: VALUE,
      name: NAME,
      ...ENDS,
      at: AT,
      decided: DECIDED,
      place: { type: 'integer', minimum: 1, description: 'Its place round the wheel, counted from 1 at the top.' },
    },
    ['value'],
    (before, args) => {
      const doc = copyOf(before);
      const at = valueAt(doc, textArg(args, 'value'));
      const value = nth(doc.values, at);
      const was = value.name;
      const [to, decided, place] = [
        percentArg(args, 'at'),
        flagArg(args, 'decided'),
        boundArg(args, 'place', 1, doc.values.length),
      ];
      const texts = (['name', 'low', 'high'] as const).filter(one => textArg(args, one, true));
      if ((to !== undefined || decided) && followersOf(doc).has(value.id)) {
        throw new Error(
          `"${was}" follows from other values, so it cannot be set or decided: change those it follows from.`,
        );
      }
      if (!texts.length && to === undefined && decided === undefined && place === undefined) {
        throw new Error('Say what to change: name, low, high, at, decided or place.');
      }
      for (const one of texts) {
        value[one] = textArg(args, one);
      }
      if (to !== undefined) {
        value.at = to;
      }
      if (decided !== undefined) {
        setDecided(doc, at, decided);
      }
      if (place !== undefined) {
        placeValue(doc, at, place - 1);
      }
      return { document: doc, said: `Changed "${was}". ${leftOut(doc)}`, label: `Change ${was}` };
    },
  ),
  agentFunction<Doc>(
    'add_party',
    'Adds a party, somebody with a stake in the question, or a need of the situation, which nobody speaks for.',
    { name: NAME, need: NEED },
    ['name'],
    (before, args) => {
      const doc = copyOf(before);
      const party = nth(doc.parties, made(addParty(doc, flagArg(args, 'need') ?? false, textArg(args, 'name'))));
      return {
        document: doc,
        said: `Added the ${party.need ? 'need' : 'party'} "${party.name}" (id ${party.id}). It has no wish yet.`,
        label: `Add ${party.name}`,
      };
    },
  ),
  agentFunction<Doc>(
    'change_party',
    'Changes what a party is called, or whether it is a need of the situation.',
    { party: PARTY, name: NAME, need: NEED },
    ['party'],
    (before, args) => {
      const doc = copyOf(before);
      const party = nth(doc.parties, partyAt(doc, textArg(args, 'party')));
      const [was, name, need] = [party.name, textArg(args, 'name', true), flagArg(args, 'need')];
      if (!name && need === undefined) {
        throw new Error('Say what to change: name or need.');
      }
      party.name = name || was;
      if (need) {
        party.need = true;
      } else if (need === false) {
        delete party.need;
      }
      return {
        document: doc,
        said: `Changed "${was}": it is the ${party.need ? 'need' : 'party'} "${party.name}" now.`,
        label: `Change ${was}`,
      };
    },
  ),
  agentFunction<Doc>(
    'set_wish',
    'Says what a party wants of a value: a new wish, or the one it has of that value changed. What is not given stays as it is; because as an empty text takes the reason away.',
    { party: PARTY, value: VALUE, ...WISH },
    ['party', 'value'],
    (before, args) => {
      const doc = copyOf(before);
      const [party, value] = [partyAt(doc, textArg(args, 'party')), valueAt(doc, textArg(args, 'value'))];
      const said = wishes(doc, party, value, args);
      return {
        document: doc,
        said: `${said}. ${leftOut(doc)}`,
        label: `Wish of ${nth(doc.parties, party).name}`,
      };
    },
  ),
  agentFunction<Doc>(
    'set_influence',
    'Makes a value follow from another, or changes how it does. A value that follows from others can no longer be set; a value does not influence itself.',
    {
      from: { ...VALUE, description: 'The value that influences, by its id or its name.' },
      to: { ...VALUE, description: 'The value that follows, by its id or its name.' },
      ...INFLUENCE,
    },
    ['from', 'to'],
    (before, args) => {
      const doc = copyOf(before);
      const [from, to] = [valueAt(doc, textArg(args, 'from')), valueAt(doc, textArg(args, 'to'))];
      const said = influences(doc, from, to, args);
      return { document: doc, said: `${said}. ${leftOut(doc)}`, label: `Influence on ${nth(doc.values, to).name}` };
    },
  ),
  ...importing,
  ...trying,
  agentFunction<Doc>(
    'remove_element',
    'Takes one part away: a value, a party or an attempt by its name or id; a wish by its party and its value together; or an influence by from and to. A value and a party go with every wish and influence of theirs.',
    {
      value: VALUE,
      party: PARTY,
      attempt: { type: 'string', description: 'A kept attempt, by its id or its name.' },
      from: { ...VALUE, description: 'Of an influence: the value that influences.' },
      to: { ...VALUE, description: 'Of an influence: the value that follows.' },
    },
    [],
    (before, args) => {
      const doc = copyOf(before);
      const [element, called] = removed(doc, args);
      const going = attached(doc, element);
      removeElements(doc, [element]);
      return {
        document: doc,
        said: `Took ${called} away${going ? `, with ${going} wish${going === 1 ? '' : 'es'} and influences of it` : ''}. ${leftOut(doc)}`,
        label: `Remove ${called}`,
      };
    },
  ),
];

/* the one part the arguments of remove_element name, and what it is called */
function removed(doc: Doc, args: Args): [element: string, called: string] {
  const given = ['value', 'party', 'attempt', 'from', 'to'].filter(one => textArg(args, one, true)).join(' ');
  const text = (name: string): string => textArg(args, name);
  switch (given) {
    case 'value': {
      const at = valueAt(doc, text('value'));
      return [`v.${at}`, `"${nth(doc.values, at).name}"`];
    }
    case 'party': {
      const at = partyAt(doc, text('party'));
      return [`p.${at}`, `"${nth(doc.parties, at).name}"`];
    }
    case 'attempt': {
      const at = attemptAt(doc, text('attempt'));
      return [`a.${at}`, `"${nth(doc.attempts, at).name}"`];
    }
    case 'value party': {
      const [party, value] = [partyAt(doc, text('party')), valueAt(doc, text('value'))];
      const at = wishAt(doc, party, value);
      if (at < 0) {
        throw new Error(`"${nth(doc.parties, party).name}" has no wish of "${nth(doc.values, value).name}".`);
      }
      return [`w.${at}`, `the wish of "${nth(doc.parties, party).name}" of "${nth(doc.values, value).name}"`];
    }
    case 'from to': {
      const [from, to] = [valueAt(doc, text('from')), valueAt(doc, text('to'))];
      const at = influenceAt(doc, from, to);
      if (at < 0) {
        throw new Error(`"${nth(doc.values, to).name}" does not follow from "${nth(doc.values, from).name}".`);
      }
      return [`i.${at}`, `the influence of "${nth(doc.values, from).name}" on "${nth(doc.values, to).name}"`];
    }
    default:
      throw new Error('Name one part: a value, a party, an attempt, a party and a value (a wish), or from and to.');
  }
}

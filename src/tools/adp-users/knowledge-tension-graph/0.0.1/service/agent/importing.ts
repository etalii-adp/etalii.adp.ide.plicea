/* How the agent brings a whole tension graph in, as one change. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import { type Args, type Doc, flagArg, leftOut, partyAt, percentArg, valueAt } from './describe';
import {
  MOST_IMPORTED,
  agentFunction,
  copyOf,
  importEach,
  refusedSaid,
  textArg,
} from '../../../../../../core/platform/service/agent-kit';
import { addParty, addValue } from '../../format/operations';
import { nth } from '../../../../../../core/platform/present';
import { ENDS, INFLUENCE, WISH, VALUE, PARTY, NAME, AT, DECIDED, NEED, made, wishes, influences } from './arguments';

export const importing: ReadonlyArray<AgentFunction<Doc>> = [
  agentFunction<Doc>(
    'import_graph',
    `Imports many values, parties, wishes and influences at once, as one change. A wish and an influence name a value or a party of the graph or of these lists by its name. A value or party whose name the graph has already is refused. What cannot be imported is refused alone, each with its list, its place in it and why; the others are imported. ${MOST_IMPORTED} at most in each list.`,
    {
      values: {
        type: 'array',
        maxItems: MOST_IMPORTED,
        description: 'The values, in their order round the wheel.',
        items: { type: 'object', properties: { name: NAME, ...ENDS, at: AT, decided: DECIDED }, required: ['name'] },
      },
      parties: {
        type: 'array',
        maxItems: MOST_IMPORTED,
        description: 'The parties and needs.',
        items: { type: 'object', properties: { name: NAME, need: NEED }, required: ['name'] },
      },
      wishes: {
        type: 'array',
        maxItems: MOST_IMPORTED,
        description: 'What the parties want.',
        items: {
          type: 'object',
          properties: { party: PARTY, value: VALUE, ...WISH },
          required: ['party', 'value', 'wants'],
        },
      },
      influences: {
        type: 'array',
        maxItems: MOST_IMPORTED,
        description: 'What follows from what.',
        items: {
          type: 'object',
          properties: { from: VALUE, to: VALUE, ...INFLUENCE },
          required: ['from', 'to', 'effect'],
        },
      },
    },
    [],
    (before, args) => {
      const doc = copyOf(before);
      const refused: string[] = [];
      let taken = 0;
      const each = (list: string, take: (entry: Args) => void): void => {
        const given = args[list];
        if (given === undefined || given === null || (Array.isArray(given) && !given.length)) {
          return;
        }
        try {
          const done = importEach(args, list, take);
          taken += done.taken;
          refused.push(...done.refused.map(one => `${list} ${one}`));
        } catch (error) {
          refused.push(`${list}: ${error instanceof Error ? error.message : String(error)}`);
        }
      };
      const fresh = (list: ReadonlyArray<{ name: string }>, name: string): string => {
        if (list.some(one => one.name.toLowerCase() === name.toLowerCase())) {
          throw new Error(`"${name}" is there already`);
        }
        return name;
      };
      each('values', entry => {
        const name = fresh(doc.values, textArg(entry, 'name'));
        const [at, decided] = [percentArg(entry, 'at'), flagArg(entry, 'decided')];
        const [low, high] = [textArg(entry, 'low', true), textArg(entry, 'high', true)];
        const value = nth(doc.values, made(addValue(doc, name)));
        Object.assign(value, low && { low }, high && { high }, at !== undefined && { at }, decided && { decided });
      });
      each('parties', entry => {
        const need = flagArg(entry, 'need') ?? false;
        addParty(doc, need, fresh(doc.parties, textArg(entry, 'name')));
      });
      each('wishes', entry => {
        wishes(doc, partyAt(doc, textArg(entry, 'party')), valueAt(doc, textArg(entry, 'value')), entry);
      });
      each('influences', entry => {
        influences(doc, valueAt(doc, textArg(entry, 'from')), valueAt(doc, textArg(entry, 'to')), entry);
      });
      if (!taken) {
        throw new Error(`Nothing was imported. ${refusedSaid(refused)}`.trim());
      }
      return {
        document: doc,
        said: [`Imported ${taken} of the parts given.`, leftOut(doc), refusedSaid(refused)].filter(Boolean).join(' '),
        label: `Import ${taken} part${taken === 1 ? '' : 's'}`,
      };
    },
  ),
];

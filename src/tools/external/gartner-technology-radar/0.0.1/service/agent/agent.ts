/* What a technology radar offers the agent a person set (src/core/platform/service/agent.ts): its trends along the curve,
   each with its phase and how long it has to go, and the functions that add, change and take away trends, as a person
   does them on the canvas and in the Properties. A trend is named by its name, or by its id where Link gave it one.
   Nothing here reads a disk. */
import type { AgentForm, AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  agentFunction as fn,
  copyOf,
  importEach,
  MOST_IMPORTED,
  namedIn,
  numberArg,
  refusedSaid,
  textArg,
  withMeta,
} from '../../../../../../core/platform/service/agent-kit';
import { addTrend, PHASES, phaseOf, PLATEAUS, removeTrend } from '../../format/operations';
import { form } from '../../disk/disk';
import type { HypeCycleDocument, HypeTrend, Plateau } from '../../document';
import { meta } from './meta';
import { nth } from '../../../../../../core/platform/present';

type Doc = HypeCycleDocument;
type Args = Readonly<Record<string, unknown>>;

const TREND = { type: 'string', description: 'The trend, by its name or its id.' } as const;
const AT = {
  type: 'number',
  minimum: 0,
  maximum: 100,
  description: `How far along the curve it is, from 0 to 100: ${PHASES.map(([name, to]) => `${name.toLowerCase()} up to ${to}`).join(', ')}.`,
} as const;
const PLATEAU = {
  type: 'string',
  enum: PLATEAUS.map(([plateau]) => plateau),
  description: 'How long it has to go to the plateau of productivity.',
} as const;
const NOTE = { type: 'string', description: 'A note on it; "" for none.' } as const;
const LINK = {
  type: 'string',
  description: 'The id of the item it leads to, as list_items gives it; "" for none.',
} as const;

const placeOf = (doc: Doc, named: string): number =>
  namedIn(
    doc.trends,
    named,
    'trend',
    one => one.id,
    one => one.name,
  );
/* refuses a name another trend has: two of one name cannot be told apart */
function free(doc: Doc, name: string, own = -1): void {
  if (doc.trends.some((one, at) => at !== own && one.name.toLowerCase() === name.toLowerCase())) {
    throw new Error(`A trend is called "${name}" already.`);
  }
}
/* sets what is given of a trend; what is not given stays */
function set(trend: HypeTrend, args: Args): void {
  trend.at = numberArg(args, 'at', true) ?? trend.at;
  if (typeof args.plateau === 'string') {
    trend.plateau = args.plateau as Plateau;
  }
  if (typeof args.note === 'string') {
    trend.note = args.note.trim() || undefined;
  }
  if (typeof args.link === 'string') {
    trend.link = args.link.trim() || undefined;
  }
}

/* What the agent is told of the document: its trends along the curve. */
export function describe(doc: Doc): string {
  return [
    `Trends (${doc.trends.length}), along the curve:`,
    ...[...doc.trends]
      .sort((a, b) => a.at - b.at)
      .map(one =>
        [
          `- "${one.name}"${one.id ? ` (id ${one.id})` : ''}: at ${one.at}, ${phaseOf(one.at)}; plateau: ${one.plateau}`,
          one.note ? `; note: ${one.note}` : '',
          one.link ? `; leads to item ${one.link}` : '',
        ].join(''),
      ),
  ].join('\n');
}

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'add_trends',
    'Adds trends to the radar, each at its place along the curve.',
    {
      trends: {
        type: 'array',
        minItems: 1,
        maxItems: MOST_IMPORTED,
        items: {
          type: 'object',
          properties: {
            name: { type: 'string', description: 'Its name, which no other trend has.' },
            at: AT,
            plateau: PLATEAU,
            note: NOTE,
            link: LINK,
          },
          required: ['name', 'at', 'plateau'],
        },
        description: 'The trends.',
      },
    },
    ['trends'],
    (before, args) => {
      const doc = copyOf(before);
      const { taken, refused } = importEach(args, 'trends', given => {
        const name = textArg(given, 'name');
        free(doc, name);
        const made: HypeTrend = { name, at: 0, plateau: '5 to 10 years' };
        set(made, given);
        addTrend(doc, made);
      });
      return {
        document: doc,
        said: [`Added ${taken} trend${taken === 1 ? '' : 's'}.`, refusedSaid(refused)].filter(Boolean).join(' '),
        label: taken === 1 ? 'Add trend' : `Add ${taken} trends`,
      };
    },
  ),
  fn(
    'change_trend',
    'Changes the name, the place along the curve or the rest of a trend; what is not given stays.',
    {
      trend: TREND,
      name: { type: 'string', description: 'What it is called from now on.' },
      at: AT,
      plateau: PLATEAU,
      note: NOTE,
      link: LINK,
    },
    ['trend'],
    (before, args) => {
      const doc = copyOf(before);
      const at = placeOf(doc, textArg(args, 'trend'));
      const trend = nth(doc.trends, at);
      const name = textArg(args, 'name', true);
      if (name) {
        free(doc, name, at);
        trend.name = name;
      }
      set(trend, args);
      return { document: doc, said: `Changed "${trend.name}": ${phaseOf(trend.at)}.`, label: `Change ${trend.name}` };
    },
  ),
  fn('remove_trend', 'Takes a trend off the radar.', { trend: TREND }, ['trend'], (before, args) => {
    const doc = copyOf(before);
    const at = placeOf(doc, textArg(args, 'trend'));
    const gone = nth(doc.trends, at);
    removeTrend(doc, at);
    return { document: doc, said: `Removed "${gone.name}".`, label: `Remove ${gone.name}` };
  }),
];

export const agent: AgentForm<Doc> = {
  name: 'technology_radar',
  about:
    'A technology radar places trends on the curve of a hype cycle by how far along it they are (at, from 0 to 100), and says how long each has to go to the plateau of productivity.',
  read: source => {
    const doc: unknown = source.trim() ? form.text.read(source) : { trends: [] };
    if (typeof doc !== 'object' || doc === null || !Array.isArray((doc as Doc).trends)) {
      throw new Error('A technology radar has trends.');
    }
    return doc as Doc;
  },
  write: form.text.write,
  describe,
  functions: withMeta(functions, meta),
};

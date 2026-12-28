/* What a Gartner hype cycle graph offers the agent a person set (src/core/platform/service/agent.ts): its trends over the
   months with their phases, its triggers, and what influences what, and the functions that add, change and take away
   each, as a person does them on the canvas and in the Properties. A trend and a trigger are named by their names, or
   by their ids where Link gave them one. Nothing here reads a disk. */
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
  textsArg,
  withMeta,
} from '../../../../../../core/platform/service/agent-kit';
import { isMonth, monthOf } from '../../client/months';
import { without } from '../../client/operations';
import { form } from '../../disk/disk';
import type { HypeGraphDocument, HypeGraphInfluence, HypeGraphTrend, HypeGraphTrigger } from '../../document';
import { meta } from './meta';
import { leading, nth } from '../../../../../../core/platform/present';

type Doc = HypeGraphDocument;
type Args = Readonly<Record<string, unknown>>;

const TREND = { type: 'string', description: 'The trend, by its name or its id.' } as const;
const TRIGGER = { type: 'string', description: 'The trigger, by its name or its id.' } as const;
const ROW = {
  type: 'integer',
  minimum: 0,
  description: 'The row it is drawn in, from 0 at the top; a new last row where none.',
} as const;
const LINK = {
  type: 'string',
  description: 'The id of the item it leads to, as list_items gives it; "" for none.',
} as const;
const NAME = { type: 'string', description: 'Its name, which no other of the graph has.' } as const;
const RENAMED = { type: 'string', description: 'What it is called from now on.' } as const;
const TREND_KEYS = {
  start: { type: 'string', description: 'The month it starts at its peak, as 2027-03.' },
  stop: { type: 'string', description: 'The last month it is drawn, as 2033-02.' },
  row: ROW,
  phases: {
    type: 'integer',
    minimum: 1,
    maximum: 4,
    description: 'How many phases it shows from the peak on: 1 peak, 2 trough, 3 slope, 4 plateau; 4 where none.',
  },
  peakEnd: { type: 'string', description: 'The month its peak ends; "" for phases of equal length.' },
  troughEnd: { type: 'string', description: 'The month its trough ends; "" for phases of equal length.' },
  slopeEnd: { type: 'string', description: 'The month its slope ends; "" for phases of equal length.' },
  tags: { type: 'array', items: { type: 'string' }, description: 'Its tags, by which the graph is filtered.' },
  description: { type: 'string', description: 'What it is about; "" for none.' },
  link: LINK,
} as const;
const TRIGGER_KEYS = {
  at: { type: 'string', description: 'The month it happened, as 2026-11.' },
  row: ROW,
  link: LINK,
} as const;
/* the months of a trend that may be taken away */
const ENDS = ['peakEnd', 'troughEnd', 'slopeEnd'] as const;

const trendOf = (doc: Doc, named: string): number =>
  namedIn(
    doc.trends,
    named,
    'trend',
    one => one.id,
    one => one.name,
  );
const triggerOf = (doc: Doc, named: string): number =>
  namedIn(
    doc.triggers,
    named,
    'trigger',
    one => one.id,
    one => one.name,
  );
/* refuses a name another trend or trigger has: two of one name cannot be told apart */
function free(doc: Doc, name: string, own?: HypeGraphTrend | HypeGraphTrigger): void {
  if ([...doc.trends, ...doc.triggers].some(one => one !== own && one.name.toLowerCase() === name.toLowerCase())) {
    throw new Error(`A trend or trigger is called "${name}" already.`);
  }
}
/* a month, where one is given */
function monthArg(args: Args, name: string): string | undefined {
  const value = textArg(args, name, true);
  if (value && !isMonth(value)) {
    throw new Error(`${name} is a month as 2027-03, not "${value}".`);
  }
  return value || undefined;
}
const lastRow = (doc: Doc): number => Math.max(-1, ...[...doc.trends, ...doc.triggers].map(one => one.row)) + 1;

/* sets what is given of a trend; what is not given stays */
function setTrend(trend: HypeGraphTrend, args: Args): void {
  trend.start = monthArg(args, 'start') ?? trend.start;
  trend.stop = monthArg(args, 'stop') ?? trend.stop;
  if (monthOf(trend.stop) < monthOf(trend.start)) {
    throw new Error(`It stops (${trend.stop}) before it starts (${trend.start}).`);
  }
  trend.row = numberArg(args, 'row', true) ?? trend.row;
  trend.phases = numberArg(args, 'phases', true) ?? trend.phases;
  for (const end of ENDS) {
    if (typeof args[end] === 'string') {
      trend[end] = monthArg(args, end);
    }
  }
  if (args.tags !== undefined) {
    const tags = [...new Set(textsArg(args, 'tags').filter(Boolean))];
    trend.tags = tags.length ? tags : undefined;
  }
  if (typeof args.description === 'string') {
    trend.description = args.description.trim() || undefined;
  }
  if (typeof args.link === 'string') {
    trend.link = args.link.trim() || undefined;
  }
}
/* sets what is given of a trigger; what is not given stays */
function setTrigger(trigger: HypeGraphTrigger, args: Args): void {
  trigger.at = monthArg(args, 'at') ?? trigger.at;
  trigger.row = numberArg(args, 'row', true) ?? trigger.row;
  if (typeof args.link === 'string') {
    trigger.link = args.link.trim() || undefined;
  }
}
/* an influence as asked: from a trend or a trigger, by its name, to a trend */
function influenceOf(doc: Doc, args: Args): HypeGraphInfluence {
  const [from, to] = [textArg(args, 'from'), trendOf(doc, textArg(args, 'to'))];
  const lower = from.toLowerCase();
  const trigger = doc.triggers.findIndex(one => one.id === from || one.name.toLowerCase() === lower);
  if (trigger >= 0) {
    return { trigger, to };
  }
  const trend = trendOf(doc, from);
  if (trend === to) {
    throw new Error('A trend does not influence itself.');
  }
  return { trend, to };
}
const isSame = (a: HypeGraphInfluence, b: HypeGraphInfluence): boolean =>
  a.to === b.to && a.trend === b.trend && a.trigger === b.trigger;
function influence(doc: Doc, args: Args): void {
  const made = influenceOf(doc, args);
  if (doc.influences.some(one => isSame(one, made))) {
    throw new Error('That influence is there already.');
  }
  doc.influences.push(made);
}

/* What the agent is told of the document: its trends, its triggers and its influences. */
export function describe(doc: Doc): string {
  const nameOf = (one: HypeGraphInfluence): string =>
    (one.trend === undefined ? doc.triggers[one.trigger ?? -1]?.name : doc.trends[one.trend]?.name) ?? '?';
  const idOf = (one: { id?: string }): string => (one.id ? ` (id ${one.id})` : '');
  return [
    `Trends (${doc.trends.length}):`,
    ...doc.trends.map(one =>
      [
        `- "${one.name}"${idOf(one)}: ${one.start} to ${one.stop}, row ${one.row}, ${one.phases} phases`,
        ...ENDS.map(end => (one[end] ? `, ${end} ${one[end]}` : '')),
        one.tags?.length ? `; tags: ${one.tags.join(', ')}` : '',
        one.description ? `; ${one.description}` : '',
        one.link ? `; leads to item ${one.link}` : '',
      ].join(''),
    ),
    `Triggers (${doc.triggers.length}):`,
    ...doc.triggers.map(
      one => `- "${one.name}"${idOf(one)}: ${one.at}, row ${one.row}${one.link ? `; leads to item ${one.link}` : ''}`,
    ),
    `Influences (${doc.influences.length}):`,
    ...doc.influences.map(one => `- "${nameOf(one)}" influences "${doc.trends[one.to]?.name ?? '?'}"`),
  ].join('\n');
}

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'add_trends',
    'Adds trends to the graph, each a bar over the months it goes through its phases.',
    {
      trends: {
        type: 'array',
        minItems: 1,
        maxItems: MOST_IMPORTED,
        items: { type: 'object', properties: { name: NAME, ...TREND_KEYS }, required: ['name', 'start', 'stop'] },
        description: 'The trends.',
      },
    },
    ['trends'],
    (before, args) => {
      const doc = copyOf(before);
      const { taken, refused } = importEach(args, 'trends', given => {
        const name = textArg(given, 'name');
        free(doc, name);
        const made: HypeGraphTrend = { name, start: '', stop: '', row: lastRow(doc), phases: 4 };
        setTrend(made, given);
        doc.trends.push(made);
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
    'Changes the name, the months, the phases or the rest of a trend; what is not given stays.',
    { trend: TREND, name: RENAMED, ...TREND_KEYS },
    ['trend'],
    (before, args) => {
      const doc = copyOf(before);
      const trend = nth(doc.trends, trendOf(doc, textArg(args, 'trend')));
      const name = textArg(args, 'name', true);
      if (name) {
        free(doc, name, trend);
        trend.name = name;
      }
      setTrend(trend, args);
      return { document: doc, said: `Changed "${trend.name}".`, label: `Change ${trend.name}` };
    },
  ),
  fn(
    'remove_trend',
    'Takes a trend off the graph, with the influences from and to it.',
    { trend: TREND },
    ['trend'],
    (before, args) => {
      const doc = copyOf(before);
      const at = trendOf(doc, textArg(args, 'trend'));
      const [gone] = leading(doc.trends.splice(at, 1), 1);
      doc.influences = without(doc.influences, 'trend', at);
      return { document: doc, said: `Removed "${gone.name}".`, label: `Remove ${gone.name}` };
    },
  ),
  fn(
    'add_trigger',
    'Adds a trigger: a moment that set something off.',
    { name: NAME, ...TRIGGER_KEYS },
    ['name', 'at'],
    (before, args) => {
      const doc = copyOf(before);
      const name = textArg(args, 'name');
      free(doc, name);
      const made: HypeGraphTrigger = { name, at: '', row: lastRow(doc) };
      setTrigger(made, args);
      doc.triggers.push(made);
      return { document: doc, said: `Added "${name}".`, label: `Add ${name}` };
    },
  ),
  fn(
    'change_trigger',
    'Changes the name, the month or the row of a trigger; what is not given stays.',
    { trigger: TRIGGER, name: RENAMED, ...TRIGGER_KEYS },
    ['trigger'],
    (before, args) => {
      const doc = copyOf(before);
      const trigger = nth(doc.triggers, triggerOf(doc, textArg(args, 'trigger')));
      const name = textArg(args, 'name', true);
      if (name) {
        free(doc, name, trigger);
        trigger.name = name;
      }
      setTrigger(trigger, args);
      return { document: doc, said: `Changed "${trigger.name}".`, label: `Change ${trigger.name}` };
    },
  ),
  fn(
    'remove_trigger',
    'Takes a trigger off the graph, with its influences.',
    { trigger: TRIGGER },
    ['trigger'],
    (before, args) => {
      const doc = copyOf(before);
      const at = triggerOf(doc, textArg(args, 'trigger'));
      const [gone] = leading(doc.triggers.splice(at, 1), 1);
      doc.influences = without(doc.influences, 'trigger', at);
      return { document: doc, said: `Removed "${gone.name}".`, label: `Remove ${gone.name}` };
    },
  ),
  fn(
    'add_influences',
    'Says what influences what: each from a trend or a trigger to a trend.',
    {
      influences: {
        type: 'array',
        minItems: 1,
        maxItems: MOST_IMPORTED,
        items: {
          type: 'object',
          properties: {
            from: { type: 'string', description: 'The trend or the trigger it comes from, by its name or its id.' },
            to: TREND,
          },
          required: ['from', 'to'],
        },
        description: 'The influences.',
      },
    },
    ['influences'],
    (before, args) => {
      const doc = copyOf(before);
      const { taken, refused } = importEach(args, 'influences', given => {
        influence(doc, given);
      });
      return {
        document: doc,
        said: [`Added ${taken} influence${taken === 1 ? '' : 's'}.`, refusedSaid(refused)].filter(Boolean).join(' '),
        label: taken === 1 ? 'Add influence' : `Add ${taken} influences`,
      };
    },
  ),
  fn(
    'remove_influence',
    'Takes away that a trend or a trigger influences a trend.',
    {
      from: { type: 'string', description: 'The trend or the trigger it comes from, by its name or its id.' },
      to: TREND,
    },
    ['from', 'to'],
    (before, args) => {
      const doc = copyOf(before);
      const gone = influenceOf(doc, args);
      const left = doc.influences.filter(one => !isSame(one, gone));
      if (left.length === doc.influences.length) {
        throw new Error('There is no such influence.');
      }
      doc.influences = left;
      return { document: doc, said: 'Removed the influence.', label: 'Remove influence' };
    },
  ),
];

export const agent: AgentForm<Doc> = {
  name: 'hype_cycle_graph',
  about:
    'A hype cycle graph draws each trend as a bar over the months it goes through the phases after its peak (peak, trough, slope, plateau), each in a row of its own; a trigger is a moment that set something off, and an influence leads from a trend or a trigger to a trend. A month is written as 2027-03.',
  read: source => {
    const doc = (source.trim() ? form.text.read(source) : {}) as Partial<Doc> | null;
    if (typeof doc !== 'object' || doc === null) {
      throw new Error('A hype cycle graph has trends, triggers and influences.');
    }
    return { ...doc, trends: doc.trends ?? [], triggers: doc.triggers ?? [], influences: doc.influences ?? [] };
  },
  write: form.text.write,
  describe,
  functions: withMeta(functions, meta),
};

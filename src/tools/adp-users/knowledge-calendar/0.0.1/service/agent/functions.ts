/* What the agent can do with a calendar. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  MOST_IMPORTED,
  agentFunction,
  copyOf,
  importEach,
  numberArg,
  refusedSaid,
  textArg,
} from '../../../../../../core/platform/service/agent-kit';
import { nonEmpty, nth } from '../../../../../../core/platform/present';
import { dayText } from '../../disk/days';
import { byStart, nextOf, occurrencesOf } from '../../format/occurrences';
import { addEntry, detach, entryOf, removeEntries, skipDay } from '../../format/operations';
import { matches } from '../../format/search';
import { type Args, type Doc, entryNamed, entrySaid, timeSaid, whenSaid } from './describe';
import {
  ABOUT,
  DAY_OF,
  ENTRY,
  applied,
  checked,
  dayArg,
  givenOf,
  momentArg,
  moved,
  newSpan,
  spanArg,
} from './arguments';
import { endAfter } from '../../disk/file';

const MOST_FOUND = 200;

/* adds an entry of what was given, and answers its id */
function made(doc: Doc, args: Args): string {
  const [span, given] = [newSpan(args), givenOf(args)];
  if (!given.said.some(([field]) => field === 'title')) {
    throw new Error('title is a text that is not empty.');
  }
  const trial = structuredClone({ ...doc, entries: [] });
  const id = addEntry(trial, span);
  applied(trial, id, given);
  const entry = nth(trial.entries, 0);
  checked(entry);
  doc.entries.push(entry);
  return id;
}

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
  agentFunction<Doc>(
    'find_entries',
    `Finds entries by the days they are on, the words of their title and description, or a tag. With from or to it lists every time an entry is there between those days, in their order, recurring ones each time; without them it lists the entries. ${MOST_FOUND} at most.`,
    {
      from: DAY_OF('The first day'),
      to: DAY_OF('The last day; four weeks after from where it is not given'),
      words: { type: 'string', description: 'Words that all have to be in the title, the description or the tags.' },
      tag: { type: 'string', description: 'A tag the entry has to have.' },
      limit: {
        type: 'integer',
        minimum: 1,
        maximum: MOST_FOUND,
        description: 'How many are listed at most; 50 where it is not given.',
      },
    },
    [],
    (doc, args) => {
      const [words, tag] = [textArg(args, 'words', true), textArg(args, 'tag', true).replace(/^#/, '').toLowerCase()];
      const limit = Math.min(MOST_FOUND, Math.max(1, numberArg(args, 'limit', true) ?? 50));
      const [first, last] = [dayArg(args, 'from'), dayArg(args, 'to')];
      const found = doc.entries.filter(
        entry => matches(entry, words) && (!tag || entry.tags?.some(one => one.toLowerCase() === tag)),
      );
      if (first === undefined && last === undefined) {
        const lines = found.slice(0, limit).map(entry => entrySaid(entry, 1000));
        return {
          said: [`${found.length} entries${found.length > limit ? `, the first ${limit} are` : ''}:`, ...lines].join(
            '\n',
          ),
        };
      }
      const from = first ?? (last ?? 0) - 27;
      const to = last ?? from + 27;
      if (to < from) {
        throw new Error('to is a day after from.');
      }
      const times = found.flatMap(entry => occurrencesOf(entry, from, to + 1, limit + 1)).sort(byStart);
      const lines = times
        .slice(0, limit)
        .map(
          one => `- ${timeSaid(one)}: "${one.entry.title}" (id ${one.entry.id})${one.entry.repeats ? ', recurs' : ''}`,
        );
      return {
        said: [
          `${times.length > limit ? `The first ${limit}` : times.length} from ${dayText(from)} to ${dayText(to)}:`,
          ...lines,
        ].join('\n'),
      };
    },
  ),
  agentFunction<Doc>(
    'add_entry',
    'Adds an entry. Entries may overlap. Times are local to the place the calendar is about.',
    { ...ABOUT },
    ['title', 'start'],
    (before, args) => {
      const doc = copyOf(before);
      const id = made(doc, args);
      const entry = entryNamed(doc, id);
      return {
        document: doc,
        said: `Added "${entry.title}" (id ${id}): ${whenSaid(entry)}.`,
        label: `Add ${entry.title}`,
      };
    },
  ),
  agentFunction<Doc>(
    'change_entry',
    'Changes an entry, every time it recurs. What is not given stays as it is; with start alone it is moved and stays as long as it was, and the weekdays it recurs on move along.',
    { entry: ENTRY, ...ABOUT },
    ['entry'],
    (before, args) => {
      const doc = copyOf(before);
      const entry = entryNamed(doc, textArg(args, 'entry'));
      const was = entry.title;
      const given = givenOf(args);
      const went = moved(doc, entry, args);
      if (!went && !given.said.length && !given.tags) {
        throw new Error('Say what to change: title, start, end, repeats, description, colour, icon or tags.');
      }
      applied(doc, entry.id, given);
      checked(entry);
      return { document: doc, said: `Changed "${was}". It is now:\n${entrySaid(entry)}`, label: `Change ${was}` };
    },
  ),
  agentFunction<Doc>(
    'skip_occurrence',
    'Leaves out one time of an entry that recurs, by the day it is on; with move_to that one time becomes an entry of its own, at another time.',
    {
      entry: ENTRY,
      day: DAY_OF('The day that time starts on'),
      move_to: { type: 'string', description: 'When it is instead, as 2027-01-04 or 2027-01-04 09:00.' },
    },
    ['entry', 'day'],
    (before, args) => {
      const doc = copyOf(before);
      const entry = entryNamed(doc, textArg(args, 'entry'));
      const day = dayArg(args, 'day') ?? 0;
      if (!entry.repeats) {
        throw new Error(`"${entry.title}" does not recur: change or remove it instead.`);
      }
      const one = occurrencesOf(entry, day, day + 1).find(time => time.day === day);
      if (!one) {
        const next = nextOf(entry, day);
        throw new Error(
          `"${entry.title}" does not start on ${dayText(day)}${next ? `; the nearest is ${timeSaid(next)}` : ''}.`,
        );
      }
      const to = momentArg(args, 'move_to');
      if (!to) {
        skipDay(doc, entry.id, day);
        return { document: doc, said: `"${entry.title}" skips ${dayText(day)}.`, label: `Skip ${entry.title}` };
      }
      const single = spanArg(to, endAfter(to));
      const span = single.entire === one.entire ? { ...single, end: single.start + (one.end - one.start) } : single;
      const id = detach(doc, entry.id, day, span);
      const now = entryOf(doc, id);
      return {
        document: doc,
        said: `Moved "${entry.title}" of ${dayText(day)} to ${now ? whenSaid(now) : to}, as an entry of its own (id ${id}).`,
        label: `Move ${entry.title}`,
      };
    },
  ),
  agentFunction<Doc>(
    'import_entries',
    `Imports many entries at once, as one change. One that is wrong is refused alone, with its place in the list and why; the others are imported. ${MOST_IMPORTED} at most.`,
    {
      entries: {
        type: 'array',
        minItems: 1,
        maxItems: MOST_IMPORTED,
        description: 'The entries.',
        items: { type: 'object', properties: { ...ABOUT }, required: ['title', 'start'] },
      },
    },
    ['entries'],
    (before, args) => {
      const doc = copyOf(before);
      const { taken, refused } = importEach(args, 'entries', entry => void made(doc, entry));
      return {
        document: doc,
        said: `Imported ${taken} ${taken === 1 ? 'entry' : 'entries'}. ${refusedSaid(refused)}`.trim(),
        label: `Import ${taken} ${taken === 1 ? 'entry' : 'entries'}`,
      };
    },
  ),
  agentFunction<Doc>(
    'set_details',
    'Sets the title and the description of the calendar as a whole, in the header of its file. What is not given stays as it is.',
    {
      title: { type: 'string', description: 'What the calendar is called.' },
      description: { type: 'string', description: 'What it is about.' },
    },
    [],
    (before, args) => {
      const doc = copyOf(before);
      const given = (['title', 'description'] as const).flatMap(name => {
        const value = nonEmpty(textArg(args, name, true));
        return value ? [[name, value] as const] : [];
      });
      if (!given.length) {
        throw new Error('Say what to set: title or description.');
      }
      Object.assign(doc.header, Object.fromEntries(given));
      return {
        document: doc,
        said: `Set the ${given.map(([name]) => name).join(' and ')} of the calendar.`,
        label: 'Set the details of the calendar',
      };
    },
  ),
  agentFunction<Doc>(
    'remove_entry',
    'Takes an entry away, with every time it recurs. To leave out one time alone, use skip_occurrence.',
    { entry: ENTRY },
    ['entry'],
    (before, args) => {
      const doc = copyOf(before);
      const entry = entryNamed(doc, textArg(args, 'entry'));
      removeEntries(doc, [entry.id]);
      return { document: doc, said: `Took "${entry.title}" away.`, label: `Remove ${entry.title}` };
    },
  ),
];

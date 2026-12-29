/* What the functions of a calendar for the agent take, and an entry made of what they were given: each value is checked
   before anything changes, and a mistake is said in words. */
import { textArg, textsArg } from '../../../../../../core/platform/service/agent-kit';
import type { AgentParameter } from '../../../../../../core/platform/service/agent';
import { COLOURS, isColour } from '../../format/colours';
import type { CalendarEntry } from '../../document';
import { DAY, dayText, momentText, readDay, readMoment } from '../../disk/days';
import { ICONS } from '../../format/icons';
import { endAfter } from '../../disk/file';
import { type Span, ruleOf, spanOf } from '../../format/occurrences';
import { type Said, putEntry, setSaid, setTags } from '../../format/operations';
import { readRule, ruleText } from '../../format/repeats';
import type { Args, Doc } from './describe';

const MOMENT = 'as 2027-01-04 for entire days or 2027-01-04 09:00 for a time';
export const ENTRY = { type: 'string', description: 'The entry, by its id or its title.' } as const;
export const DAY_OF = (what: string): AgentParameter => ({ type: 'string', description: `${what}, as 2027-01-04.` });
export const ABOUT = {
  title: { type: 'string', description: 'What the entry is called: a few words.' },
  start: { type: 'string', description: `When it starts, ${MOMENT}.` },
  end: {
    type: 'string',
    description: `When it ends, ${MOMENT}, in the same form as start; of entire days the last of them. An hour after its start, or the day itself, where it is not given.`,
  },
  repeats: {
    type: 'string',
    description:
      'How it recurs: daily, weekly, monthly or yearly, or every N days, weeks, months or years; then, for weeks, "on Monday, Wednesday", or, for months, "on the last Friday"; then "until 2027-03-01" or "for 10 times". An empty text makes it recur no more.',
  },
  description: { type: 'string', description: 'What it is about, in Markdown. An empty text takes it away.' },
  colour: { type: 'string', enum: ['', ...COLOURS], description: 'Its colour; an empty text for none.' },
  icon: {
    type: 'string',
    enum: ['', ...ICONS.map(([name]) => name)],
    description: 'Its icon; an empty text for none.',
  },
  tags: { type: 'array', items: { type: 'string' }, description: 'All of its tags, each a word or a few.' },
} as const satisfies Readonly<Record<string, AgentParameter>>;

/** A day that was given; undefined where it was not. */
export function dayArg(args: Args, name: string): number | undefined {
  const given = textArg(args, name, true);
  const day = given ? readDay(given) : undefined;
  if (given && day === undefined) {
    throw new Error(`${name} is a day, as 2027-01-04.`);
  }
  return day;
}
/** A day, or a day and a time, that was given; undefined where it was not. */
export function momentArg(args: Args, name: string): string | undefined {
  const given = textArg(args, name, true);
  if (!given) {
    return undefined;
  }
  const read = readMoment(given);
  if (!read) {
    throw new Error(`${name} is a day, as 2027-01-04, or a day and a time, as 2027-01-04 09:00.`);
  }
  return read.minute === undefined ? dayText(read.day) : momentText(read.day * DAY + read.minute);
}
/* the stretch from a start to an end */
export function spanArg(start: string, end: string): Span {
  const span = spanOf({ start, end });
  if (!span) {
    throw new Error(
      start.length === end.length
        ? `It ends (${end}) before it starts (${start}).`
        : 'Give both start and end a time, or neither for entire days.',
    );
  }
  return span;
}

/* a text that may be '' to take something away; undefined where it was not given */
const cleared = (args: Args, name: string): string | undefined =>
  args[name] === undefined || args[name] === null ? undefined : textArg(args, name, true);

const FIELDS: ReadonlyArray<readonly [arg: string, field: Said]> = [
  ['title', 'title'],
  ['repeats', 'repeats'],
  ['description', 'text'],
  ['colour', 'colour'],
  ['icon', 'icon'],
];
function valueOf(args: Args, arg: string): string | undefined {
  const value = cleared(args, arg);
  if (!value) {
    if (arg === 'title' && value === '') {
      throw new Error('title is a text that is not empty.');
    }
    return value;
  }
  if (arg === 'colour' && !isColour(value)) {
    throw new Error(`colour is one of ${COLOURS.join(', ')}.`);
  }
  if (arg === 'icon' && !ICONS.some(([name]) => name === value)) {
    throw new Error(`icon is one of ${ICONS.map(([name]) => name).join(', ')}.`);
  }
  if (arg !== 'repeats') {
    return value;
  }
  const rule = readRule(value);
  if (!rule) {
    throw new Error(
      `repeats "${value}" is not understood: say it as "weekly on Monday until 2027-03-01", "every 2 weeks", "monthly on the last Friday" or "yearly for 5 times".`,
    );
  }
  return ruleText(rule);
}

/** What was given of an entry, checked; what is taken of it (applied) then cannot be refused halfway. */
export interface Given {
  readonly said: ReadonlyArray<readonly [Said, string]>;
  readonly tags: readonly string[] | undefined;
}
export const givenOf = (args: Args): Given => ({
  said: FIELDS.flatMap(([arg, field]) => {
    const value = valueOf(args, arg);
    return value === undefined ? [] : [[field, value] as const];
  }),
  tags: args.tags === undefined || args.tags === null ? undefined : textsArg(args, 'tags'),
});
/** Gives an entry what was said of it. */
export function applied(doc: Doc, id: string, { said, tags }: Given): void {
  for (const [field, value] of said) {
    setSaid(doc, id, field, value);
  }
  if (tags) {
    setTags(doc, id, tags);
  }
}

/** When a new entry is, by what was given. */
export function newSpan(args: Args): Span {
  const start = momentArg(args, 'start');
  if (!start) {
    throw new Error('start says when it starts.');
  }
  return spanArg(start, momentArg(args, 'end') ?? endAfter(start));
}
/** Puts an entry at the time that was given; one of which only the start is given stays as long as it was. */
export function moved(doc: Doc, entry: CalendarEntry, args: Args): boolean {
  const [start, end] = [momentArg(args, 'start'), momentArg(args, 'end')];
  if (!start && !end) {
    return false;
  }
  const was = spanOf(entry);
  let to: Span;
  if (start && !end) {
    const single = spanArg(start, endAfter(start));
    to = was?.entire === single.entire ? { ...single, end: single.start + (was.end - was.start) } : single;
  } else {
    to = spanArg(start ?? entry.start, end ?? entry.end);
  }
  putEntry(doc, entry.id, to);
  return true;
}
/** Refuses an entry whose rule fits no day at all. */
export function checked(entry: CalendarEntry): void {
  const [rule, span] = [ruleOf(entry), spanOf(entry)];
  if (rule?.until !== undefined && span && rule.until < Math.floor(span.start / DAY)) {
    throw new Error(`"${entry.title}" would stop recurring before it starts.`);
  }
}

/* What the agent is told of a calendar, and how it names what is in it. */
import type { CalendarDocument } from '../../document';
import { asText } from '../../../../../../core/platform/texts/as-text';
import { namedIn } from '../../../../../../core/platform/service/agent-kit';
import { nth } from '../../../../../../core/platform/present';
import { findingsOf } from '../../format/findings';
import { DAY, WEEKDAYS, dayText, timeText, weekdayOf } from '../../disk/days';
import type { CalendarEntry } from '../../document';
import type { Occurrence } from '../../format/occurrences';

export type Doc = CalendarDocument;
export type Args = Readonly<Record<string, unknown>>;

/** The entry that is named, by its id or its title. */
export const entryNamed = (doc: Doc, named: string): CalendarEntry =>
  nth(
    doc.entries,
    namedIn(
      doc.entries,
      named,
      'entry',
      one => one.id,
      one => one.title,
      'entries',
    ),
  );

/** When an entry is, as it says it. */
export const whenSaid = ({ start, end, repeats }: CalendarEntry): string =>
  `${start}${end === start ? '' : ` to ${end}`}${repeats ? `, ${repeats}` : ''}`;
/** One time an entry is there. */
export function timeSaid({ start, end, entire }: Occurrence): string {
  const [first, last] = [Math.floor(start / DAY), Math.floor((end - (entire ? 1 : 0)) / DAY)];
  const weekday = (WEEKDAYS[weekdayOf(first)] ?? '').slice(0, 3);
  if (entire) {
    return `${weekday} ${dayText(first)}${last === first ? '' : ` to ${dayText(last)}`}, entire day`;
  }
  return `${weekday} ${dayText(first)} ${timeText(start % DAY)} to ${last === first ? '' : `${dayText(last)} `}${timeText(end % DAY)}`;
}

/* a line on an entry: its description is as long as it is said to be at most */
export function entrySaid(entry: CalendarEntry, most = 200): string {
  const { id, title, skips, colour, icon, tags, link, text } = entry;
  const more = [
    skips?.length ? `skips ${skips.join(', ')}` : '',
    tags?.length ? `tags ${tags.join(', ')}` : '',
    colour ? `colour ${colour}` : '',
    icon ? `icon ${icon}` : '',
    link ? `leads to ${link}` : '',
    text ? `description: ${text.length > most ? `${text.slice(0, most)}…` : text}` : '',
  ].filter(Boolean);
  return `- "${title}" (id ${id}): ${whenSaid(entry)}${more.length ? `; ${more.join('; ')}` : ''}`;
}

const MOST_SAID = 150;

/** The calendar in words. */
export function describe(doc: Doc): string {
  const findings = findingsOf(doc).map(finding => `- ${finding.message}`);
  const left = doc.entries.length - MOST_SAID;
  return [
    `Calendar "${asText(doc.header.title)}"${doc.header.description ? `: ${asText(doc.header.description)}` : ''}. ${doc.entries.length} entries.`,
    ...(doc.intro ? [doc.intro] : []),
    ...doc.entries.slice(0, MOST_SAID).map(entry => entrySaid(entry)),
    ...(left > 0 ? [`And ${left} more: find_entries finds them by day, word or tag.`] : []),
    ...(findings.length ? ['What is wrong:', ...findings] : []),
  ].join('\n');
}

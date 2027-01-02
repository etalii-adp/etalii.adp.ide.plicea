/* What the agent is told of a Kanban board, and how it names what is on it. */
import { nth } from '../../../../../../core/platform/present';
import { namedIn } from '../../../../../../core/platform/service/agent-kit';
import type { KanbanColumn, KanbanDocument, KanbanItem, KanbanLane } from '../../document';
import { type Item, columnOf, countIn, itemsAt, laneOf } from '../../format/board';
import { findingsOf } from '../../format/findings';
import { marksOf } from '../../format/search';

export type Doc = KanbanDocument;
export type Args = Readonly<Record<string, unknown>>;

const named = <T extends { id: string }>(
  list: readonly T[],
  name: string,
  what: string,
  nameOf: (one: T) => string,
): T =>
  nth(
    list,
    namedIn(list, name, what, one => one.id, nameOf),
  );
/** The item, the column or the swimlane that is named, by its id or what it is called. */
export const itemNamed = (doc: Doc, name: string): KanbanItem => named(doc.items, name, 'item', one => one.title);
export const columnNamed = (doc: Doc, name: string): KanbanColumn =>
  named(doc.columns, name, 'column', one => one.name);
export const laneNamed = (doc: Doc, name: string): KanbanLane => named(doc.lanes, name, 'swimlane', one => one.name);

/** Where an item is, in words. */
export function placeSaid(doc: Doc, item: Item): string {
  const [column, lane] = [columnOf(doc, item), laneOf(doc, item)];
  return `in "${column?.name ?? item.column}"${lane ? `, swimlane "${lane.name}"` : ''}`;
}
/** A line on an item: its description is as long as it is said to be at most. */
export function itemSaid({ id, title, text, assignee, tags, color, link }: Item, most = 160): string {
  const more = [
    assignee ? `assigned to ${assignee}` : '',
    tags?.length ? `tags ${tags.join(', ')}` : '',
    color ? `color ${color}` : '',
    link ? `leads to ${link}` : '',
    text ? `description: ${text.length > most ? `${text.slice(0, most)}…` : text}` : '',
  ].filter(Boolean);
  return `- "${title}" (id ${id})${more.length ? `; ${more.join('; ')}` : ''}`;
}

const MOST_SAID = 150;
const counted = (count: number, what: string): string => `${count} ${what}${count === 1 ? '' : 's'}`;

/** The board in words: its columns, its swimlanes, and what is in each place of it. */
export function describe(doc: Doc): string {
  const shown = doc.items.slice(0, MOST_SAID);
  const left = doc.items.length - shown.length;
  const lanes: ReadonlyArray<KanbanLane | undefined> = [...doc.lanes, undefined];
  const places = lanes.flatMap(lane =>
    doc.columns.flatMap(column => {
      const held = itemsAt(doc, shown, column.id, lane?.id);
      const where = `${column.name}${lane ? `, ${lane.name}` : doc.lanes.length ? ', in no swimlane' : ''}`;
      return held.length ? [`${where}:`, ...held.map(item => itemSaid(item))] : [];
    }),
  );
  const marks = marksOf(doc).map(({ word, count }) => `${word} (${count})`);
  const findings = findingsOf(doc).map(finding => `- ${finding.message}`);
  return [
    `A Kanban board of ${counted(doc.items.length, 'item')} in ${counted(doc.columns.length, 'column')} and ${counted(doc.lanes.length, 'swimlane')}.`,
    ...(doc.columns.length ? ['Columns, from left to right:'] : []),
    ...doc.columns.map(
      ({ id, name, limit, color }) =>
        `- "${name}" (id ${id}): ${counted(countIn(doc, id), 'item')}${limit ? ` of ${limit} at most` : ''}${color ? `; color ${color}` : ''}`,
    ),
    ...(doc.lanes.length ? ['Swimlanes, from top to bottom:'] : []),
    ...doc.lanes.map(({ id, name, color }) => `- "${name}" (id ${id})${color ? `; color ${color}` : ''}`),
    ...places,
    ...(left > 0 ? [`And ${left} more: find_board_items finds them.`] : []),
    ...(marks.length ? [`Tags and people: ${marks.join(', ')}.`] : []),
    ...(findings.length ? ['What is wrong:', ...findings] : []),
  ].join('\n');
}

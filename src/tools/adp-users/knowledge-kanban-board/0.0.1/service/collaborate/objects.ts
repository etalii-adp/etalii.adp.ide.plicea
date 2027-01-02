/* A Kanban board as the parts a collaboration shares it in (spec 102): each column, swimlane and item one of its own, so
   that two people who change two of them, or two things of one, both keep what they changed, and two who write in one
   description keep both. An item whose column somebody else took away meanwhile stays, and shows in the first. */
import type { DocumentPart } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { KanbanColumn, KanbanDocument, KanbanItem, KanbanLane } from '../../document';
import { ID, isColor } from '../../disk/values';

type Test = (value: unknown) => boolean;
const MOST_TEXT = 100_000;
const text: Test = value => typeof value === 'string' && value.length <= MOST_TEXT;
const id: Test = value => typeof value === 'string' && ID.test(value);
const orNone =
  (test: Test): Test =>
  value =>
    value === undefined || test(value);
const color = orNone(isColor);

/* the members of each part, and what each is */
const MEMBERS = {
  columns: { id, name: text, color, limit: orNone(value => Number.isInteger(value) && Number(value) > 0) },
  lanes: { id, name: text, color },
  items: {
    id,
    title: text,
    column: id,
    lane: orNone(id),
    text: orNone(text),
    assignee: orNone(text),
    tags: orNone(value => Array.isArray(value) && value.every(text)),
    color,
    link: orNone(text),
  },
} as const satisfies Record<string, Readonly<Record<string, Test>>>;
type List = keyof typeof MEMBERS;
const LISTS = ['columns', 'lanes', 'items'] as const satisfies readonly List[];

const isPlain = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const fits = (list: List, value: unknown): boolean =>
  isPlain(value) && Object.entries(MEMBERS[list]).every(([name, test]: [string, Test]) => test(value[name]));

export const isBoard = (value: unknown): value is KanbanDocument =>
  isPlain(value) &&
  LISTS.every(list => {
    const all = value[list];
    return Array.isArray(all) && all.every(one => fits(list, one));
  });

/** The parts of a board. */
export const partsOf = (doc: KanbanDocument): DocumentPart[] =>
  LISTS.flatMap(list => doc[list].map(value => ({ list, key: value.id, value })));
/** The board its parts make. */
export function docOf(parts: readonly DocumentPart[]): KanbanDocument {
  const listed = (list: List): unknown[] =>
    parts.flatMap(part => (part.list === list && fits(list, part.value) ? [part.value] : []));
  return {
    columns: listed('columns') as KanbanColumn[],
    lanes: listed('lanes') as KanbanLane[],
    items: listed('items') as KanbanItem[],
  };
}

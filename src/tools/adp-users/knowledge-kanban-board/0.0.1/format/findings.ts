/* What is wrong with a Kanban board that its file still reads as, each a warning at what it is about: an id that two of
   its parts have, an item whose column or swimlane is not there, and a column that holds more than it may. */
import { type Board, countIn, isOver, partsIn } from './board';

export interface Finding {
  readonly element?: string | undefined;
  readonly message: string;
}

/** The findings of a Kanban board. */
export function findingsOf(doc: Board): Finding[] {
  const seen = new Set<string>();
  const twice = partsIn(doc).flatMap(({ id }): Finding[] => {
    const had = seen.has(id);
    seen.add(id);
    return had
      ? [{ element: id, message: `The id '${id}' is given more than once, so what names it can mean either.` }]
      : [];
  });
  const [columns, lanes] = [new Set(doc.columns.map(one => one.id)), new Set(doc.lanes.map(one => one.id))];
  const lost = doc.items.flatMap(({ id, title, column, lane }): Finding[] => [
    ...(columns.has(column)
      ? []
      : [
          {
            element: id,
            message: `'${title}' is in the column '${column}', which is not on this board: it shows in the first one.`,
          },
        ]),
    ...(lane === undefined || lanes.has(lane)
      ? []
      : [
          {
            element: id,
            message: `'${title}' is in the swimlane '${lane}', which is not on this board: it shows in none.`,
          },
        ]),
  ]);
  const full = doc.columns
    .filter(column => isOver(doc, column))
    .map(({ id, name, limit }) => ({
      element: id,
      message: `The column '${name}' holds ${countIn(doc, id)} items, and ${limit ?? 0} at most is agreed.`,
    }));
  return [...twice, ...lost, ...full];
}

/* Where the entity types of an ontology model stand: where the model says, and one that has no place yet under the
   others, next to those that have none either. */
import { nth } from '../../../../../core/platform/present';
import type { DeepReadonly } from '../../../../../core/platform/shapes';
import type { Entity, OntologyDocument } from '../document';

/* how wide the box of an entity type is, how far apart two stand, how many that have no place stand beside each other,
   and the margin around the diagram */
export const BOX = { width: 170, head: 38, line: 19, apart: 40, column: 250, beside: 4, margin: 24 } as const;

/** How high the box of an entity type is: its name, and a line for each attribute. */
export const heightOf = (type: DeepReadonly<Entity>): number => BOX.head + type.attrs.length * BOX.line;

export interface Place {
  readonly x: number;
  readonly y: number;
}
/** The place of every entity type, by its id. */
export function placesOf(doc: DeepReadonly<OntologyDocument>): ReadonlyMap<string, Place> {
  const types = Object.entries(doc.entities);
  const at = new Map<string, Place>();
  for (const [id, type] of types) {
    if (type.x !== undefined || type.y !== undefined) {
      at.set(id, { x: type.x ?? 0, y: type.y ?? 0 });
    }
  }
  const under = Math.max(0, ...types.map(([id, type]) => (at.get(id)?.y ?? -BOX.apart) + heightOf(type) + BOX.apart));
  let y = at.size ? under : 0;
  const rest = types.filter(([id]) => !at.has(id));
  for (let first = 0; first < rest.length; first += BOX.beside) {
    const row = rest.slice(first, first + BOX.beside);
    row.forEach(([id], column) => at.set(id, { x: column * BOX.column, y }));
    y += Math.max(...row.map(([, type]) => heightOf(type))) + BOX.apart;
  }
  return at;
}

const middle = (place: Place, type: DeepReadonly<Entity>): Place => ({
  x: place.x + BOX.width / 2,
  y: place.y + heightOf(type) / 2,
});
/* how far the lines of several relations between the same two stand apart */
const LINES_APART = 22;

/** The line of a relation: where it starts and ends, or its curve where it leads back to where it started, and the
    place of its label. */
export interface DrawnLine {
  readonly d: string;
  readonly label: Place;
}
/** The line of every relation whose two entity types are there, by its place in the list. */
export function linesOf(doc: DeepReadonly<OntologyDocument>): ReadonlyMap<number, DrawnLine> {
  const places = placesOf(doc);
  const between = new Map<string, number[]>();
  doc.relations.forEach(([from, to], at) => {
    const pair = (from < to ? [from, to] : [to, from]).join(' ');
    between.set(pair, [...(between.get(pair) ?? []), at]);
  });
  const lines = new Map<number, DrawnLine>();
  for (const group of between.values()) {
    group.forEach((at, among) => {
      const [from, to] = nth(doc.relations, at);
      const line = lineOf(doc, places, from, to, (among - (group.length - 1) / 2) * LINES_APART);
      if (line) {
        lines.set(at, line);
      }
    });
  }
  return lines;
}
function lineOf(
  doc: DeepReadonly<OntologyDocument>,
  places: ReadonlyMap<string, Place>,
  from: string,
  to: string,
  aside: number,
): DrawnLine | undefined {
  const [one, other] = [doc.entities[from], doc.entities[to]];
  const [start, end] = [places.get(from), places.get(to)];
  if (!one || !other || !start || !end) {
    return undefined;
  }
  const edge = BOX.margin;
  if (from === to) {
    const [x, y] = [edge + start.x + BOX.width, edge + start.y + 14];
    const out = 46 + Math.abs(aside);
    return { d: `M${x} ${y}C${x + out} ${y - 18} ${x + out} ${y + 32} ${x + 2} ${y + 14}`, label: { x: x + out, y } };
  }
  const [a, b] = [middle(start, one), middle(end, other)];
  const across = Math.abs(b.x - a.x) > Math.abs(b.y - a.y);
  const ahead = across ? b.x > a.x : b.y > a.y;
  const [x1, y1, x2, y2] = across
    ? [start.x + (ahead ? BOX.width : 0), a.y + aside, end.x + (ahead ? -2 : BOX.width + 2), b.y + aside]
    : [a.x + aside, start.y + (ahead ? heightOf(one) : 0), b.x + aside, end.y + (ahead ? -2 : heightOf(other) + 2)];
  return {
    d: `M${edge + x1} ${edge + y1}L${edge + x2} ${edge + y2}`,
    label: { x: edge + (x1 + x2) / 2, y: edge + (y1 + y2) / 2 - 5 },
  };
}

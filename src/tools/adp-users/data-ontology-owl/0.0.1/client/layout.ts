/* How the Diagram of an OWL ontology is laid out, as Protégé's OntoGraf draws one: its classes as a tree from left to
   right, each subclass right of its class, and the individuals of a class right of it; then the arrows between them.
   A subclass points at its class (rdfs:subClassOf), an individual at its class (rdf:type), an individual at another by
   an object property it has, and an object property goes from its domain to its range. Every place follows from the
   ontology alone: nothing of the drawing is kept in its file, so the Turtle stays as any other tool writes it. Nothing
   here draws. */
import type { Point } from '../../../../../core/client/portal/tool/kit';
import { iri, RDF_TYPE, tripleKey } from '../format/turtle';
import { assertionsOf, entitiesOf, namedOf, objectsOf, parentsOf, shownName, typesOf } from '../format/ontology-parts';
import { DOMAIN, RANGE, SUB_CLASS, type Ontology } from '../format/owl';
import { elementOf } from './shared';
import { present } from '../../../../../core/platform/present';

/* the size of a node, and the room between the columns and the rows of the tree */
export const NODE = { width: 180, height: 30 } as const;
const GAP = { x: 80, y: 14 } as const;
const MARGIN = 32;

/* an entity as it is drawn: a class or an individual, by its top left corner */
export interface GraphNode {
  readonly element: string;
  readonly value: string;
  readonly sort: 'class' | 'individual';
  readonly name: string;
  readonly x: number;
  readonly y: number;
}
/* what an arrow says: subClassOf, a type, an assertion of an object property, an object property's domain to range */
export type EdgeKind = 'sub' | 'type' | 'assertion' | 'property';
/* one arrow as it is drawn: the element it selects (a triple, or the object property), its curve and its middle */
export interface GraphEdge {
  readonly element: string;
  readonly kind: EdgeKind;
  readonly from: string;
  readonly to: string;
  readonly label?: string;
  readonly d: string;
  readonly middle: Point;
}
export interface Graph {
  readonly nodes: readonly GraphNode[];
  readonly edges: readonly GraphEdge[];
  readonly width: number;
  readonly height: number;
}

/** What the Diagram calls the arrow of one triple: e. and its three IRIs, by | as no IRI holds one and a selection of
    several is said with spaces between. */
export const edgeOf = (s: string, p: string, o: string): string => `e.${s}|${p}|${o}`;
/** The three IRIs of the triple an arrow of the Diagram is. */
export function partsOfEdge(element: string): readonly [s: string, p: string, o: string] | undefined {
  const [s, p, o] = element.startsWith('e.') ? element.slice(2).split('|') : [];
  return s && p && o ? [s, p, o] : undefined;
}
/** The key of the triple an arrow of the Diagram is (format/turtle.ts, tripleKey), which Delete takes away. */
export function tripleOfEdge(element: string): string | undefined {
  const parts = partsOfEdge(element);
  return parts ? tripleKey({ s: iri(parts[0]), p: parts[1], o: iri(parts[2]) }) : undefined;
}

/* the point halfway along a cubic curve */
const halfway = (a: Point, b: Point, c: Point, d: Point): Point => ({
  x: (a.x + 3 * b.x + 3 * c.x + d.x) / 8,
  y: (a.y + 3 * b.y + 3 * c.y + d.y) / 8,
});
const path = (a: Point, b: Point, c: Point, d: Point): { d: string; middle: Point } => ({
  d: `M${a.x.toFixed(1)} ${a.y.toFixed(1)}C${b.x.toFixed(1)} ${b.y.toFixed(1)} ${c.x.toFixed(1)} ${c.y.toFixed(1)} ${d.x.toFixed(1)} ${d.y.toFixed(1)}`,
  middle: halfway(a, b, c, d),
});

/** A curve from one point to another that leaves and comes in level, as an arrow is while it is drawn. */
export function across(from: Point, to: Point): { d: string; middle: Point } {
  const reach = Math.max(30, Math.abs(to.x - from.x) / 2) * (to.x >= from.x ? 1 : -1);
  return path(from, { x: from.x + reach, y: from.y }, { x: to.x - reach, y: to.y }, to);
}

/* The curve of an arrow from one node to another: out of the side of the one that faces the other and into the facing
   side of the other; between two nodes of one column, out of the right side of both, around. */
function curveOf(from: GraphNode, to: GraphNode): { d: string; middle: Point } {
  const [fy, ty] = [from.y + NODE.height / 2, to.y + NODE.height / 2];
  if (to.x > from.x) {
    return across({ x: from.x + NODE.width, y: fy }, { x: to.x - 2, y: ty });
  }
  if (to.x < from.x) {
    return across({ x: from.x, y: fy }, { x: to.x + NODE.width + 2, y: ty });
  }
  const right = from.x + NODE.width;
  const loop = 24 + Math.min(56, Math.abs(ty - fy) / 4);
  return path({ x: right, y: fy }, { x: right + loop, y: fy }, { x: right + loop, y: ty }, { x: right + 2, y: ty });
}

/** Lays out the classes of an ontology and, where asked, its individuals, with the arrows between them: those of the
    object properties too, where asked. */
export function graphOf(ontology: Ontology, individuals: boolean, properties = true): Graph {
  const classes = entitiesOf(ontology, 'class').map(one => one.iri);
  const known = new Set(classes);
  const people = individuals ? entitiesOf(ontology, 'individual').map(one => one.iri) : [];
  /* the class each is drawn right of: a class's first parent, an individual's first class, where that leads to no
     circle */
  const under = new Map<string, string>();
  const above = (value: string): string | undefined => under.get(value);
  for (const value of classes) {
    const parent = parentsOf(ontology, value, 'class').find(one => {
      for (let up: string | undefined = one; up; up = above(up)) {
        if (up === value) {
          return false;
        }
      }
      return true;
    });
    if (parent) {
      under.set(value, parent);
    }
  }
  for (const value of people) {
    const type = typesOf(ontology, value).find(one => known.has(one));
    if (type) {
      under.set(value, type);
    }
  }
  const children = new Map<string, string[]>();
  const roots: string[] = [];
  for (const value of [...classes, ...people]) {
    const parent = under.get(value);
    if (parent) {
      children.set(parent, [...(children.get(parent) ?? []), value]);
    } else {
      roots.push(value);
    }
  }
  /* each in its column by how deep it is, the leaves one under the other and a node in the middle of its children */
  const placed = new Map<string, GraphNode>();
  let row = 0;
  const place = (value: string, depth: number): number => {
    const below = children.get(value) ?? [];
    const ys = below.map(one => place(one, depth + 1));
    const y = ys.length
      ? (present(ys[0], 'ys[0]') + present(ys[ys.length - 1], 'ys[ys.length - 1]')) / 2
      : MARGIN + row++ * (NODE.height + GAP.y);
    const sort = known.has(value) ? 'class' : 'individual';
    placed.set(value, {
      element: elementOf(sort, value),
      value,
      sort,
      name: shownName(ontology, value),
      x: MARGIN + depth * (NODE.width + GAP.x),
      y,
    });
    return y;
  };
  for (const value of roots) {
    place(value, 0);
  }
  const nodes = [...placed.values()];
  const edges: GraphEdge[] = [];
  const join = (element: string, kind: EdgeKind, from: string, to: string, label?: string): void => {
    const [a, b] = [placed.get(from), placed.get(to)];
    if (!a || !b || a === b) {
      return;
    }
    edges.push({ element, kind, from, to, ...(label ? { label } : {}), ...curveOf(a, b) });
  };
  for (const value of classes) {
    for (const parent of parentsOf(ontology, value, 'class')) {
      join(edgeOf(value, SUB_CLASS, parent), 'sub', value, parent);
    }
  }
  for (const value of people) {
    for (const type of typesOf(ontology, value)) {
      join(edgeOf(value, RDF_TYPE, type), 'type', value, type);
    }
    for (const one of properties ? assertionsOf(ontology, value).object : []) {
      if (one.o.t === 'iri') {
        join(edgeOf(value, one.p, one.o.v), 'assertion', value, one.o.v, shownName(ontology, one.p));
      }
    }
  }
  for (const property of properties ? entitiesOf(ontology, 'objectProperty') : []) {
    const domains = namedOf(objectsOf(ontology, property.iri, DOMAIN)).filter(one => known.has(one));
    const ranges = namedOf(objectsOf(ontology, property.iri, RANGE)).filter(one => known.has(one));
    for (const domain of domains) {
      for (const range of ranges) {
        join(elementOf('objectProperty', property.iri), 'property', domain, range, shownName(ontology, property.iri));
      }
    }
  }
  const width = Math.max(NODE.width, ...nodes.map(one => one.x + NODE.width)) + MARGIN + 120;
  const height = Math.max(NODE.height, ...nodes.map(one => one.y + NODE.height)) + MARGIN;
  return { nodes, edges, width, height };
}

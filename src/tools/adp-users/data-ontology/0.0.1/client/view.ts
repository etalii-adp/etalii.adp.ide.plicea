import { type VNode, h } from 'preact';
import type { OntologyDocument } from '../document';
import {
  $maybe,
  draw,
  onPlane,
  perView,
  reveal,
  type Item,
  type Point,
  type Relation,
  type Tool,
  type ToolHost,
} from '../../../../../core/client/common/tool/kit';
import { present } from '../../../../../core/platform/present';

/* Where each entity type of a model stands: where its model says, and one that has no place yet gets one under the
   others. */
function places(entities: readonly Item[]): Map<Item, Point> {
  const at = new Map<Item, Point>();
  for (const entity of entities) {
    if (entity.diagramX !== undefined) {
      at.set(entity, { x: entity.diagramX, y: entity.diagramY ?? 0 });
    }
  }
  for (const entity of entities) {
    if (at.has(entity)) {
      continue;
    }
    const placed = [...at.keys()];
    at.set(entity, {
      x: (placed.filter(other => other.fresh).length % 4) * 250,
      y:
        Math.max(
          0,
          ...placed
            .filter(other => !other.fresh)
            .map(other => present(at.get(other), 'at.get(other)').y + heightOf(other)),
        ) + 40,
    });
  }
  return at;
}

/* the entity type that is marked in the diagram, by its id, for each view: the selected one when the diagram is drawn
   afresh, and then the one that was clicked */
const views = perView(() => ({ marked: null as string | null }));

/* The entity types of a model as its document holds them, where the storage brings none as items of their own: a real
   workspace shows such a model from its text, read-only, and its entity types are only in that text. */
function fromText(host: ToolHost, item: Item): { entities: Item[]; relations: Relation[] } {
  const doc = host.hierarchy.doc<OntologyDocument>(item);
  const entities = Object.entries(doc?.entities ?? {}).map(
    ([id, content]): Item =>
      ({
        id,
        name: (content as { name?: string }).name ?? id,
        kind: 'entity',
        parent: item,
        attributes: content.attrs,
        required: content.req ?? content.attrs.map((_, i) => i < 2),
        definedIn: content.ext,
        diagramX: content.x,
        diagramY: content.y,
      }) as unknown as Item,
  );
  const byId = new Map(entities.map(entity => [entity.id, entity]));
  const relations = (doc?.relations ?? []).flatMap(([from, to, label]): Relation[] => {
    const [a, b] = [byId.get(from), byId.get(to)];
    return a && b ? [[a, b, label]] : [];
  });
  return { entities, relations };
}

function paint(host: ToolHost, area: HTMLElement, item: Item): void {
  const own = item.children?.length || !host.hierarchy.unwritable(item) ? null : fromText(host, item);
  const entities = own?.entities ?? item.children ?? [];
  const at = places(entities);
  const relations = (own?.relations ?? item.relations ?? []).filter(
    rel => entities.includes(rel[0]) && entities.includes(rel[1]),
  );
  draw(
    area,
    h(Ontology, {
      key: item.id,
      item,
      entities,
      relations,
      at: entity => at.get(entity) ?? { x: 0, y: 0 },
      marked: views(area).marked,
      pick: entity => {
        const current = host.hierarchy.byId(entity.id);
        if (!current) {
          return;
        }
        views(area).marked = current.id;
        paint(host, area, item);
        host.hierarchy.pick(current);
      },
      unpick: () => {
        if (!views(area).marked) {
          return;
        }
        views(area).marked = null;
        paint(host, area, item);
        host.hierarchy.pick(item);
      },
      /* an entity type that is only in the text of its model opens nowhere */
      open: entity => {
        const current = host.hierarchy.byId(entity.id);
        if (current) {
          host.shell.openNow(current);
        }
      },
      up: host.shell.higher(item),
    }),
  );
}

/* Adds an entity type to a model and selects it. Dropped at a point of the page, its box goes there with its middle;
   without a point it goes under the others, where a new one goes by itself. */
async function add(host: ToolHost, area: HTMLElement, item: Item, entry: string, at?: Point): Promise<void> {
  const onto = $maybe('.dg', area) ?? $maybe('.surf', area);
  const on = at && onto ? onPlane(onto, at) : undefined;
  const made = await host.hierarchy.act(host.hierarchy.add(item, host.toolbox.kindOf(entry)));
  if (!made) {
    return;
  }
  const entity = made.item;
  if (on) {
    await host.shell.edit<OntologyDocument>(
      entity,
      { entities: {}, relations: [] },
      doc => {
        Object.assign((doc.entities[entity.id] ??= { attrs: [] }), {
          x: Math.max(0, Math.round(on.x - BOX.margin - BOX.width / 2)),
          y: Math.max(0, Math.round(on.y - BOX.margin - 19)),
        });
      },
      item,
    );
  }
  host.hierarchy.expand(item.id);
  views(area).marked = entity.id;
  host.hierarchy.pick(entity);
  /* the diagram is drawn again with the new entity type in it, when it is still what shows */
  if (host.shell.document() === item) {
    host.shell.redraw();
    views(area).marked = entity.id;
    paint(host, area, item);
    reveal(area, `.en[data-id="${entity.id}"]`);
  }
}

/* the tool, drawn with the components of its template (view.tsx), which hands them in */
/* the template's component, which draws the diagram */
type OntologyView = (props: {
  item: Item;
  entities: readonly Item[];
  relations: readonly Relation[];
  at: (entity: Item) => Point;
  marked: string | null;
  pick: (entity: Item) => void;
  /* marks none: a click beside everything */
  unpick: () => void;
  open: (entity: Item) => void;
  up: (() => void) | undefined;
}) => VNode;

/* handed in by the template through viewWith, before anything is drawn */
let Ontology: OntologyView;

export const viewWith = (handed: { Ontology: OntologyView }): Tool => {
  Ontology = handed.Ontology;
  return (area, item, host) => {
    views(area).marked = (item.children || []).find(child => host.hierarchy.selected() === child)?.id ?? null;
    host.toolbox.offers(
      item,
      'the diagram',
      /* a model takes what its .adp says it takes, and never what every level takes where it says nothing, as where its
       entity types are no items that can be made */
      [{ title: 'Model', entries: host.toolbox.kindEntries(item.accepts ?? []) }],
      (entry, at) => add(host, area, item, entry, at),
    );
    paint(host, area, item);
  };
};

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'diagram'] as const;

/* how wide the box of an entity type is, and the margin around the diagram */
export const BOX = { width: 170, margin: 24 } as const;

export const { width: boxWidth, margin } = BOX;

/* how high the box of an entity type is: its name, and a line for each attribute */
export const heightOf = (entity: Item): number => 38 + (entity.attributes?.length ?? 0) * 19;

/* what Line shows and what its events do, worked out before it is drawn */
export function useLine({ relation: [from, to, label], at }: { relation: Relation; at: (entity: Item) => Point }): {
  start: [number, number];
  end: [number, number];
  label: string;
} {
  const fromX = margin + at(from).x;
  const fromY = margin + at(from).y;
  const toX = margin + at(to).x;
  const toY = margin + at(to).y;
  const dx = toX - fromX;
  const dy = toY - fromY;
  let start: [number, number];
  let end: [number, number];
  if (Math.abs(dx) > Math.abs(dy)) {
    start = [fromX + (dx > 0 ? boxWidth : 0), fromY + heightOf(from) / 2];
    end = [toX + (dx > 0 ? -2 : boxWidth + 2), toY + heightOf(to) / 2];
  } else {
    start = [fromX + boxWidth / 2, fromY + (dy > 0 ? heightOf(from) : 0)];
    end = [toX + boxWidth / 2, toY + (dy > 0 ? -2 : heightOf(to) + 2)];
  }
  return { start, end, label };
}

/* what Ontology is drawn with (useOntology) */
export interface DrawnOntology {
  width: number;
  h: number;
  item: Item;
  entities: readonly Item[];
  relations: readonly Relation[];
  at: (entity: Item) => Point;
  marked: string | null;
  pick: (entity: Item) => void;
  unpick: () => void;
  open: (entity: Item) => void;
  up: (() => void) | undefined;
}

/* what Ontology shows and what its events do, worked out before it is drawn */
export function useOntology({
  item,
  entities,
  relations,
  at,
  marked,
  pick,
  unpick,
  open,
  up,
}: {
  item: Item;
  entities: readonly Item[];
  relations: readonly Relation[];
  at: (entity: Item) => Point;
  marked: string | null;
  pick: (entity: Item) => void;
  /* marks none: a click beside everything */
  unpick: () => void;
  open: (entity: Item) => void;
  up: (() => void) | undefined;
}): DrawnOntology {
  const width = margin * 2 + boxWidth + Math.max(0, ...entities.map(entity => at(entity).x));
  const h = margin * 2 + Math.max(0, ...entities.map(entity => at(entity).y + heightOf(entity)));
  return { width, h, item, entities, relations, at, marked, pick, unpick, open, up };
}

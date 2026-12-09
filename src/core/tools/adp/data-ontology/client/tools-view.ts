/* Diagram: ontology models. Each model carries its entity types as child items, so the hierarchy and the diagram show
   the same things. */
import { h } from 'preact';
import { BOX, heightOf, Ontology } from './tools-view.tsx';
import type { OntologyDocument } from '../tools-document';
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
} from '../../../../client/common/tool/kit';

/* Where each entity type of a model stands: where its model says, and one that has no place yet gets one under the
   others. */
function places(entities: readonly Item[]): Map<Item, Point> {
  const at = new Map<Item, Point>();
  for (const entity of entities)
    if (entity.diagramX !== undefined) at.set(entity, { x: entity.diagramX, y: entity.diagramY ?? 0 });
  for (const entity of entities) {
    if (at.has(entity)) continue;
    const placed = [...at.keys()];
    at.set(entity, {
      x: (placed.filter(other => other.fresh).length % 4) * 250,
      y: Math.max(0, ...placed.filter(other => !other.fresh).map(other => at.get(other)!.y + heightOf(other))) + 40,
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
  const doc = host.stores.doc<OntologyDocument>(item);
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
  const own = item.children?.length || !host.items.unwritable(item) ? null : fromText(host, item);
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
        const current = host.items.byId(entity.id);
        if (!current) return;
        views(area).marked = current.id;
        paint(host, area, item);
        host.open.pick(current);
      },
      /* an entity type that is only in the text of its model opens nowhere */
      open: entity => {
        const current = host.items.byId(entity.id);
        if (current) host.open.openNow(current);
      },
      up: host.open.higher(item),
    }),
  );
}

/* Adds an entity type to a model and selects it. Dropped at a point of the page, its box goes there with its middle;
   without a point it goes under the others, where a new one goes by itself. */
async function add(host: ToolHost, area: HTMLElement, item: Item, entry: string, at?: Point): Promise<void> {
  const onto = $maybe('.dg', area) ?? $maybe('.surf', area);
  const on = at && onto ? onPlane(onto, at) : undefined;
  const made = await host.stores.act(host.stores.add(item, host.capability('toolbox').kindOf(entry)));
  if (!made) return;
  const entity = made.item;
  if (on)
    await host.documents.edit<OntologyDocument>(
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
  host.window.expand(item.id);
  views(area).marked = entity.id;
  host.open.pick(entity);
  /* the diagram is drawn again with the new entity type in it, when it is still what shows */
  if (host.window.document() === item) {
    host.window.redraw();
    views(area).marked = entity.id;
    paint(host, area, item);
    reveal(area, `.en[data-id="${entity.id}"]`);
  }
}

export const view: Tool = (area, item, host) => {
  views(area).marked = (item.children || []).find(child => host.window.selected() === child)?.id ?? null;
  host.capability('toolbox').offers(
    item,
    'the diagram',
    /* a model takes what its .adp says it takes, and never what every level takes where it says nothing, as where its
       entity types are no items that can be made */
    [{ title: 'Model', entries: host.capability('toolbox').kindEntries(item.accepts ?? []) }],
    (entry, at) => add(host, area, item, entry, at),
  );
  paint(host, area, item);
};

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'diagram'] as const;

/* the small picture on the card of an item of it on a canvas */
export { Thumb as thumb } from './tools-view.tsx';

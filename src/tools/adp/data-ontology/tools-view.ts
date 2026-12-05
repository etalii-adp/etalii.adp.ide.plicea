/* Diagram: ontology models. Each model carries its entity types as child items, so the hierarchy and the diagram show
   the same things. */
import { h } from 'preact';
import { $maybe, draw } from '../../../common/dom';
import { acceptsOf } from '../../../common/ide/kinds';
import { byId } from '../../../common/ide/model';
import { pick } from '../../../common/ide/open';
import { repaint } from '../../../common/ide/repaint';
import { state } from '../../../common/ide/state';
import { act, project } from '../../../common/ide/storage';
import { kindEntries, kindOf, toolOffers } from '../../../common/ide/toolbox';
import type { Item, Point } from '../../../common/ide/types';
import { BOX, heightOf, Ontology } from './tools-view.tsx';
import { edit, higher, onPlane, openNow, reveal, type Tool } from '../../../common/ide/tools/shared';
import type { OntologyDocument } from './tools-document';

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

/* the entity type that is marked in the diagram, by its id: the selected one when the diagram is drawn afresh, and then
   the one that was clicked */
let marked: string | null = null;

function paint(area: HTMLElement, item: Item): void {
  const entities = item.children || [];
  const at = places(entities);
  const relations = (item.relations || []).filter(rel => entities.includes(rel[0]) && entities.includes(rel[1]));
  draw(
    area,
    h(Ontology, {
      key: item.id,
      item,
      entities,
      relations,
      at: entity => at.get(entity) ?? { x: 0, y: 0 },
      marked,
      pick: entity => {
        const current = byId(entity.id);
        if (!current) return;
        marked = current.id;
        paint(area, item);
        pick(current);
      },
      open: openNow,
      up: higher(item),
    }),
  );
}

/* Adds an entity type to a model and selects it. Dropped at a point of the page, its box goes there with its middle;
   without a point it goes under the others, where a new one goes by itself. */
async function add(area: HTMLElement, item: Item, entry: string, at?: Point): Promise<void> {
  const onto = $maybe('.dg', area) ?? $maybe('.surf', area);
  const on = at && onto ? onPlane(onto, at) : undefined;
  const made = await act(project.solution.add(item, kindOf(entry)));
  if (!made) return;
  const entity = made.item;
  if (on)
    await edit<OntologyDocument>(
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
  state.expanded.add(item.id);
  marked = entity.id;
  pick(entity);
  /* the diagram is drawn again with the new entity type in it, when it is still what shows */
  if (state.document === item) {
    repaint('editor');
    marked = entity.id;
    paint(area, item);
    reveal(area, `.en[data-id="${entity.id}"]`);
  }
}

export const view: Tool = (area, item) => {
  marked = (item.children || []).find(child => state.selected === child)?.id ?? null;
  toolOffers(item, 'the diagram', [{ title: 'Model', entries: kindEntries(acceptsOf(item)) }], (entry, at) =>
    add(area, item, entry, at),
  );
  paint(area, item);
};

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'diagram'] as const;

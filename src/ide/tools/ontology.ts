/* Diagram: ontology models. Each model carries its entity types as child items, so the hierarchy and the diagram show
   the same things. */
import { h } from 'preact';
import { $maybe, draw } from '../../common/dom';
import { acceptsOf, KINDS, WORD } from '../kinds';
import { byId } from '../model';
import { openDoc, pick } from '../open';
import { repaint } from '../repaint';
import { state } from '../state';
import { act, project } from '../storage';
import { kindEntries, kindOf, offerFor, offers } from '../toolbox';
import type { Item, OntologyDocument, Point } from '../types';
import { BOX, heightOf, Ontology } from './ontology.tsx';
import { edit, type Tool } from './shared';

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
      open: entity => {
        const current = byId(entity.id);
        if (current) openDoc(current);
      },
    }),
  );
}

/* Adds an entity type to a model and selects it. Dropped at a point of the page, its box goes there with its middle;
   without a point it goes under the others, where a new one goes by itself. */
async function add(area: HTMLElement, item: Item, entry: string, at?: Point): Promise<void> {
  const onto = $maybe('.dg', area) ?? $maybe('.surf', area);
  const rect = onto?.getBoundingClientRect();
  const made = await act(project.solution.add(item, kindOf(entry)));
  if (!made) return;
  const entity = made.item;
  if (at && rect)
    await edit<OntologyDocument>(
      entity,
      { entities: {}, relations: [] },
      doc => {
        Object.assign((doc.entities[entity.id] ??= { attrs: [] }), {
          x: Math.max(0, Math.round(at.x - rect.left - BOX.margin - BOX.width / 2)),
          y: Math.max(0, Math.round(at.y - rect.top - BOX.margin - 19)),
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
    $maybe(`.en[data-id="${entity.id}"]`, area)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}

export const ontologyTool: Tool = (area, item) => {
  marked = (item.children || []).find(child => state.selected === child)?.id ?? null;
  const tool = KINDS[item.kind].tool;
  offers(
    offerFor(
      item,
      tool ? WORD[tool] : '',
      'the diagram',
      [{ title: 'Model', entries: kindEntries(acceptsOf(item)) }],
      (entry, at) => add(area, item, entry, at),
    ),
  );
  paint(area, item);
};

/* marks an entity type in the diagram of its model, which the document area shows */
export function markEntity(area: HTMLElement, entity: Item): void {
  if (entity.parent) {
    marked = entity.id;
    paint(area, entity.parent);
  }
}

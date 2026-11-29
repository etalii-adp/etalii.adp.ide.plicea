/* Diagram: ontology models. Each model carries its entity types as child items, so the hierarchy and the diagram show the same things. */
import { h } from 'preact';
import { $maybe, draw } from '../../common/dom';
import { acceptsOf, K, WORD } from '../kinds';
import { byId } from '../model';
import { openDoc, pick } from '../open';
import { repaint } from '../repaint';
import { S } from '../state';
import { act, project } from '../storage';
import { kindEntries, kindOf, offerFor, offers } from '../toolbox';
import type { Item, OntologyDocument, Point } from '../types';
import { BOX, heightOf, Ontology } from './ontology.tsx';
import { edit, type Tool } from './shared';

/* Where each entity type of a model stands: where its model says, and one that has no place yet gets one under the others. */
function places(E: readonly Item[]): Map<Item, Point> {
  const at = new Map<Item, Point>();
  for (const e of E) if (e.ex !== undefined) at.set(e, { x: e.ex, y: e.ey ?? 0 });
  for (const e of E) {
    if (at.has(e)) continue;
    const placed = [...at.keys()];
    at.set(e, {
      x: (placed.filter(o => o.fresh).length % 4) * 250,
      y: Math.max(0, ...placed.filter(o => !o.fresh).map(o => at.get(o)!.y + heightOf(o))) + 40,
    });
  }
  return at;
}

/* the entity type that is marked in the diagram, by its id: the selected one when the diagram is drawn afresh, and then the one that was clicked */
let marked: string | null = null;

function paint(d: HTMLElement, x: Item): void {
  const E = x.children || [];
  const at = places(E);
  const R = (x.rels || []).filter(r => E.includes(r[0]) && E.includes(r[1]));
  draw(
    d,
    h(Ontology, {
      key: x.id,
      item: x,
      entities: E,
      relations: R,
      at: e => at.get(e) ?? { x: 0, y: 0 },
      marked,
      pick: e => {
        const en = byId(e.id);
        if (!en) return;
        marked = en.id;
        paint(d, x);
        pick(en);
      },
      open: e => {
        const en = byId(e.id);
        if (en) openDoc(en);
      },
    }),
  );
}

/* Adds an entity type to a model and selects it. Dropped at a point of the page, its box goes there with its middle; without a point it goes under the others, where a new one goes by itself. */
async function add(d: HTMLElement, x: Item, entry: string, at?: Point): Promise<void> {
  const onto = $maybe('.dg', d) ?? $maybe('.surf', d);
  const r = onto?.getBoundingClientRect();
  const made = await act(project.solution.add(x, kindOf(entry)));
  if (!made) return;
  const e = made.item;
  if (at && r)
    await edit<OntologyDocument>(
      e,
      { entities: {}, relations: [] },
      doc => {
        Object.assign((doc.entities[e.id] ??= { attrs: [] }), {
          x: Math.max(0, Math.round(at.x - r.left - BOX.M - BOX.W / 2)),
          y: Math.max(0, Math.round(at.y - r.top - BOX.M - 19)),
        });
      },
      x,
    );
  S.open.add(x.id);
  marked = e.id;
  pick(e);
  /* the diagram is drawn again with the new entity type in it, when it is still what shows */
  if (S.doc === x) {
    repaint('editor');
    marked = e.id;
    paint(d, x);
    $maybe(`.en[data-id="${e.id}"]`, d)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}

export const rOnto: Tool = (d, x) => {
  marked = (x.children || []).find(e => S.sel === e)?.id ?? null;
  const tool = K[x.kind].tool;
  offers(
    offerFor(
      x,
      tool ? WORD[tool] : '',
      'the diagram',
      [{ title: 'Model', entries: kindEntries(acceptsOf(x)) }],
      (entry, at) => add(d, x, entry, at),
    ),
  );
  paint(d, x);
};

/* marks an entity type in the diagram of its model, which the document area shows */
export function markEntity(d: HTMLElement, e: Item): void {
  if (e.parent) {
    marked = e.id;
    paint(d, e.parent);
  }
}

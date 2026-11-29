/* The Toolbox tool window: what can be added to what the document area shows. Whatever draws the document area says what it offers; an entry is added by a double click, by Enter, or by dragging it onto the document area, and what was added is selected by the one that added it. */
import { h } from 'preact';
import { $, draw, drop, raise, redraw } from '../common/dom';
import { body } from './docks';
import { K } from './kinds';
import { linkOf } from './model';
import { Ghost, Toolbox, type ToolboxEntry, type ToolboxGroup } from './toolbox.tsx';
import type { Item, KindName, Point } from './types';

/* What the document area offers: what it adds to, the groups of what can be added, why nothing can be when that is so, and how an entry is added, at a point of the page where it was dropped, or where it goes by itself. */
export interface Offer {
  readonly icon: string;
  readonly colour: string;
  readonly name: string;
  readonly what: string;
  readonly groups: readonly ToolboxGroup[];
  readonly locked?: string;
  /* onto what an entry is dragged, as the Toolbox says it: the canvas, the diagram, the page */
  readonly onto: string;
  readonly add: (entry: string, at?: Point) => void | Promise<void>;
}

let offer: Offer | null = null;
/* the entry that is being dragged */
let dragged: string | null = null;

/* says what the document area offers from here on; nothing when it shows nothing to add to */
export function offers(what: Offer | null): void {
  offer = what;
}

/* why nothing can be added to an item: it is a repository linked from elsewhere, or in one */
export const lockedBy = (x: Item): string => {
  const from = linkOf(x);
  return from?.link ? `Read-only, from ${from.name} @ ${from.link.ref}` : '';
};
/* What an item offers, as it shows in a way (what) with something entries are dragged onto. Without groups it offers nothing, and the Toolbox says so. */
export const offerFor = (
  x: Item,
  what: string,
  onto = '',
  groups: readonly ToolboxGroup[] = [],
  add: Offer['add'] = () => undefined,
  locked = lockedBy(x),
): Offer => ({
  icon: x.pseudo ? (x.entries ? 'folder' : 'file') : x.icon || K[x.kind].icon,
  colour: x.pseudo ? 'muted' : K[x.kind].colour,
  name: x.name,
  what,
  onto,
  groups,
  add,
  locked: groups.some(g => g.entries.length) ? locked : '',
});
/* the kinds of item a level takes, as entries */
export const kindEntries = (kinds: readonly KindName[]): ToolboxEntry[] =>
  kinds.map(k => ({ id: 'kind:' + k, label: K[k].label, icon: K[k].icon, colour: K[k].colour }));
/* the kind an entry of kindEntries stands for */
export const kindOf = (entry: string): KindName => entry.slice(5);

const entryOf = (id: string): ToolboxEntry | undefined => offer?.groups.flatMap(g => g.entries).find(e => e.id === id);
const add = (entry: string, at?: Point): void => {
  if (offer && !offer.locked && entryOf(entry)) void offer.add(entry, at);
};

/* Drags an entry: once the pointer moved, the entry follows it, and the document area shows that it takes it while the pointer is over it. Let go there, the entry is added where it was dropped; let go elsewhere, or with Escape, nothing is added. */
function press(e: PointerEvent, id: string): void {
  const entry = entryOf(id);
  const from = e.currentTarget as HTMLElement;
  const doc = $('#doc');
  const o = offer;
  if (e.button || !entry || !o || o.locked) return;
  const sx = e.clientX;
  const sy = e.clientY;
  let ghost: HTMLElement | null = null;
  const over = (v: PointerEvent): boolean => {
    const r = doc.getBoundingClientRect();
    return v.clientX >= r.left && v.clientX <= r.right && v.clientY >= r.top && v.clientY <= r.bottom;
  };
  const show = (v: PointerEvent): void => {
    const what = h(Ghost, { entry, taken: over(v), x: v.clientX, y: v.clientY });
    if (ghost) redraw(ghost, what);
    else ghost = raise(what);
    doc.classList.toggle('tx-over', over(v));
  };
  const end = (): void => {
    from.removeEventListener('pointermove', mv);
    from.removeEventListener('pointerup', up);
    from.removeEventListener('pointercancel', end);
    removeEventListener('keydown', key, true);
    drop(ghost);
    ghost = null;
    doc.classList.remove('tx-over');
    if (dragged) {
      dragged = null;
      renderToolbox();
    }
  };
  const mv = (v: PointerEvent): void => {
    if (!ghost && Math.hypot(v.clientX - sx, v.clientY - sy) < 5) return;
    if (!dragged) {
      dragged = id;
      renderToolbox();
    }
    show(v);
  };
  const up = (v: PointerEvent): void => {
    const dropped = !!ghost && over(v) && offer === o;
    end();
    if (dropped) add(id, { x: v.clientX, y: v.clientY });
  };
  const key = (v: KeyboardEvent): void => {
    if (v.key === 'Escape') {
      v.stopPropagation();
      end();
    }
  };
  from.setPointerCapture(e.pointerId);
  from.addEventListener('pointermove', mv);
  from.addEventListener('pointerup', up);
  from.addEventListener('pointercancel', end);
  addEventListener('keydown', key, true);
}

export function renderToolbox(): void {
  const o = offer;
  draw(
    body('toolbox'),
    h(Toolbox, {
      view: o && {
        icon: o.icon,
        colour: o.colour,
        name: o.name,
        what: o.what,
        groups: o.groups,
        locked: o.locked ?? '',
        how: `Double-click to add, or drag onto ${o.onto}.`,
      },
      dragged,
      press,
      add: entry => add(entry),
    }),
  );
}

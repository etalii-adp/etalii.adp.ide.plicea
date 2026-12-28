/* The sheet of an SVG drawing: where a place on it is, what lies there, and moving what is selected. */
import { type SvgDocument, type SvgNode, isGroup, valueOf, viewOf } from '../../format/read';
import { fromPlane, pageOf, pictureOf, swallowClick } from '../opened';
import { type Box, IDENTITY, type Matrix, type Point, boxOf, boxOnto, moved, said } from '../../format/matrix';
import {
  type Named,
  SELECT,
  addsToSelection,
  follow,
  idsOf,
  onPlane,
  pickedOf,
  still,
  take,
  toggled,
} from '../../../../../../core/client/portal/tool/kit';
import { present } from '../../../../../../core/platform/present';
import { type Edited, added } from '../../format/elements';
import { boxNow, saidOf } from '../shared';
import { type NewShape, addedShape } from '../../format/edit';
import type { Placed } from '../drawing/paper';
import { each, transformed } from '../../format/transform';
import { newSvgId } from '../../format/write';
import { escaped } from '../../../../../libraries/library-xml/0.0.1/public';
import type { SvgState } from './svg-state';

/** What the other parts of the page take from here. */
export interface SvgSurfaceParts {
  readonly placeOf: (event: { clientX: number; clientY: number }) => Point;
  readonly addPicture: (at: Point) => void;
  readonly view: Box;
  readonly slack: number;
  readonly add: (shape: NewShape, look: Readonly<Record<string, string>>) => void;
  readonly page: { width: number; height: number; k: number };
  readonly zoom: () => number;
  readonly only: SvgNode | undefined;
  readonly mode: string;
  readonly run: (operation: (text: string, named: Named) => string | Edited, keep?: string) => Promise<void>;
  readonly focusHere: () => void;
  readonly placedOf: (node: SvgNode) => Placed | undefined;
  readonly selectedBox: Box | undefined;
  readonly nodes: SvgNode[];
  readonly toPage: (at: Point) => Point;
  readonly ids: string[];
  readonly pressSelect: (event: PointerEvent) => void;
  readonly hit: (event: { clientX: number; clientY: number }) => { key: string; inside: boolean } | undefined;
  readonly onPage: (event: { clientX: number; clientY: number }) => Point;
  readonly no: 'The drawing cannot be changed.' | null;
  readonly into: (named: Named) => string;
  readonly parent: SvgNode;
  readonly leaves: () => void;
  readonly root: SvgNode;
  readonly isInside: (box: Box | undefined, at: Point) => boolean;
  readonly isGround: (node: SvgNode | undefined) => boolean;
  readonly inScope: SvgNode | undefined;
}

/* what it is handed */
interface SvgSurfacePartsGiven {
  readonly document: SvgDocument;
  readonly root: SvgNode;
}

/** The sheet of an SVG drawing: where a place on it is, what lies there, and moving what is selected. */
export function makeSvgSurface(
  { document, root }: SvgSurfacePartsGiven,
  {
    plane,
    scope,
    selecting,
    locked,
    way,
    picked,
    chosen,
    change,
    host,
    item,
    choose,
    paper,
    enter,
    pick,
    drag,
    held,
  }: SvgState,
): SvgSurfaceParts {
  const view = viewOf(root);
  const page = pageOf(view);
  const zoom = (): number => Number(plane.current?.closest<HTMLElement>('[data-zoom]')?.dataset.zoom) || 1;
  const toPage = (at: Point): Point => ({ x: (at.x - view.x) * page.k, y: (at.y - view.y) * page.k });
  const onPage = (event: { clientX: number; clientY: number }): Point =>
    onPlane(present(plane.current, 'plane.current'), { x: event.clientX, y: event.clientY });
  const placeOf = (event: { clientX: number; clientY: number }): Point => fromPlane(view, onPage(event));
  const inScope = document.byKey.get(scope);
  const parent: SvgNode = inScope && isGroup(inScope) ? inScope : root;
  const ids = selecting.ids.filter(key => document.byKey.get(key)?.parent);
  const nodes = ids.flatMap(key => document.byKey.get(key) ?? []);
  const only = nodes.length === 1 ? nodes[0] : undefined;
  const mode = locked ? SELECT : (way ?? SELECT);
  const no = locked ? 'The drawing cannot be changed.' : null;
  const focusHere = (): void => {
    plane.current?.closest<HTMLElement>('.surf')?.focus({ preventScroll: true });
  };
  /* changes the drawing by an operation on its text, as one step of Undo, and selects what it answers */
  const run = (operation: (text: string, named: Named) => string | Edited, keep: string = picked): Promise<void> => {
    if (locked) {
      return Promise.resolve();
    }
    /* a command of a menu leaves the focus with the page, and the keys go on with what it changed */
    if (window.document.activeElement === window.document.body) {
      focusHere();
    }
    let keys = '';
    const before = chosen.current;
    return change(
      (box, named) => {
        const kept = idsOf(keep).flatMap(key => named.at(key) ?? []);
        const done = operation(box.text, named);
        box.text = typeof done === 'string' ? done : done.text;
        keys = pickedOf(typeof done === 'string' ? kept : done.keys);
      },
      /* who selected something else in the meantime keeps that */
      () => (chosen.current === before ? keys : undefined),
    ).catch((error: unknown) => {
      host.problems.failed(item, saidOf(error));
    });
  };
  /* where something new is put: the group that is worked in, and the drawing itself once that is gone */
  const into = (named: Named): string => named.at(parent.key) ?? root.key;
  const add = (shape: NewShape, look: Readonly<Record<string, string>>): void => {
    void run((now, named) => addedShape(now, shape, look, into(named)));
    choose?.(SELECT);
  };
  /* ---- what is under the pointer, and what is selected ---- */

  /* the element a place of the window shows: the one that the group worked in holds, and the innermost where deep */
  const hit = (event: { clientX: number; clientY: number }): { key: string; inside: boolean } | undefined => {
    const found = paper.current?.at(event.clientX, event.clientY) ?? [];
    const holds = (by: SvgNode): string | undefined =>
      found.find(key => document.byKey.get(key)?.parent === by) ?? undefined;
    const inside = holds(parent);
    if (inside !== undefined) {
      return { key: inside, inside: true };
    }
    const outside = holds(root);
    return outside === undefined ? undefined : { key: outside, inside: false };
  };
  const leaves = (): void => {
    enter('');
  };
  const placedOf = (node: SvgNode): Placed | undefined => {
    const found = paper.current?.placed(node.key);
    if (found) {
      return found;
    }
    const box = boxNow(document, node);
    return box && { box, matrix: IDENTITY };
  };
  const selectedBox = boxOf(
    nodes.flatMap(node => {
      const placed = placedOf(node);
      return placed ? [boxOnto(placed.matrix, placed.box)] : [];
    }),
  );
  /* a background, which covers all of the page, lies there as empty ground does: a frame is drawn from it, and it is
     moved only once a click selected it */
  const isGround = (node: SvgNode | undefined): boolean => {
    const box = node?.parent === root ? boxNow(document, node) : undefined;
    const slip = Math.max(view.width, view.height) / 200;
    return (
      !!box &&
      box.x <= view.x + slip &&
      box.y <= view.y + slip &&
      box.x + box.width >= view.x + view.width - slip &&
      box.y + box.height >= view.y + view.height - slip
    );
  };
  /* the background is selected once the press on it was a click; a frame drawn from it selects what is on it */
  const pickGround = (key: string, press: PointerEvent): void => {
    window.addEventListener(
      'pointerup',
      event => {
        if (still(event.clientX - press.clientX, event.clientY - press.clientY)) {
          pick(key);
        }
      },
      { once: true },
    );
  };
  const isInside = (box: Box | undefined, at: Point): boolean =>
    !!box && at.x >= box.x && at.y >= box.y && at.x <= box.x + box.width && at.y <= box.y + box.height;
  /* a drag of some elements, or a click on one */
  const moving = (event: PointerEvent, keys: readonly string[], clicked: () => void): void => {
    const holder = present(plane.current, 'plane.current');
    const z = zoom();
    let m: Matrix | null = null;
    take(event);
    follow(event, holder, {
      move: (dx, dy, now) => {
        if (locked || (!m && still(dx, dy))) {
          return;
        }
        /* with Shift held only across or only down */
        const [x, y] = now.shiftKey ? (Math.abs(dx) > Math.abs(dy) ? [dx, 0] : [0, dy]) : [dx, dy];
        m = moved(x / z / page.k, y / z / page.k);
        drag({ keys, m, within: false });
      },
      up: () => {
        held.ended();
        const by = m;
        if (!by) {
          drag(null);
          clicked();
          return;
        }
        swallowClick();
        void run((now, named) => transformed(now, each(named.all(keys), by)), pickedOf(keys)).finally(() => {
          drag(null);
        });
      },
      cancel: () => {
        drag(null);
      },
    });
  };
  const pressSelect = (event: PointerEvent): void => {
    const under = hit(event);
    const found = under && !ids.includes(under.key) && isGround(document.byKey.get(under.key)) ? undefined : under;
    if (under && !found && !addsToSelection(event)) {
      pickGround(under.key, event);
    }
    if (!found) {
      if (ids.length && !addsToSelection(event) && isInside(selectedBox, placeOf(event)) && nodes.every(isThin)) {
        moving(event, ids, () => {
          pick('');
        });
        return;
      }
      if (scope) {
        leaves();
      }
      return;
    }
    if (!found.inside) {
      leaves();
    }
    if (addsToSelection(event)) {
      take(event);
      pick(pickedOf(toggled(found.inside ? ids : [], found.key)));
      swallowClick();
      return;
    }
    const among = ids.includes(found.key);
    if (!among) {
      pick(found.key);
    }
    moving(event, among ? ids : [found.key], () => {
      if (ids.length !== 1 || !among) {
        pick(found.key);
      }
    });
  };
  /* what has no fill is taken hold of anywhere within its frame once it is selected */
  const isThin = (node: SvgNode): boolean =>
    isGroup(node) || node.local === 'text' || node.local === 'use' || valueOf(document, node, 'fill') === 'none';
  /* ---- drawing something new ---- */

  const slack = 1.5 / page.k;
  /* a picture of a file of the person, put in the drawing itself, so that the drawing is one file */
  const addPicture = (at: Point): void => {
    const input = globalThis.document.createElement('input');
    input.type = 'file';
    input.accept = 'image/png,image/jpeg,image/gif,image/webp,image/avif,image/svg+xml';
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (file) {
        void pictureOf(file).then(
          ({ address, width, height }) => {
            /* no larger than half the drawing */
            const k = Math.min(1 / page.k, view.width / 2 / width, view.height / 2 / height);
            const n = (value: number): string => said(value, 3);
            const markup = `<image id="${newSvgId()}" x="${n(at.x - (width * k) / 2)}" y="${n(at.y - (height * k) / 2)}" width="${n(width * k)}" height="${n(height * k)}" href="${escaped(address)}"/>`;
            void run((now, named) => added(now, [markup], into(named)));
          },
          (error: unknown) => {
            host.problems.failed(item, saidOf(error));
          },
        );
      }
    });
    input.click();
  };
  return {
    placeOf,
    addPicture,
    view,
    slack,
    add,
    page,
    zoom,
    only,
    mode,
    run,
    focusHere,
    placedOf,
    selectedBox,
    nodes,
    toPage,
    ids,
    pressSelect,
    hit,
    onPage,
    no,
    into,
    parent,
    leaves,
    root,
    isInside,
    isGround,
    inScope,
  };
}

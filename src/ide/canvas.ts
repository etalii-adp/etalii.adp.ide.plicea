/* Canvas mode: a card per child item on an infinite plane, with pan, zoom, drag and the tweens between levels. */
import { h } from 'preact';
import { $, $$, $maybe, clamp, draw, el, hit } from '../common/dom';
import { menu } from '../common/popups';
import { personal } from '../storage';
import { Canvas, Picture, type CanvasActions } from './canvas.tsx';
import { ctx } from './explorer';
import { acceptsOf } from './kinds';
import { byId, crumbsOf, inside } from './model';
import {
  addNote,
  leaveNotes,
  noteActions,
  noteBoxes,
  noteColours,
  noteKey,
  noteSelected,
  noteViews,
  pressNote,
  selectNote,
  showNotes,
} from './notes';
import { openDoc, pick } from './open';
import { repaint, repaintAll } from './repaint';
import { keep, S } from './state';
import { act, project, refused } from './storage';
import { kindEntries, kindOf, offerFor, offers } from './toolbox';
import { curve, curveL } from './tools/shared';
import type { Item, KindName, Point, View } from './types';

/* Tweens between what the document area shows. Going into an item zooms in completely: what showed stays as a picture that grows until the item's card is all there is to see, while what the item shows, a canvas or a tool, grows out of that card. Going higher zooms out completely, which is the same played backwards: the level above starts so large that the card of what showed is all there is to see, and shrinks into place with what showed in that card. Either way what showed and what shows now move and fade as one: in the same time, at the same pace, the one going exactly as far as the other has come. Between levels beside each other there is a short move in the direction the two have on their shared ancestor's canvas, with a zoom when the target sits deeper or higher in another branch. */
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
type Scroll = [left: number, top: number];
/* card is where the card of the item is in the document area, and id the item whose card it is on the level that comes; was is the picture of what showed, and scroll how far its diagram was scrolled */
export type Tween =
  | { k: 'in'; card: Box; was: HTMLElement; scroll: Scroll }
  | { k: 'out'; id: string; was: HTMLElement | null; scroll: Scroll }
  | { k: 'move'; dx: number; dy: number; s: number };

const cardOf = (id: string, d: HTMLElement): HTMLElement | null =>
  $maybe(`.card[data-id="${id}"],.en[data-id="${id}"]`, d);
/* the transform of something that is where it belongs, written as every other one is, so a tween between the two moves and zooms evenly */
const STILL = 'translate(0px,0px) scale(1)';

/* What the document area shows now, as a picture that can stay while something else is drawn: a copy that takes no part in the page. Only an arrowhead keeps its id, which the arrows of the copy point at. */
function picture(d: HTMLElement): HTMLElement | null {
  const shown = d.firstElementChild;
  if (!(shown instanceof HTMLElement)) return null;
  const frame = el(h(Picture, null));
  const copy = shown.cloneNode(true) as HTMLElement;
  for (const e of [copy, ...$$('[id]:not(marker)', copy)]) e.removeAttribute('id');
  frame.append(copy);
  return frame;
}

/* how far the diagram the document area shows is scrolled */
const scrolled = (d: HTMLElement): Scroll => {
  const surf = $maybe('.surf', d);
  return [surf?.scrollLeft ?? 0, surf?.scrollTop ?? 0];
};
/* puts a picture over the document area, as what it showed was */
function lay(was: HTMLElement, scroll: Scroll, o: DOMRect): void {
  Object.assign(was.style, { left: `${o.left}px`, top: `${o.top}px`, width: `${o.width}px`, height: `${o.height}px` });
  document.body.append(was);
  const surf = $maybe('.surf', was);
  if (surf) {
    surf.scrollLeft = scroll[0];
    surf.scrollTop = scroll[1];
  }
}
/* the move and zoom, from its own corner, of something that is at a place in the document area, which takes a point of the area to another one at a scale */
const about = (at: Point, from: Point, to: Point, k: number): Keyframe => ({
  transformOrigin: '0 0',
  transform: `translate(${to.x - k * from.x - at.x * (1 - k)}px,${to.y - k * from.y - at.y * (1 - k)}px) scale(${k})`,
});
/* how long a tween into an item or out of one takes, and its pace: the one timing of everything that moves or fades in it */
const TIMING: KeyframeAnimationOptions = { duration: 340, easing: 'cubic-bezier(.3,0,.2,1)' };
/* Fades the picture of what showed, from all of it to nothing over all of the tween and at its pace, and takes the picture away when that is over, however it ends. The picture covers the document area, and what shows now is under it, so at every moment there is as much to see of the one as there is not of the other. */
function fade(was: HTMLElement): void {
  const over = (): void => {
    was.parentNode?.removeChild(was);
  };
  was.animate([{ opacity: 1 }, { opacity: 0 }], TIMING).finished.then(over, over);
}

/* Works out the tween from what shows to what is shown next. What shows is a level, or with fromLevel false an item in its tool, which is only zoomed out of; what is shown next is a level, or with level false an item in its tool, which is only zoomed into. Asked before the document area is drawn again, so it can still measure, and copy, what is left. Null when there is nothing to play. */
export function tween(from: Item, to: Item, d: HTMLElement, level = true, fromLevel = true): Tween | null {
  const pa = crumbsOf(from);
  const pb = crumbsOf(to);
  let i = 0;
  while (pa[i] && pa[i] === pb[i]) i++;
  const a = pa[i];
  const b = pb[i];
  const A = pa[i - 1];
  if (!a) {
    /* deeper: into the card of the item, or of the item on the way to it */
    const card = b ? cardOf(b.id, d) : null;
    const was = card && picture(d);
    if (!card || !was) return null;
    const r = card.getBoundingClientRect();
    const o = d.getBoundingClientRect();
    return {
      k: 'in',
      card: { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height },
      was,
      scroll: scrolled(d),
    };
  }
  if (!level) return null;
  /* higher: out of the card of what showed, or of the item on the way to it */
  if (!b) return { k: 'out', id: a.id, was: picture(d), scroll: scrolled(d) };
  if (!fromLevel) return null;
  const levels = A.children || [];
  const P = layoutOf(A);
  const va = P[levels.indexOf(a)];
  const vb = P[levels.indexOf(b)];
  const dx = vb.x - va.x;
  const dy = vb.y - va.y;
  const len = Math.hypot(dx, dy) || 1;
  const dd = pb.length - pa.length;
  return { k: 'move', dx: dx / len, dy: dy / len, s: dd < 0 ? 1.6 : dd > 0 ? 0.55 : a !== from ? 0.8 : 1 };
}

/* Zooms in completely. The picture of what showed lies over the document area and grows around the card until the card covers the area, fading all the way; under it, what shows now starts inside the card, as small as the card makes it, and grows with it, so at every moment it is where the card of the picture is, and as large. */
function zoomIn(t: Tween & { k: 'in' }, d: HTMLElement): void {
  const shown = d.firstElementChild;
  const copy = t.was.firstElementChild;
  if (!(shown instanceof HTMLElement) || !(copy instanceof HTMLElement)) return;
  const o = d.getBoundingClientRect();
  const W = o.width;
  const H = o.height;
  const K = Math.max(W / t.card.w, H / t.card.h);
  const card = { x: t.card.x + t.card.w / 2, y: t.card.y + t.card.h / 2 };
  const middle = { x: W / 2, y: H / 2 };
  const e = shown.getBoundingClientRect();
  lay(t.was, t.scroll, o);
  copy.animate([{ transformOrigin: '0 0', transform: STILL }, about({ x: 0, y: 0 }, card, middle, K)], TIMING);
  fade(t.was);
  shown.animate(
    [
      about({ x: e.left - o.left, y: e.top - o.top }, middle, card, 1 / K),
      { transformOrigin: '0 0', transform: STILL },
    ],
    TIMING,
  );
}

/* Zooms out completely, which is zooming in played backwards. What shows now, the level above, starts so large that the card of what showed covers the document area, and shrinks into place; over it the picture of what showed shrinks with that card, at every moment where the card is and as large, fading all the way, so the level above comes as what showed goes. False when there is no card to zoom out of, or no picture of what showed. */
function zoomOut(t: Tween & { k: 'out' }, d: HTMLElement): boolean {
  const shown = d.firstElementChild;
  const copy = t.was?.firstElementChild;
  const at = cardOf(t.id, d);
  if (!t.was || !at || !(shown instanceof HTMLElement) || !(copy instanceof HTMLElement)) return false;
  const o = d.getBoundingClientRect();
  const r = at.getBoundingClientRect();
  const W = o.width;
  const H = o.height;
  const K = Math.max(W / r.width, H / r.height);
  const card = { x: r.left - o.left + r.width / 2, y: r.top - o.top + r.height / 2 };
  const middle = { x: W / 2, y: H / 2 };
  const e = shown.getBoundingClientRect();
  lay(t.was, t.scroll, o);
  shown.animate(
    [about({ x: e.left - o.left, y: e.top - o.top }, card, middle, K), { transformOrigin: '0 0', transform: STILL }],
    TIMING,
  );
  copy.animate([{ transformOrigin: '0 0', transform: STILL }, about({ x: 0, y: 0 }, middle, card, 1 / K)], TIMING);
  fade(t.was);
  return true;
}

/* plays a tween on what the document area shows now */
export function play(t: Tween, d: HTMLElement): void {
  if (t.k === 'in') {
    zoomIn(t, d);
    return;
  }
  if (t.k === 'out' && zoomOut(t, d)) return;
  const cv = $maybe('.cv', d) || $maybe('.surf', d);
  if (!cv) return;
  const o = cv.getBoundingClientRect();
  let f: Keyframe;
  if (t.k === 'out') {
    const r = cardOf(t.id, d)?.getBoundingClientRect() ?? o;
    cv.style.transformOrigin = `${r.left + r.width / 2 - o.left}px ${r.top + r.height / 2 - o.top}px`;
    f = { transform: 'translate(0px,0px) scale(1.9)', opacity: 0.1 };
  } else {
    cv.style.transformOrigin = '50% 50%';
    f = {
      transform: `translate(${t.dx * (t.s === 1 ? 90 : 140)}px,${t.dy * (t.s === 1 ? 90 : 140)}px) scale(${t.s})`,
      opacity: 0.15,
    };
  }
  cv.animate(
    [f, { transform: STILL, opacity: 1 }],
    t.k !== 'move' ? TIMING : { duration: t.s === 1 ? 210 : 280, easing: 'cubic-bezier(.2,.7,.2,1)' },
  );
}

/* where the cards of a level are before anyone moved them: the shared layout, the places of a model's entity types, or a grid */
function defaultLayout(L: Item): Point[] {
  const children = L.children || [];
  const cols = children.length > 6 ? 4 : 3;
  const placed = children.every(q => q.ex !== undefined);
  const deep = children.some(q => q.children);
  return children.map(
    (k, i) =>
      L.shared?.get(k.id) ??
      (k.ex !== undefined && placed
        ? { x: k.ex * 1.12, y: k.ey ?? 0 }
        : { x: (i % cols) * 270, y: Math.floor(i / cols) * (deep ? 215 : 150) }),
  );
}
/* where the cards of a level are: where a person put them, and for the rest where they are by themselves */
const layoutOf = (L: Item): Point[] => {
  const places = defaultLayout(L);
  return (L.children || []).map((k, i) => L.own?.get(k.id) ?? places[i]);
};

/* The canvas the document area shows: its level and the items on it, where each card is (a copy: a card that is dragged moves here, and its place is kept when it is let go), how far the plane is moved and zoomed, whether it is being moved now, and the arrows as they were last drawn. */
interface Live {
  d: HTMLElement;
  L: Item;
  items: readonly Item[];
  pos: Point[];
  V: View;
  panning: boolean;
  paths: string[];
}
/* none while the document area shows something else; a canvas that is drawn afresh is another one */
let live: Live | null = null;

/* the arrows: the relations of a model between its entity types, or the flows of a level between its children, from card to card as large as the cards are on the page */
function edges({ d, L, items, pos }: Live): string[] {
  const cards = $$('.card', d);
  const pairs = (L.rels ?? L.flows ?? [])
    .filter(r => items.includes(r[0]) && items.includes(r[1]))
    .map((r): [number, number] => [items.indexOf(r[0]), items.indexOf(r[1])]);
  return pairs
    .filter(([a, b]) => cards[a] && cards[b])
    .map(([a, b]) => {
      const A = cards[a];
      const B = cards[b];
      const pa = pos[a];
      const pb = pos[b];
      if (Math.abs(pa.x - pb.x) < 140) {
        const dn = pb.y > pa.y;
        const x1 = pa.x + A.offsetWidth / 2;
        const y1 = pa.y + (dn ? A.offsetHeight : 0);
        const x2 = pb.x + B.offsetWidth / 2;
        const y2 = pb.y + (dn ? -3 : B.offsetHeight + 3);
        const dy = (y2 - y1) / 2;
        return `M${x1} ${y1}C${x1} ${y1 + dy} ${x2} ${y2 - dy} ${x2} ${y2}`;
      }
      return pb.x < pa.x
        ? curveL(pa.x, pa.y + A.offsetHeight / 2, pb.x + B.offsetWidth + 3, pb.y + B.offsetHeight / 2)
        : curve(pa.x + A.offsetWidth, pa.y + A.offsetHeight / 2, pb.x - 3, pb.y + B.offsetHeight / 2);
    });
}

/* Draws the canvas as it is now. The arrows follow from how large the cards turned out, so when they differ from the ones that were drawn, it is drawn once more with them. */
function paint(): void {
  const c = live;
  if (!c) return;
  const show = (): void =>
    draw(
      c.d,
      h(Canvas, {
        key: c.L.id,
        level: c.L,
        items: c.items,
        at: c.pos,
        view: c.V,
        panning: c.panning,
        paths: c.paths,
        selected: noteSelected() ? null : S.sel,
        notes: noteViews(),
        colours: noteColours(),
        noteOn: noteActions,
        animated: S.anim,
        on,
      }),
    );
  show();
  const paths = edges(c);
  if (paths.join('|') !== c.paths.join('|')) {
    c.paths = paths;
    show();
  }
}

/* shows the plane as it was moved or zoomed, and keeps that for the level */
function apply(c: Live): void {
  S.view[c.L.id] = c.V;
  keep();
  paint();
}
function fit(c: Live): void {
  const cards = $$('.card', c.d);
  const notes = noteBoxes(c.L);
  if (!cards.length && !notes.length) {
    c.V = { x: 0, y: 0, k: 1 };
    apply(c);
    return;
  }
  let x0 = 1e9;
  let y0 = 1e9;
  let x1 = -1e9;
  let y1 = -1e9;
  cards.forEach((cd, i) => {
    x0 = Math.min(x0, c.pos[i].x);
    y0 = Math.min(y0, c.pos[i].y);
    x1 = Math.max(x1, c.pos[i].x + cd.offsetWidth);
    y1 = Math.max(y1, c.pos[i].y + cd.offsetHeight);
  });
  for (const n of notes) {
    x0 = Math.min(x0, n.x);
    y0 = Math.min(y0, n.y);
    x1 = Math.max(x1, n.x + n.width);
    y1 = Math.max(y1, n.y + n.height);
  }
  const cv = $('.cv', c.d);
  const W = cv.clientWidth;
  const H = cv.clientHeight;
  const k = clamp(Math.min((W - 70) / (x1 - x0), (H - 110) / (y1 - y0)), 0.3, 1);
  c.V = { k, x: (W - (x1 - x0) * k) / 2 - x0 * k, y: (H - (y1 - y0) * k) / 2 - y0 * k };
  apply(c);
}
/* zooms around a point of the canvas, or around its middle */
function zoom(c: Live, f: number, mx?: number, my?: number): void {
  const cv = $('.cv', c.d);
  const x = mx ?? cv.clientWidth / 2;
  const y = my ?? cv.clientHeight / 2;
  const k = clamp(c.V.k * f, 0.25, 2);
  c.V = { k, x: x - ((x - c.V.x) * k) / c.V.k, y: y - ((y - c.V.y) * k) / c.V.k };
  S.viewOwn.add(c.L.id);
  apply(c);
}

/* what the pointer, the wheel, the keys and the buttons do on the canvas that shows */
const on: CanvasActions = {
  wheel: e => {
    const c = live;
    if (!c) return;
    /* the text of a note that is typed in scrolls by itself */
    if (hit(e, 'textarea')) return;
    e.preventDefault();
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    zoom(c, Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
  },
  press: e => {
    const c = live;
    if (!c || e.button) return;
    /* the bar of a note, the text that is typed in one and its checkboxes take the pointer themselves; the rest of a note is moved, resized and selected by it */
    if (hit(e, '.nbar,.nt,.md-check input')) return;
    const note = hit(e, '.note');
    if (note) {
      pressNote(e, note, e.currentTarget as HTMLElement);
      return;
    }
    const cv = e.currentTarget as HTMLElement;
    const cd = hit(e, '.card');
    const sx = e.clientX;
    const sy = e.clientY;
    const i = cd ? Number(cd.dataset.i) : -1;
    const o: Point = cd ? { ...c.pos[i] } : { x: c.V.x, y: c.V.y };
    let moved = false;
    cv.setPointerCapture(e.pointerId);
    const mv = (v: PointerEvent): void => {
      /* the canvas was drawn afresh under the pointer: what was being moved is no longer what shows */
      if (live !== c) {
        cv.removeEventListener('pointermove', mv);
        return;
      }
      const dx = v.clientX - sx;
      const dy = v.clientY - sy;
      if (!moved && Math.hypot(dx, dy) < 4) return;
      moved = true;
      if (cd) {
        c.pos[i] = { x: o.x + dx / c.V.k, y: o.y + dy / c.V.k };
        paint();
      } else {
        c.panning = true;
        c.V = { ...c.V, x: o.x + dx, y: o.y + dy };
        S.viewOwn.add(c.L.id);
        apply(c);
      }
    };
    const up = (): void => {
      cv.removeEventListener('pointermove', mv);
      if (live !== c) return;
      if (c.panning) {
        c.panning = false;
        paint();
      }
      /* a click beside everything selects no note */
      if (!cd) {
        if (!moved && noteSelected()) selectNote(null);
        return;
      }
      if (moved) {
        project.levels.setLayout(c.L, new Map(c.items.map((k, j) => [k.id, c.pos[j]]))).then(() => {
          if (live === c) paint();
        }, refused);
        return;
      }
      /* a second click on the same card within a moment goes into it */
      const k = byId(cd.dataset.id!);
      const now = Date.now();
      if (!k) return;
      if (S.lastC === k.id && now - S.lastT < 450) {
        S.lastC = null;
        openDoc(k, k.children ? 'canvas' : 'editor');
      } else {
        S.lastC = k.id;
        S.lastT = now;
        pick(k);
      }
    };
    cv.addEventListener('pointermove', mv);
    cv.addEventListener('pointerup', up, { once: true });
  },
  menu: e => {
    const c = live;
    if (!c) return;
    const cd = hit(e, '.card');
    e.preventDefault();
    const k = (cd && byId(cd.dataset.id!)) || c.L;
    if (cd) pick(k);
    menu(ctx(k), e.clientX, e.clientY);
  },
  key: e => {
    const L = live?.L;
    /* a key in a field or on a button of a note is that field's or that button's */
    if (!L || (e.target !== e.currentTarget && hit(e, 'input,textarea,button'))) return;
    if (noteKey(e)) return;
    if (e.key === 'Enter' && S.sel !== S.doc && inside(S.sel, L)) openDoc(S.sel, S.sel.children ? 'canvas' : 'editor');
    if (e.key === 'Backspace' && L.parent) openDoc(L.parent, 'canvas');
  },
  up: () => {
    const L = live?.L;
    if (L?.parent) openDoc(L.parent, 'canvas');
  },
  animate: () => {
    S.anim = !S.anim;
    paint();
    personal.set({ anim: S.anim });
  },
  zoom: by => {
    if (live) zoom(live, by);
  },
  fit: () => {
    if (live) {
      S.viewOwn.delete(live.L.id);
      fit(live);
    }
  },
  shared: () => {
    const L = live?.L;
    if (L)
      project.levels.resetLayout(L).then(() => {
        delete S.view[L.id];
        repaint('editor');
      }, refused);
  },
};

/* Draws the canvas of a level afresh: the cards where the layout has them, and the plane where it was left, or so that every card fits. */
export function renderCanvas(d: HTMLElement, L: Item): void {
  const kept = S.view[L.id];
  const c: Live = (live = {
    d,
    L,
    items: L.children || [],
    pos: layoutOf(L).map(p => ({ ...p })),
    V: kept ?? { x: 0, y: 0, k: 1 },
    panning: false,
    paths: [],
  });
  showNotes({
    level: L,
    view: () => c.V,
    cv: () => (live === c ? $maybe('.cv', d) : null),
    cards: () =>
      $$('.card', d).map((cd, i) => ({ x: c.pos[i].x, y: c.pos[i].y, width: cd.offsetWidth, height: cd.offsetHeight })),
    paint: () => {
      if (live === c) paint();
    },
  });
  /* the Toolbox offers what a canvas takes: a note, and the kinds of item its level takes */
  offers(
    offerFor(
      L,
      'Canvas',
      'the canvas',
      [
        { title: 'Canvas', entries: [{ id: 'note', label: 'Note', icon: 'note', colour: 'yellow' }] },
        { title: 'Items', entries: kindEntries(acceptsOf(L)) },
      ],
      (entry, at) => (entry === 'note' ? addNote(at) : addToCanvas(kindOf(entry), at)),
    ),
  );
  /* a view the user set by hand is left alone when only the window changed */
  S.cvFit = auto => {
    if (live === c && (!auto || !S.viewOwn.has(L.id))) fit(c);
  };
  if (kept) apply(c);
  else {
    paint();
    fit(c);
  }
}
/* the document area shows something else from here on, or with next the canvas of that level, drawn afresh */
export function leaveCanvas(next: Item | null = null): void {
  live = null;
  leaveNotes(next);
}

/* the level whose canvas shows, and none while the document area shows something else */
export const canvasLevel = (): Item | null => live?.L ?? null;

/* Puts a new item of a kind on the canvas that shows, and selects it. With a point of the page, its card goes there with its middle, as a card that a person moved; without one it goes where the layout has it, and the canvas shows all of it again. */
export async function addToCanvas(kind: KindName, at?: Point): Promise<void> {
  const L = live?.L;
  if (!L) return;
  const made = await act(project.solution.add(L, kind));
  if (!made) return;
  S.open.add(L.id);
  /* the canvas is drawn afresh, with the card of the new item on it */
  repaintAll();
  const c = live;
  const cv = c?.L === L ? $maybe('.cv', c.d) : null;
  const i = c ? c.items.indexOf(made.item) : -1;
  if (c && cv && at && i >= 0) {
    const r = cv.getBoundingClientRect();
    const card = $$('.card', c.d)[i];
    c.pos[i] = {
      x: Math.round((at.x - r.left - c.V.x) / c.V.k - (card?.offsetWidth ?? 220) / 2),
      y: Math.round((at.y - r.top - c.V.y) / c.V.k - (card?.offsetHeight ?? 80) / 2),
    };
    await project.levels.setLayout(L, new Map(c.items.map((k, j) => [k.id, c.pos[j]]))).catch(refused);
  }
  pick(made.item);
  if (live === c && c && !at) {
    S.viewOwn.delete(L.id);
    fit(c);
  }
  $maybe('.cv', c?.d)?.focus();
}
/* shows the selected item as the marked card, on the canvas that shows */
export function markCanvas(): void {
  paint();
}

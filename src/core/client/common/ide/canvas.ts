/* Canvas mode: a card per child item on an infinite plane, with pan, zoom, drag and the tweens between levels. */
import { KEYS, pressed } from '../keys';
import { h } from 'preact';
import { $, $$, $maybe, clamp, draw, elementOf, hit } from '../dom';
import { Clicks, follow, still } from '../drag';
import { menu } from '../popups';
import { Canvas, Picture } from './canvas.tsx';
import type { Arrows, CanvasActions } from './canvas-shared';
import { contextMenu } from './explorer';
import { acceptsOf, addable } from './kinds';
import { byId, crumbsOf, inside, unread } from './model';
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
import { state, toolChanged, update } from './state';
import { onAnimated, toggleAnimated } from './animated';
import { act, openedProject, refused } from './storage';
import { toolboxPart } from './given-parts';
import type { ToolboxGroup } from './types';
import { curve, curveLeft } from './tools/shared';
import { pagePortal } from './portal';
import { layoutOf } from './card-places';
import { toolHost } from './tool-host';
import type { Item, KindName, Point, View } from './types';
import { zoomedAround } from '../tool/shared/zoom';
import { addsToSelection, framesOnEmpty, menuAfterPress, movesFromAnywhere, wheelTurn } from '../tool/shared/gestures';
import {
  ARROWS,
  besideEverything,
  drawBand,
  HeldSelect,
  joined,
  RELATION,
  relationWays,
  SELECT,
  spaceHeld,
  toggled,
  wayOfKey,
} from '../tool/shared/select';
import { relate as relateFrom, thingAt } from '../tool/shared/relate';
import { present } from '../../../platform/present';
import { drop } from '../../../platform/drop';

/* Tweens between what the document area shows. Going into an item zooms in completely: what showed stays as a picture
   that grows until the item's card is all there is to see, while what the item shows, a canvas or a tool, grows out of
   that card. Going higher zooms out completely, which is the same played backwards: the level above starts so large
   that the card of what showed is all there is to see, and shrinks into place with what showed in that card. Either way
   what showed and what shows now move and fade as one: in the same time, at the same pace, the one going exactly as far
   as the other has come. Between two beside each other, levels or items in their tools alike, the document area pans
   completely, in the direction the two have on their shared ancestor's canvas: what showed stays as a picture that
   leaves the area on the one side while what shows now comes in from the other, as far apart as the area is large,
   with a zoom when the target sits deeper or higher in another branch. That takes the time and has the pace of
   zooming, and the two fade into each other all the way. */
interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
type Scroll = [left: number, top: number];
/* card is where the card of the item is in the document area, and id the item whose card it is on the level that comes;
   was is the picture of what showed, and scroll how far its diagram was scrolled */
export type Tween =
  | { kind: 'in'; card: Box; was: HTMLElement; scroll: Scroll }
  | { kind: 'out'; id: string; was: HTMLElement | null; scroll: Scroll }
  | { kind: 'move'; dx: number; dy: number; scale: number; was: HTMLElement | null; scroll: Scroll };

const cardOf = (id: string, area: HTMLElement): HTMLElement | null =>
  $maybe(`.card[data-id="${id}"],.en[data-id="${id}"]`, area);
/* the transform of something that is where it belongs, written as every other one is, so a tween between the two moves
   and zooms evenly */
const STILL = 'translate(0px,0px) scale(1)';

/* What the document area shows now, as a picture that can stay while something else is drawn: a copy that takes no part
   in the page. Only an arrowhead keeps its id, which the arrows of the copy point at. */
function picture(area: HTMLElement): HTMLElement | null {
  const shown = area.firstElementChild;
  if (!(shown instanceof HTMLElement)) {
    return null;
  }
  const frame = elementOf(h(Picture, null));
  const copy = shown.cloneNode(true) as HTMLElement;
  for (const element of [copy, ...$$('[id]:not(marker)', copy)]) {
    element.removeAttribute('id');
  }
  frame.append(copy);
  return frame;
}

/* how far the diagram the document area shows is scrolled */
const scrolled = (area: HTMLElement): Scroll => {
  const surface = $maybe('.surf', area);
  return [surface?.scrollLeft ?? 0, surface?.scrollTop ?? 0];
};
/* puts a picture over the document area, as what it showed was */
function layOver(was: HTMLElement, scroll: Scroll, rect: DOMRect): void {
  Object.assign(was.style, {
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
  });
  document.body.append(was);
  const surface = $maybe('.surf', was);
  if (surface) {
    surface.scrollLeft = scroll[0];
    surface.scrollTop = scroll[1];
  }
}
/* the move and zoom, from its own corner, of something that is at a place in the document area, which takes a point of
   the area to another one at a scale */
const about = (at: Point, from: Point, to: Point, scale: number): Keyframe => ({
  transformOrigin: '0 0',
  transform: `translate(${to.x - scale * from.x - at.x * (1 - scale)}px,${to.y - scale * from.y - at.y * (1 - scale)}px) scale(${scale})`,
});
/* how long a tween into an item or out of one takes, and its pace: the one timing of everything that moves or fades in
   it */
const TIMING: KeyframeAnimationOptions = { duration: 340, easing: 'cubic-bezier(.3,0,.2,1)' };
/* Fades the picture of what showed, from all of it to nothing over all of the tween and at its pace, and takes the
   picture away when that is over, however it ends. The picture covers the document area, and what shows now is under
   it, so at every moment there is as much to see of the one as there is not of the other. */
function fade(was: HTMLElement): void {
  const over = (): void => {
    was.parentNode?.removeChild(was);
  };
  was.animate([{ opacity: 1 }, { opacity: 0 }], TIMING).finished.then(over, over);
}

/* Works out the tween from what shows to what is shown next. What shows is a level, or an item in its tool; what is
   shown next is a level, or with level false an item in its tool, which is zoomed into and panned to, and never zoomed
   out to. Asked before the document area is drawn again, so it can still measure, and copy, what is left. Null when
   there is nothing to play. */
export function tween(from: Item, to: Item, area: HTMLElement, level = true): Tween | null {
  const fromPath = crumbsOf(from);
  const toPath = crumbsOf(to);
  let i = 0;
  while (fromPath[i] && fromPath[i] === toPath[i]) {
    i++;
  }
  const fromBranch = fromPath[i];
  const toBranch = toPath[i];
  const sharedLevel = fromPath[i - 1];
  if (!fromBranch) {
    /* deeper: into the card of the item, or of the item on the way to it */
    const card = toBranch ? cardOf(toBranch.id, area) : null;
    const was = card && picture(area);
    if (!card || !was) {
      return null;
    }
    const cardRect = card.getBoundingClientRect();
    const areaRect = area.getBoundingClientRect();
    return {
      kind: 'in',
      card: {
        x: cardRect.left - areaRect.left,
        y: cardRect.top - areaRect.top,
        width: cardRect.width,
        height: cardRect.height,
      },
      was,
      scroll: scrolled(area),
    };
  }
  /* higher: out of the card of what showed, or of the item on the way to it; an item in its tool has no cards to zoom
     out to */
  if (!toBranch) {
    return level ? { kind: 'out', id: fromBranch.id, was: picture(area), scroll: scrolled(area) } : null;
  }
  /* beside each other: a level that shows as a canvas, or an item in its tool, either way */
  const levels = sharedLevel.children || [];
  const places = layoutOf(sharedLevel);
  const fromPlace = places[levels.indexOf(fromBranch)];
  const toPlace = places[levels.indexOf(toBranch)];
  /* a tab that is no item, as the difference of a file, has no place on the canvas of a level: there is no way to go
     from it or to it, and what is shown next shows at once */
  if (!fromPlace || !toPlace) {
    return null;
  }
  const dx = toPlace.x - fromPlace.x;
  const dy = toPlace.y - fromPlace.y;
  const distance = Math.hypot(dx, dy) || 1;
  const depthChange = toPath.length - fromPath.length;
  return {
    kind: 'move',
    dx: dx / distance,
    dy: dy / distance,
    scale: depthChange < 0 ? 1.6 : depthChange > 0 ? 0.55 : fromBranch !== from ? 0.8 : 1,
    was: picture(area),
    scroll: scrolled(area),
  };
}

/* Zooms in completely. The picture of what showed lies over the document area and grows around the card until the card
   covers the area, fading all the way; under it, what shows now starts inside the card, as small as the card makes it,
   and grows with it, so at every moment it is where the card of the picture is, and as large. */
function zoomIn(motion: Tween & { kind: 'in' }, area: HTMLElement): void {
  const shown = area.firstElementChild;
  const copy = motion.was.firstElementChild;
  if (!(shown instanceof HTMLElement) || !(copy instanceof HTMLElement)) {
    return;
  }
  const areaRect = area.getBoundingClientRect();
  const width = areaRect.width;
  const height = areaRect.height;
  const scale = Math.max(width / motion.card.width, height / motion.card.height);
  const card = { x: motion.card.x + motion.card.width / 2, y: motion.card.y + motion.card.height / 2 };
  const middle = { x: width / 2, y: height / 2 };
  const shownRect = shown.getBoundingClientRect();
  layOver(motion.was, motion.scroll, areaRect);
  copy.animate([{ transformOrigin: '0 0', transform: STILL }, about({ x: 0, y: 0 }, card, middle, scale)], TIMING);
  fade(motion.was);
  shown.animate(
    [
      about({ x: shownRect.left - areaRect.left, y: shownRect.top - areaRect.top }, middle, card, 1 / scale),
      { transformOrigin: '0 0', transform: STILL },
    ],
    TIMING,
  );
}

/* Zooms out completely, which is zooming in played backwards. What shows now, the level above, starts so large that the
   card of what showed covers the document area, and shrinks into place; over it the picture of what showed shrinks with
   that card, at every moment where the card is and as large, fading all the way, so the level above comes as what
   showed goes. False when there is no card to zoom out of, or no picture of what showed. */
function zoomOut(motion: Tween & { kind: 'out' }, area: HTMLElement): boolean {
  const shown = area.firstElementChild;
  const copy = motion.was?.firstElementChild;
  const at = cardOf(motion.id, area);
  if (!motion.was || !at || !(shown instanceof HTMLElement) || !(copy instanceof HTMLElement)) {
    return false;
  }
  const areaRect = area.getBoundingClientRect();
  const cardRect = at.getBoundingClientRect();
  const width = areaRect.width;
  const height = areaRect.height;
  const scale = Math.max(width / cardRect.width, height / cardRect.height);
  const card = {
    x: cardRect.left - areaRect.left + cardRect.width / 2,
    y: cardRect.top - areaRect.top + cardRect.height / 2,
  };
  const middle = { x: width / 2, y: height / 2 };
  const shownRect = shown.getBoundingClientRect();
  layOver(motion.was, motion.scroll, areaRect);
  shown.animate(
    [
      about({ x: shownRect.left - areaRect.left, y: shownRect.top - areaRect.top }, card, middle, scale),
      { transformOrigin: '0 0', transform: STILL },
    ],
    TIMING,
  );
  copy.animate([{ transformOrigin: '0 0', transform: STILL }, about({ x: 0, y: 0 }, middle, card, 1 / scale)], TIMING);
  fade(motion.was);
  return true;
}

/* Pans completely. The picture of what showed lies over the document area and leaves it against the direction of the
   move, fading all the way; under it what shows now comes in from where that direction leads, one area further, and
   fades in as it comes. The two move the same way and as far, so they stay beside each other, as they are on the
   canvas of the level they share. False when there is no picture of what showed. */
function pan(motion: Tween & { kind: 'move' }, area: HTMLElement): boolean {
  const shown = area.firstElementChild;
  const copy = motion.was?.firstElementChild;
  if (!motion.was || !(shown instanceof HTMLElement) || !(copy instanceof HTMLElement)) {
    return false;
  }
  const areaRect = area.getBoundingClientRect();
  const far = { x: motion.dx * areaRect.width, y: motion.dy * areaRect.height };
  layOver(motion.was, motion.scroll, areaRect);
  shown.animate(
    [
      { transformOrigin: '50% 50%', transform: `translate(${far.x}px,${far.y}px) scale(${motion.scale})`, opacity: 0 },
      { transformOrigin: '50% 50%', transform: STILL, opacity: 1 },
    ],
    TIMING,
  );
  copy.animate(
    [
      { transformOrigin: '50% 50%', transform: STILL },
      { transformOrigin: '50% 50%', transform: `translate(${-far.x}px,${-far.y}px) scale(${1 / motion.scale})` },
    ],
    TIMING,
  );
  fade(motion.was);
  return true;
}

/* plays a tween on what the document area shows now */
export function play(motion: Tween, area: HTMLElement): void {
  if (motion.kind === 'in') {
    zoomIn(motion, area);
    return;
  }
  if (motion.kind === 'out' && zoomOut(motion, area)) {
    return;
  }
  if (motion.kind === 'move' && pan(motion, area)) {
    return;
  }
  const surface = $maybe('.cv', area) || $maybe('.surf', area);
  if (!surface) {
    return;
  }
  const surfaceRect = surface.getBoundingClientRect();
  let start: Keyframe;
  if (motion.kind === 'out') {
    const cardRect = cardOf(motion.id, area)?.getBoundingClientRect() ?? surfaceRect;
    surface.style.transformOrigin = `${cardRect.left + cardRect.width / 2 - surfaceRect.left}px ${cardRect.top + cardRect.height / 2 - surfaceRect.top}px`;
    start = { transform: 'translate(0px,0px) scale(1.9)', opacity: 0.1 };
  } else {
    surface.style.transformOrigin = '50% 50%';
    start = {
      transform: `translate(${motion.dx * (motion.scale === 1 ? 90 : 140)}px,${motion.dy * (motion.scale === 1 ? 90 : 140)}px) scale(${motion.scale})`,
      opacity: 0.15,
    };
  }
  surface.animate(
    [start, { transform: STILL, opacity: 1 }],
    motion.kind !== 'move' ? TIMING : { duration: motion.scale === 1 ? 210 : 280, easing: 'cubic-bezier(.2,.7,.2,1)' },
  );
}

/* The canvas the document area shows: its level and the items on it, where each card is (a copy: a card that is dragged
   moves here, and its place is kept when it is let go), how far the plane is moved and zoomed, whether it is being
   moved now, and the arrows as they were last drawn. */
interface Live {
  area: HTMLElement;
  level: Item;
  items: readonly Item[];
  places: Point[];
  view: View;
  panning: boolean;
  edges: Edge[];
  /* the arrow that is picked, by its key, and the curve of the arrow that is being drawn or changed */
  picked: string | null;
  /* an arrow that was drawn or changed and is picked before the storage has it: picked still once it is there */
  coming?: string | null;
  band: string | null;
  /* ends the watch of the level's collaboration, where it is shared */
  unwatch?: () => void;
}
/* whether a press on a card draws an arrow from it, as the Toolbox chose; it stays chosen from canvas to canvas */
let relating = false;
/* The items whose cards are selected, by their ids, with the selected item (state.selected) the last of them: a click
   selects one alone, Shift or Ctrl adds one or takes it out, and a frame drawn on the empty plane selects the cards it
   touches. What is selected anywhere else is the one item that is selected. */
let chosen: string[] = [];
const chosenNow = (): string[] =>
  state.selected && chosen.includes(state.selected.id) ? chosen : state.selected ? [state.selected.id] : [];
/* selects the cards of some items of the level that shows, the last of them as the selected item; none selects the
   level itself */
function choose(ids: readonly string[]): void {
  const canvas = live;
  if (!canvas) {
    return;
  }
  held.picked(ids.length > 0);
  chosen = [...ids];
  const last = ids.length ? byId(ids[ids.length - 1]) : null;
  if (last) {
    pick(last);
  } else if (state.selected !== canvas.level && inside(state.selected, canvas.level)) {
    pick(canvas.level);
  }
  paint();
}
/* Shift held over the canvas chooses Select for as long as it is, where Relation is chosen */
const held = new HeldSelect(() => ({
  way: relating ? RELATION : SELECT,
  locked: !live || !editable(live.level),
  busy: !!live?.band,
  choose: chooseWay,
}));
let unheld: (() => void) | null = null;
/* none while the document area shows something else; a canvas that is drawn afresh is another one */
let live: Live | null = null;

/* An arrow as it is drawn: the pair it joins by their places among the items, the key it is known by, its curve, and
   where it starts and ends on the plane. */
interface Edge {
  key: string;
  from: number;
  to: number;
  d: string;
  start: Point;
  end: Point;
}
const keyOf = (from: Item, to: Item): string => `${from.id}>${to.id}`;
/* the curve of an arrow from one box of the plane to another, and where it starts and ends */
function curveBetween(from: Point, fromSize: Size, to: Point, toSize: Size): Pick<Edge, 'd' | 'start' | 'end'> {
  if (Math.abs(from.x - to.x) < 140) {
    const downward = to.y > from.y;
    const x1 = from.x + fromSize.width / 2;
    const y1 = from.y + (downward ? fromSize.height : 0);
    const x2 = to.x + toSize.width / 2;
    const y2 = to.y + (downward ? -3 : toSize.height + 3);
    const dy = (y2 - y1) / 2;
    return {
      d: `M${x1} ${y1}C${x1} ${y1 + dy} ${x2} ${y2 - dy} ${x2} ${y2}`,
      start: { x: x1, y: y1 },
      end: { x: x2, y: y2 },
    };
  }
  if (to.x < from.x) {
    const start = { x: from.x, y: from.y + fromSize.height / 2 };
    const end = { x: to.x + toSize.width + 3, y: to.y + toSize.height / 2 };
    return { d: curveLeft(start.x, start.y, end.x, end.y), start, end };
  }
  const start = { x: from.x + fromSize.width, y: from.y + fromSize.height / 2 };
  const end = { x: to.x - 3, y: to.y + toSize.height / 2 };
  return { d: curve(start.x, start.y, end.x, end.y), start, end };
}
interface Size {
  width: number;
  height: number;
}
const sizeOf = (card: HTMLElement): Size => ({ width: card.offsetWidth, height: card.offsetHeight });

/* the arrows: the relations of a model between its entity types, or the flows of a level between its children, from
   card to card as large as the cards are on the page */
function edges({ area, level, items, places }: Live): Edge[] {
  const cards = $$('.card', area);
  return (level.relations ?? level.flows ?? [])
    .filter(rel => items.includes(rel[0]) && items.includes(rel[1]))
    .map((rel): [number, number] => [items.indexOf(rel[0]), items.indexOf(rel[1])])
    .filter(([from, to]) => cards[from] && cards[to])
    .map(([from, to]) => ({
      key: keyOf(items[from], items[to]),
      from,
      to,
      ...curveBetween(places[from], sizeOf(cards[from]), places[to], sizeOf(cards[to])),
    }));
}
/* whether the arrows of a level are its own to draw and change: those of a model are the relations of its document */
const editable = (level: Item): boolean => !level.relations && !toolboxPart().lockedBy(level);

/* Draws the canvas as it is now. The arrows follow from how large the cards turned out, so when they differ from the
   ones that were drawn, it is drawn once more with them. */
function paint(): void {
  const canvas = live;
  if (!canvas) {
    return;
  }
  /* an item shown as a note is where its note is: arrows end there, and the canvas fits it there */
  const notes = noteViews();
  for (const note of notes) {
    if (note.item && note.place !== undefined && note.place >= 0) {
      canvas.places[note.place] = { x: note.box.x, y: note.box.y };
    }
  }
  const Beside = pagePortal().views.besideOf?.(canvas.level.kind);
  const show = (): void => {
    draw(
      canvas.area,
      h(Canvas, {
        key: canvas.level.id,
        level: canvas.level,
        items: canvas.items,
        at: canvas.places,
        view: canvas.view,
        panning: canvas.panning,
        arrows: arrowsOf(canvas),
        relating: relating && editable(canvas.level),
        chosen: new Set(noteSelected() ? [] : chosenNow()),
        notes,
        colours: noteColours(),
        noteOn: noteActions,
        animated: state.animated,
        together: toolHost.collaboration.presence(canvas.level),
        beside: Beside ? h(Beside, { key: canvas.level.id, item: canvas.level, host: toolHost }) : null,
        on,
      }),
    );
  };
  show();
  const now = edges(canvas);
  const drawn = (list: Edge[]): string => list.map(edge => edge.key + edge.d).join('|');
  if (drawn(now) !== drawn(canvas.edges)) {
    canvas.edges = now;
    if (canvas.coming && now.some(edge => edge.key === canvas.coming)) {
      canvas.coming = null;
    }
    if (canvas.picked && canvas.picked !== canvas.coming && !now.some(edge => edge.key === canvas.picked)) {
      canvas.picked = null;
    }
    show();
  }
}
/* the arrows as the canvas draws them: the picked one with its ends, and the one that is being drawn */
function arrowsOf(canvas: Live): Arrows {
  const picked = canvas.edges.find(edge => edge.key === canvas.picked);
  return {
    shown: canvas.edges.map(({ key, d }) => ({ key, d })),
    picked: picked?.key ?? null,
    ends: picked && !canvas.band ? [picked.start, picked.end] : null,
    band: canvas.band,
    editable: editable(canvas.level),
  };
}

/* shows the plane as it was moved or zoomed, and keeps that for the level */
function apply(canvas: Live): void {
  update('views', all => void (all[canvas.level.id] = canvas.view));
  paint();
}
function fit(canvas: Live): void {
  /* a level whose items are on their way, or the items a card of it lists, is fitted when they are here: a view that
     fits what is drawn without them would be kept as the view of the level */
  if (unread(canvas.level) || canvas.items.some(unread)) {
    return;
  }
  const cards = $$('.card', canvas.area);
  const notes = noteBoxes(canvas.level);
  if (!cards.length && !notes.length) {
    canvas.view = { x: 0, y: 0, k: 1 };
    apply(canvas);
    return;
  }
  let left = 1e9;
  let top = 1e9;
  let right = -1e9;
  let bottom = -1e9;
  cards.forEach((card, i) => {
    left = Math.min(left, canvas.places[i].x);
    top = Math.min(top, canvas.places[i].y);
    right = Math.max(right, canvas.places[i].x + card.offsetWidth);
    bottom = Math.max(bottom, canvas.places[i].y + card.offsetHeight);
  });
  for (const note of notes) {
    left = Math.min(left, note.x);
    top = Math.min(top, note.y);
    right = Math.max(right, note.x + note.width);
    bottom = Math.max(bottom, note.y + note.height);
  }
  const surface = $('.cv', canvas.area);
  const width = surface.clientWidth;
  const height = surface.clientHeight;
  const scale = clamp(Math.min((width - 70) / (right - left), (height - 110) / (bottom - top)), 0.3, 1);
  canvas.view = {
    k: scale,
    x: (width - (right - left) * scale) / 2 - left * scale,
    y: (height - (bottom - top) * scale) / 2 - top * scale,
  };
  apply(canvas);
}
/* zooms around a point of the canvas, or around its middle */
function zoom(canvas: Live, factor: number, aroundX?: number, aroundY?: number): void {
  const surface = $('.cv', canvas.area);
  const x = aroundX ?? surface.clientWidth / 2;
  const y = aroundY ?? surface.clientHeight / 2;
  canvas.view = zoomedAround(canvas.view, factor, x, y);
  update('ownViews', set => void set.add(canvas.level.id));
  apply(canvas);
}

/* Draws an arrow from a card, or one end of an arrow to another card (common/tool/shared/relate.tsx): the curve
   follows the pointer from the card that stays (anchor), and is let go over the card it leads to (moving 'to') or
   starts at (moving 'from'). Let go over another card, the arrow is added, or was is changed into it; let go elsewhere,
   nothing changes. A press that hardly moves on a card selects it, as a click does. */
function relate(
  event: PointerEvent,
  canvas: Live,
  surface: HTMLElement,
  anchor: number,
  moving: 'from' | 'to',
  was: readonly [Item, Item] | null,
): void {
  relateFrom(event, surface, String(anchor), {
    shows: () => live === canvas,
    targetAt: (x, y) => thingAt(canvas.area, x, y, 'data-i'),
    draw: to => {
      if (!to) {
        canvas.band = null;
      } else {
        const rect = surface.getBoundingClientRect();
        const point = {
          x: (to.x - rect.left - canvas.view.x) / canvas.view.k,
          y: (to.y - rect.top - canvas.view.y) / canvas.view.k,
        };
        const size = sizeOf($$('.card', canvas.area)[anchor]);
        const none = { width: 0, height: 0 };
        canvas.band = (
          moving === 'to'
            ? curveBetween(canvas.places[anchor], size, point, none)
            : curveBetween(point, none, canvas.places[anchor], size)
        ).d;
      }
      paint();
    },
    click: () => {
      const item = canvas.items[anchor];
      if (!was && item) {
        if (clicks.second(item.id)) {
          openDoc(item, item.children ? 'canvas' : 'editor');
        } else {
          choose([item.id]);
        }
      }
    },
    done: target => {
      const other = Number(target);
      const pair =
        moving === 'to' ? [canvas.items[anchor], canvas.items[other]] : [canvas.items[other], canvas.items[anchor]];
      /* the level may have been drawn again while the arrow was drawn, as once the storage told of a change: the arrow
         is picked where it is drawn now */
      const shown = (): Live => (live?.level.id === canvas.level.id ? live : canvas);
      const key = keyOf(pair[0], pair[1]);
      shown().picked = shown().coming = key;
      shown().band = null;
      if (live === shown()) {
        paint();
      }
      const before = was ? ([was[0].id, was[1].id] as const) : null;
      void act(openedProject().levels.setFlow(canvas.level, before, [pair[0].id, pair[1].id])).then(done => {
        const now = shown();
        /* refused: it does not come */
        if (!done && now.coming === key) {
          if (now.picked === key) {
            now.picked = null;
          }
          now.coming = null;
        }
        if (live === now) {
          paint();
        }
      });
    },
  });
}
/* A click beside everything (besideEverything): lets go of the note that is selected, where one is, and else of the
   cards, so that the Properties show the level again. */
function letGo(canvas: Live): void {
  if (live !== canvas) {
    return;
  }
  if (noteSelected()) {
    selectNote(null);
  } else if (chosenNow().some(id => canvas.items.some(item => item.id === id))) {
    choose([]);
  }
}
/* Draws a frame from a press on the empty plane, and selects the cards it touches, beside what is selected with Shift
   or Ctrl held (gestures.ts); a click there lets go of the note that is selected, or else selects no card. */
function frame(event: PointerEvent, canvas: Live, surface: HTMLElement): void {
  drawBand(
    event,
    surface,
    () => $maybe('.plane', canvas.area),
    (found, adds, moved) => {
      held.ended();
      if (live !== canvas) {
        return;
      }
      /* a click beside everything lets go of the note that is selected, where one is, and else of the cards */
      if (!moved && !adds) {
        letGo(canvas);
        return;
      }
      if (adds) {
        if (found.length) {
          choose(joined(chosenNow(), found));
        }
      } else if (found.length || chosenNow().some(id => canvas.items.some(item => item.id === id))) {
        choose(found);
      }
    },
  );
}

/* The canvas that a press on canvas goes on with: the one that shows, also where the same level was drawn afresh
   meanwhile, as it is several times while its project is still being read and whenever the storage tells of a change;
   null where the document area shows something else. A drag that began a moment before is not dropped by that. */
const goingOn = (canvas: Live): Live | null => (live?.level.id === canvas.level.id ? live : null);
/* what a press that is held does to the canvas of its level: whether it moves the plane, and where the cards it drags
   are; the same level drawn afresh meanwhile shows them so as well */
let holding: { level: string; panning: boolean; places: ReadonlyMap<string, Point> } | null = null;

/* moves the plane along with the pointer from a press, and keeps where it was left for the level; a right click that
   did not move opens the menu still */
function panFrom(event: PointerEvent, canvas: Live): void {
  const surface = event.currentTarget as HTMLElement;
  const start: Point = { x: canvas.view.x, y: canvas.view.y };
  let moved = false;
  const menu = menuAfterPress(event);
  follow(event, surface, {
    move: (dx, dy) => {
      const now = goingOn(canvas);
      if (!now) {
        return false;
      }
      if (!moved && still(dx, dy)) {
        return;
      }
      moved = true;
      now.panning = true;
      holding = { level: now.level.id, panning: true, places: new Map() };
      now.view = { ...now.view, x: start.x + dx, y: start.y + dy };
      update('ownViews', set => void set.add(now.level.id));
      apply(now);
    },
    up: () => {
      menu(moved);
      holding = null;
      const now = goingOn(canvas);
      if (!now?.panning) {
        return;
      }
      now.panning = false;
      paint();
    },
    cancel: () => {
      holding = null;
      menu(moved);
    },
  });
}

/* the clicks on the cards, to tell a double click */
const clicks = new Clicks();
/* what the pointer, the wheel, the keys and the buttons do on the canvas that shows */
/* moving between levels animated or not: the button at the bottom right of the canvas and the View menu say the same,
   and the canvas shows it as it is now (animated.ts) */
export { toggleAnimated };
onAnimated(() => {
  paint();
});

/* The keys of the canvas that are no command of a card's menu: those of a note that is selected, Delete and Escape of
   an arrow that is picked, the key of a way, Escape that selects nothing, the arrows that move the selected cards by
   one, by ten with Shift, and Backspace that goes up a level. Answers whether it took the press. */
function key(event: KeyboardEvent): boolean {
  const level = live?.level;
  if (!level) {
    return false;
  }
  if (noteKey(event)) {
    return true;
  }
  const canvas = present(live, 'live');
  const picked = canvas.edges.find(edge => edge.key === canvas.picked);
  if (picked && pressed(event, KEYS.remove)) {
    canvas.picked = null;
    const was = [canvas.items[picked.from].id, canvas.items[picked.to].id] as const;
    void act(openedProject().levels.setFlow(level, was, null)).then(() => {
      paint();
    });
    return true;
  }
  if (picked && event.key === 'Escape') {
    canvas.picked = null;
    paint();
    return true;
  }
  const way = editable(level) && wayOfKey(event, CANVAS_WAYS);
  if (way) {
    chooseWay(way);
    return true;
  }
  const selected = chosenNow().filter(id => canvas.items.some(item => item.id === id));
  if (event.key === 'Escape' && selected.length) {
    choose([]);
    return true;
  }
  const arrow = !event.ctrlKey && !event.metaKey && !event.altKey && ARROWS[event.key];
  if (arrow && selected.length && !toolboxPart().lockedBy(level)) {
    const far = event.shiftKey ? 10 : 1;
    for (const id of selected) {
      const j = canvas.items.findIndex(item => item.id === id);
      canvas.places[j] = { x: canvas.places[j].x + arrow[0] * far, y: canvas.places[j].y + arrow[1] * far };
    }
    paint();
    openedProject()
      .levels.setLayout(level, new Map(canvas.items.map((item, j) => [item.id, canvas.places[j]])))
      .then(() => {
        if (live === canvas) {
          paint();
        }
      }, refused);
    return true;
  }
  if (event.key === 'Backspace' && !event.ctrlKey && !event.altKey && level.parent) {
    openDoc(level.parent, 'canvas');
    return true;
  }
  return false;
}

const on: CanvasActions = {
  wheel: event => {
    const canvas = live;
    if (!canvas) {
      return;
    }
    /* the text of a note that is typed in scrolls by itself */
    if (hit(event, 'textarea')) {
      return;
    }
    event.preventDefault();
    const turn = wheelTurn(event);
    if (turn.does === 'move') {
      canvas.view = { ...canvas.view, x: canvas.view.x + turn.dx, y: canvas.view.y + turn.dy };
      update('ownViews', set => void set.add(canvas.level.id));
      apply(canvas);
      return;
    }
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    zoom(canvas, turn.factor, event.clientX - rect.left, event.clientY - rect.top);
  },
  hover: inside => {
    held.over(inside);
  },
  press: event => {
    const canvas = live;
    /* the button that moves the canvas (gestures.ts) moves the plane from anywhere; a right click that did not move
       opens the menu still */
    if (!canvas) {
      return;
    }
    if (event.button && movesFromAnywhere(event, false)) {
      event.preventDefault();
      panFrom(event, canvas);
      return;
    }
    if (event.button) {
      return;
    }
    /* the bar of a note, the text that is typed in one and its checkboxes take the pointer themselves; the rest of a
       note is moved, resized and selected by it */
    if (hit(event, '.nbar,.nt,.md-check input')) {
      return;
    }
    const note = hit(event, '.note');
    /* with the relation tool chosen, an arrow is drawn from an item that shows as a note as from its card */
    if (note?.dataset.i && relating && editable(canvas.level) && !addsToSelection(event)) {
      relate(event, canvas, event.currentTarget as HTMLElement, Number(note.dataset.i), 'to', null);
      return;
    }
    if (note) {
      pressNote(event, note, event.currentTarget as HTMLElement);
      return;
    }
    const surface = event.currentTarget as HTMLElement;
    /* an end of the arrow that is picked is dragged to another card; an arrow is picked by a click on it */
    const end = hit(event, '.cv-end');
    const picked = canvas.edges.find(edge => edge.key === canvas.picked);
    if (end && picked) {
      const was = [canvas.items[picked.from], canvas.items[picked.to]] as const;
      if (end.dataset.end === 'to') {
        relate(event, canvas, surface, picked.from, 'to', was);
      } else {
        relate(event, canvas, surface, picked.to, 'from', was);
      }
      return;
    }
    const arrow = hit(event, '.hit');
    if (arrow) {
      canvas.picked = arrow.dataset.arrow ?? null;
      if (noteSelected()) {
        selectNote(null);
      }
      paint();
      surface.focus();
      return;
    }
    if (canvas.picked) {
      canvas.picked = null;
      paint();
    }
    const card = hit(event, '.card');
    const i = card ? Number(card.dataset.i) : -1;
    const adding = addsToSelection(event);
    /* with the relation tool chosen, an arrow is drawn from the card that is pressed */
    if (card && relating && editable(canvas.level) && !adding) {
      relate(event, canvas, surface, i, 'to', null);
      return;
    }
    /* with Shift or Ctrl held a card is added to what is selected, or taken out */
    if (card && adding) {
      if (noteSelected()) {
        selectNote(null);
      }
      choose(toggled(chosenNow(), present(card.dataset.id, 'card.dataset.id')));
      return;
    }
    /* the empty plane draws a frame that selects, or moves the plane as the Canvas settings say; with Space held it
       moves the plane */
    if (!card) {
      if (framesOnEmpty(event, spaceHeld())) {
        frame(event, canvas, surface);
      } else {
        /* a click there lets go of what is selected as a frame's click does (besideEverything) */
        besideEverything(event, () => {
          letGo(canvas);
        });
        panFrom(event, canvas);
      }
      return;
    }
    /* a card that is selected moves with every other selected one; another one is selected alone once it moves */
    const id = present(card.dataset.id, 'card.dataset.id');
    const among = chosenNow().includes(id);
    /* the cards that move, by their items' ids, and where each was: the same level drawn afresh meanwhile has them in
       places of its own */
    const moving = new Map(
      (among ? chosenNow() : [id])
        .map(one => [one, canvas.items.findIndex(item => item.id === one)] as const)
        .filter(([, j]) => j >= 0)
        .map(([one, j]) => [one, { ...canvas.places[j] }]),
    );
    let moved = false;
    const move = (dx: number, dy: number): boolean => {
      /* the document area shows something else: what was being moved no longer shows */
      const now = goingOn(canvas);
      if (!now) {
        return false;
      }
      if (!moved && still(dx, dy)) {
        return true;
      }
      if (!moved && !among) {
        choose([id]);
      }
      moved = true;
      const places = new Map(
        [...moving].map(([one, start]) => [one, { x: start.x + dx / now.view.k, y: start.y + dy / now.view.k }]),
      );
      holding = { level: now.level.id, panning: false, places };
      now.items.forEach((item, j) => {
        const place = places.get(item.id);
        if (place) {
          now.places[j] = place;
        }
      });
      paint();
      return true;
    };
    const up = (): void => {
      holding = null;
      const now = goingOn(canvas);
      if (!now) {
        return;
      }
      if (moved) {
        openedProject()
          .levels.setLayout(now.level, new Map(now.items.map((item, j) => [item.id, now.places[j]])))
          .then(() => {
            if (live === now) {
              paint();
            }
          }, refused);
        return;
      }
      /* a second click on the same card within a moment goes into it */
      const child = byId(id);
      if (!child) {
        return;
      }
      if (clicks.second(child.id)) {
        openDoc(child, child.children ? 'canvas' : 'editor');
      } else {
        choose([child.id]);
      }
    };
    follow(event, surface, { move, up, cancel: () => void (holding = null) });
  },
  menu: event => {
    const canvas = live;
    if (!canvas) {
      return;
    }
    /* an item that shows as a note has the menu of the item, as its card has */
    const card = hit(event, '.card') ?? hit(event, '.note[data-of]');
    event.preventDefault();
    const item = (card && byId(card.dataset.id ?? present(card.dataset.of, 'card.dataset.of'))) || canvas.level;
    if (card && !chosenNow().includes(item.id)) {
      choose([item.id]);
    }
    menu(contextMenu(item), event.clientX, event.clientY);
  },
  keys: {
    /* the commands of the one card that is selected, as its menu has them, unless an arrow is picked */
    commands: () => {
      /* a note that is selected has the keys, as Enter types in it (notes.ts, noteKey) */
      if (noteSelected()) {
        return [];
      }
      const canvas = live;
      const chosen = chosenNow().filter(id => canvas?.items.some(item => item.id === id));
      const item = chosen.length === 1 && !canvas?.edges.some(edge => edge.key === canvas.picked) && byId(chosen[0]);
      return item ? contextMenu(item) : [];
    },
    keys: event => key(event),
  },
  up: () => {
    const level = live?.level;
    if (level?.parent) {
      openDoc(level.parent, 'canvas');
    }
  },
  animate: () => {
    toggleAnimated();
  },
  zoom: by => {
    if (live) {
      zoom(live, by);
    }
  },
  fit: () => {
    const shown = live;
    if (shown) {
      update('ownViews', set => void set.delete(shown.level.id));
      fit(shown);
    }
  },
  shared: () => {
    const level = live?.level;
    if (level) {
      openedProject()
        .levels.resetLayout(level)
        .then(() => {
          update('views', all => {
            drop(all, level.id);
          });
          /* the Properties say where the settings are from, which is its .adp alone from now on */
          toolChanged({ view: true, sheet: true });
        }, refused);
    }
  },
  share: () => {
    const level = live?.level;
    if (level) {
      void act(openedProject().levels.shareLayout(level)).then(() => {
        toolChanged();
      });
    }
  },
};

/* the ways to work on a canvas whose arrows are its own: select and move, or draw arrows between its items
   (common/tool/shared/select.ts, as every canvas has them) */
const CANVAS_WAYS: readonly ToolboxGroup[] = relationWays(
  'Click an item or an arrow to select it, Shift-click to add to the selection, drag over the empty canvas to select with a frame, drag what is selected to move it, and drag with the right button or with Space held to move around',
  'Drag from one item to another to draw an arrow between them; drag an end of a selected arrow to another item to change it',
);
function chooseWay(way: string): void {
  if ((way === RELATION) === relating) {
    return;
  }
  relating = way === RELATION;
  toolChanged();
}

/* Draws the canvas of a level afresh: the cards where the layout has them, and the plane where it was left, or so that
   every card fits. */
export function renderCanvas(area: HTMLElement, level: Item): void {
  const kept = state.views[level.id];
  /* the arrow that is picked stays so where the same level is drawn again, as once the storage told of a change */
  const again = carried?.level === level.id ? carried : undefined;
  carried = null;
  const going = holding?.level === level.id ? holding : null;
  const items = level.children || [];
  const canvas: Live = (live = {
    area,
    level,
    items,
    places: layoutOf(level).map((point, i) => ({ ...(going?.places.get(items[i]?.id) ?? point) })),
    view: kept ?? { x: 0, y: 0, k: 1 },
    panning: going?.panning ?? false,
    edges: [],
    picked: again?.picked ?? null,
    coming: again?.coming ?? null,
    band: null,
  });
  showNotes({
    level,
    view: () => canvas.view,
    surface: () => (live === canvas ? $maybe('.cv', area) : null),
    cards: () =>
      $$('.card', area).map((card, i) => ({
        x: canvas.places[i].x,
        y: canvas.places[i].y,
        width: card.offsetWidth,
        height: card.offsetHeight,
      })),
    paint: () => {
      if (live === canvas) {
        paint();
      }
    },
  });
  unheld ??= held.attach();
  /* who takes part in it is drawn again whenever that changes, where it is shared */
  canvas.unwatch = toolHost.collaboration.watch(level, () => {
    if (live === canvas) {
      paint();
    }
  });
  /* the Toolbox offers what a canvas takes: a note, and the kinds of item its level takes */
  toolboxPart().show(
    toolboxPart().offerFor(
      level,
      'Canvas',
      'the canvas',
      [
        { title: 'Canvas', entries: [{ id: 'note', label: 'Note', icon: 'note', colour: 'yellow' }] },
        { title: 'Items', entries: toolboxPart().kindEntries(addable(acceptsOf(level))) },
      ],
      (entry, at) => (entry === 'note' ? addNote(at) : addToCanvas(toolboxPart().kindOf(entry), at)),
      undefined,
      editable(level) ? { groups: CANVAS_WAYS, chosen: relating ? RELATION : SELECT, choose: chooseWay } : undefined,
    ),
  );
  /* a view the user set by hand is left alone when only the window changed */
  state.fitCanvas = auto => {
    if (live === canvas && (!auto || !state.ownViews.has(level.id))) {
      fit(canvas);
    }
  };
  if (kept) {
    apply(canvas);
  } else {
    paint();
    fit(canvas);
  }
}
/* the document area shows something else from here on, or with next the canvas of that level, drawn afresh */
let carried: { level: string; picked: string | null; coming?: string | null } | null = null;
/* Leaves the canvas that shows, keeping what was picked where the next item is the same level. */
export function leaveCanvas(next: Item | null = null): void {
  carried = live && next?.id === live.level.id ? { level: next.id, picked: live.picked, coming: live.coming } : null;
  live?.unwatch?.();
  live = null;
  unheld?.();
  unheld = null;
  leaveNotes(next);
}

/* the level whose canvas shows, and none while the document area shows something else */
export const canvasLevel = (): Item | null => live?.level ?? null;

/* Puts a new item of a kind on the canvas that shows, and selects it. With a point of the page, its card goes there
   with its middle, as a card that a person moved; without one it goes where the layout has it, and the canvas shows all
   of it again. */
export async function addToCanvas(kind: KindName, at?: Point): Promise<void> {
  const level = live?.level;
  if (!level) {
    return;
  }
  /* where the keys went when it was asked for: the canvas takes them at the end only where nothing else took them
     while the item was made, such as another entry of the Toolbox */
  const keysWere = document.activeElement;
  const made = await act(openedProject().solution.add(level, kind));
  if (!made) {
    return;
  }
  update('expanded', set => void set.add(level.id));
  /* the canvas is drawn afresh, with the card of the new item on it */
  toolChanged({ view: true, sheet: true });
  const canvas = live;
  const surface = canvas?.level === level ? $maybe('.cv', canvas.area) : null;
  const i = canvas ? canvas.items.indexOf(made.item) : -1;
  if (canvas && surface && at && i >= 0) {
    const surfaceRect = surface.getBoundingClientRect();
    const card = $$('.card', canvas.area)[i];
    canvas.places[i] = {
      x: Math.round((at.x - surfaceRect.left - canvas.view.x) / canvas.view.k - (card?.offsetWidth ?? 220) / 2),
      y: Math.round((at.y - surfaceRect.top - canvas.view.y) / canvas.view.k - (card?.offsetHeight ?? 80) / 2),
    };
    await openedProject()
      .levels.setLayout(level, new Map(canvas.items.map((item, j) => [item.id, canvas.places[j]])))
      .catch(refused);
  }
  pick(made.item);
  if (live === canvas && canvas && !at) {
    update('ownViews', set => void set.delete(level.id));
    fit(canvas);
  }
  if (document.activeElement === keysWere || document.activeElement === document.body) {
    $maybe('.cv', canvas?.area)?.focus();
  }
}
/* shows the selected item as the marked card, on the canvas that shows */
export function markCanvas(): void {
  paint();
}

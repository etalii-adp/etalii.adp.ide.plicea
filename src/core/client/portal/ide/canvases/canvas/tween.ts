/* The movement between two levels of the hierarchy, as zooming in and out. */
import { $$, $maybe, elementOf } from '../../../dom';
import { h } from 'preact';
import { Picture } from '../canvas.tsx';
import type { Item, Point } from '../../types';
import { crumbsOf } from '../../model/shown-items';
import { layoutOf } from '../card-places';
import { nth } from '../../../../../platform/present';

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
  const sharedLevel = nth(fromPath, i - 1);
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
  const levels = sharedLevel.children ?? [];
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
  const surface = $maybe('.cv', area) ?? $maybe('.surf', area);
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

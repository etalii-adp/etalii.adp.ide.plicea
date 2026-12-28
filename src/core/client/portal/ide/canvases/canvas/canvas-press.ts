/* What a press on the canvas does. */
import { type Live, sizeOf, curveBetween, clicks, keyOf, editable } from './edges';
import type { Item, Point } from '../../types';
import { relate as relateFrom, thingAt } from '../../../tool/kit/relate';
import { onCanvas, paint, choose, held, letGo, chosenNow, goingOn, apply } from './canvas-now';
import { nth, present } from '../../../../../platform/present';
import { $$, $maybe, hit } from '../../../dom';
import { openDoc } from '../../open';
import { act, openedProject, refused } from '../../storage';
import { drawBand, besideEverything } from '../../../tool/kit/controls/select';
import { joined, toggled, spaceHeld } from '../../../tool/kit/controls/select/held-select';
import { menuAfterPress, movesFromAnywhere, addsToSelection, framesOnEmpty } from '../../../tool/kit/controls/gestures';
import { follow, still } from '../../../drag';
import { update } from '../../state';
import { pressNote } from '../notes/press-note';
import { noteSelected } from '../notes/note-views';
import { selectNote } from '../notes/note-actions';
import { byId } from '../../model';

/* Draws an arrow from a card, or one end of an arrow to another card (portal/tool/kit/relate.tsx): the curve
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
    shows: () => onCanvas.live === canvas,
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
        const size = sizeOf(nth($$('.card', canvas.area), anchor));
        const none = { width: 0, height: 0 };
        canvas.band = (
          moving === 'to'
            ? curveBetween(nth(canvas.places, anchor), size, point, none)
            : curveBetween(point, none, nth(canvas.places, anchor), size)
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
        moving === 'to'
          ? [nth(canvas.items, anchor), nth(canvas.items, other)]
          : [nth(canvas.items, other), nth(canvas.items, anchor)];
      /* the level may have been drawn again while the arrow was drawn, as once the storage told of a change: the arrow
         is picked where it is drawn now */
      const shown = (): Live => (onCanvas.live?.level.id === canvas.level.id ? onCanvas.live : canvas);
      const key = keyOf(nth(pair, 0), nth(pair, 1));
      shown().picked = shown().coming = key;
      shown().band = null;
      if (onCanvas.live === shown()) {
        paint();
      }
      const before = was ? ([was[0].id, was[1].id] as const) : null;
      void act(openedProject().levels.setFlow(canvas.level, before, [nth(pair, 0).id, nth(pair, 1).id])).then(done => {
        const now = shown();
        /* refused: it does not come */
        if (!done && now.coming === key) {
          if (now.picked === key) {
            now.picked = null;
          }
          now.coming = null;
        }
        if (onCanvas.live === now) {
          paint();
        }
      });
    },
  });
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
      if (onCanvas.live !== canvas) {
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
      onCanvas.holding = { level: now.level.id, panning: true, places: new Map() };
      now.view = { ...now.view, x: start.x + dx, y: start.y + dy };
      update('ownViews', set => void set.add(now.level.id));
      apply(now);
    },
    up: () => {
      menu(moved);
      onCanvas.holding = null;
      const now = goingOn(canvas);
      if (!now?.panning) {
        return;
      }
      now.panning = false;
      paint();
    },
    cancel: () => {
      onCanvas.holding = null;
      menu(moved);
    },
  });
}

/* What a press on the canvas does: it moves the plane, frames, selects, moves cards, or draws an arrow. */
export function press(event: PointerEvent): void {
  const canvas = onCanvas.live;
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
  if (note?.dataset.i && onCanvas.relating && editable(canvas.level) && !addsToSelection(event)) {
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
    const was = [nth(canvas.items, picked.from), nth(canvas.items, picked.to)] as const;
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
  if (card && onCanvas.relating && editable(canvas.level) && !adding) {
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
      .map(([one, j]) => [one, { ...nth(canvas.places, j) }]),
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
    onCanvas.holding = { level: now.level.id, panning: false, places };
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
    onCanvas.holding = null;
    const now = goingOn(canvas);
    if (!now) {
      return;
    }
    if (moved) {
      openedProject()
        .levels.setLayout(now.level, new Map(now.items.map((item, j) => [item.id, nth(now.places, j)])))
        .then(() => {
          if (onCanvas.live === now) {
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
  follow(event, surface, { move, up, cancel: () => void (onCanvas.holding = null) });
}

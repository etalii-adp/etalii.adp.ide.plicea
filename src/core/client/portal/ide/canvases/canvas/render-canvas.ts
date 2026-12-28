/* Draws the canvas of a level: its items, choosing, moving, linking and zooming. */
import { state, toolChanged, update } from '../../state';
import { byId } from '../../model';
import { openDoc, pick } from '../../open';
import { inside, unread } from '../../model/shown-items';
import {
  HeldSelect,
  RELATION,
  SELECT,
  joined,
  spaceHeld,
  toggled,
  wayOfKey,
} from '../../../tool/kit/controls/select/held-select';
import {
  CANVAS_WAYS,
  type Edge,
  type Live,
  arrowsOf,
  clicks,
  curveBetween,
  edges,
  editable,
  keyOf,
  sizeOf,
} from './edges';
import {
  addNote,
  leaveNotes,
  noteActions,
  noteKey,
  noteSelected,
  noteViews,
  pressNote,
  selectNote,
  showNotes,
} from '../notes/press-note';
import { pagePortal } from '../../window/portal';
import { $, $$, $maybe, clamp, draw, hit } from '../../../dom';
import { h } from 'preact';
import { Canvas } from '../canvas.tsx';
import { noteColours } from '../notes';
import { toolHost } from '../../tool-host';
import { noteBoxes } from '../notes/free-place';
import { zoomedAround } from '../../../tool/kit/controls/zoom';
import type { Item, KindName, Point } from '../../types';
import { relate as relateFrom, thingAt } from '../../../tool/kit/relate';
import { act, openedProject, refused } from '../../storage';
import { ARROWS, besideEverything, drawBand } from '../../../tool/kit/controls/select';
import {
  addsToSelection,
  framesOnEmpty,
  menuAfterPress,
  movesFromAnywhere,
  wheelTurn,
} from '../../../tool/kit/controls/gestures';
import { follow, still } from '../../../drag';
import { nth, present } from '../../../../../platform/present';
import { pressed } from '../../../keys';
import { KEYS } from '../../../keys/default-keys';
import { toolboxPart } from '../../window/given-parts';
import type { CanvasActions } from '../canvas-shared';
import { menu } from '../../../dialogs/popups';
import { contextMenu } from '../../tree/explorer/render-explorer';
import { toggleAnimated } from '../animated';
import { drop } from '../../../../../platform/drop';
import { layoutOf } from '../card-places';
import { acceptsOf, addable } from '../../kinds';

/* whether a press on a card draws an arrow from it, as the Toolbox chose; it stays chosen from canvas to canvas */
let relating = false;
/* The items whose cards are selected, by their ids, with the selected item (state.selected) the last of them: a click
   selects one alone, Shift or Ctrl adds one or takes it out, and a frame drawn on the empty plane selects the cards it
   touches. What is selected anywhere else is the one item that is selected. */
let chosen: string[] = [];
const chosenNow = (): string[] => (chosen.includes(state.selected.id) ? chosen : [state.selected.id]);
/* selects the cards of some items of the level that shows, the last of them as the selected item; none selects the
   level itself */
function choose(ids: readonly string[]): void {
  const canvas = live;
  if (!canvas) {
    return;
  }
  held.picked(ids.length > 0);
  chosen = [...ids];
  const last = ids.length ? byId(nth(ids, ids.length - 1)) : null;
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

/* Draws the canvas as it is now. The arrows follow from how large the cards turned out, so when they differ from the
   ones that were drawn, it is drawn once more with them. */
export function paint(): void {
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
    left = Math.min(left, nth(canvas.places, i).x);
    top = Math.min(top, nth(canvas.places, i).y);
    right = Math.max(right, nth(canvas.places, i).x + card.offsetWidth);
    bottom = Math.max(bottom, nth(canvas.places, i).y + card.offsetHeight);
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
      const shown = (): Live => (live?.level.id === canvas.level.id ? live : canvas);
      const key = keyOf(nth(pair, 0), nth(pair, 1));
      shown().picked = shown().coming = key;
      shown().band = null;
      if (live === shown()) {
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
    const was = [nth(canvas.items, picked.from).id, nth(canvas.items, picked.to).id] as const;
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
      canvas.places[j] = { x: nth(canvas.places, j).x + arrow[0] * far, y: nth(canvas.places, j).y + arrow[1] * far };
    }
    paint();
    openedProject()
      .levels.setLayout(level, new Map(canvas.items.map((item, j) => [item.id, nth(canvas.places, j)])))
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
          .levels.setLayout(now.level, new Map(now.items.map((item, j) => [item.id, nth(now.places, j)])))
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
    const item = (card && byId(card.dataset.id ?? present(card.dataset.of, 'card.dataset.of'))) ?? canvas.level;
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
      const item =
        chosen.length === 1 && !canvas?.edges.some(edge => edge.key === canvas.picked) && byId(nth(chosen, 0));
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
  const items = level.children ?? [];
  const canvas: Live = (live = {
    area,
    level,
    items,
    places: layoutOf(level).map((point, i) => ({ ...(going?.places.get(items[i]?.id ?? '') ?? point) })),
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
        x: nth(canvas.places, i).x,
        y: nth(canvas.places, i).y,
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
let carried: { level: string; picked: string | null; coming?: string | null | undefined } | null = null;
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
      .levels.setLayout(level, new Map(canvas.items.map((item, j) => [item.id, nth(canvas.places, j)])))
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

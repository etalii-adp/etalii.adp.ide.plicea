/* Docks and tool windows, laid out as a JetBrains IDE lays them out: tool windows are docked at the left, the right and
   the bottom, and every side has two groups, of which each shows one tool window. So a side shows two at once: one
   above the other at the left and the right, and one beside the other at the bottom. A tool window is shown and
   hidden by its button on a stripe, and moved to another place by the menu of its header or by dragging its button
   to where the buttons of that place are. */
import { h } from 'preact';
import { $, $$, clamp, draw, elementOf } from '../../dom';
import { follow, still } from '../../drag';
import { menu } from '../../dialogs/popups';
import { Panel, Stripe } from './docks.tsx';
import type { StripeButton, StripeGroup } from './docks-shared';
import { pageParts } from './given-parts';
import { pagePortal } from './portal';
import { comesForward, defaultLayout, moveTo, PLACE_NAMES, PLACES, PLACES_OF } from './places';
import { state, update } from '../state';
import type { DockId, PanelId, PlaceId } from '../types';
import { present } from '../../../../platform/present';
import { drop } from '../../../../platform/drop';
import { namesIn } from '../../../../platform/fields';

/* the tool windows: title and icon */
export const PANELS: Record<PanelId, [title: string, icon: string]> = {
  explorer: ['Explorer', 'folder'],
  commit: ['Commit', 'commit'],
  properties: ['Properties', 'props'],
  toolbox: ['Toolbox', 'toolbox'],
  problems: ['Problems', 'warning'],
  agent: ['Agent', 'bot'],
  git: ['Git', 'branch'],
  debug: ['Debug', 'bug'],
  console: ['Console', 'terminal'],
};
const everyPanel = namesIn(PANELS);
/* the tool windows the page has (portal.ts); those a tool draws, only where the page was given that tool (page-parts.ts) */
const drawnByTools = (): ReadonlySet<string> =>
  new Set(pageParts().flatMap(one => (one.drawn ?? []).map(drawn => drawn.window)));
const OF_TOOLS: ReadonlySet<PanelId> = new Set<PanelId>([
  'git',
  'commit',
  'problems',
  'properties',
  'agent',
  'debug',
  'console',
]);
export const panelIds = (): PanelId[] =>
  everyPanel.filter(id => pagePortal().panels.includes(id) && (!OF_TOOLS.has(id) || drawnByTools().has(id)));
const docks = namesIn(PLACES_OF);
/* how large the first group of a side is while both of its groups show, once the splitter between them was dragged;
   until then they share the side in halves */
const first: Partial<Record<DockId, number>> = {};
/* how small a group may be made, in pixels */
const LEAST = 80;

/* What a tool window that shows as a document of the document area needs of it (window-documents.ts), handed here
   once the page mounts it, so that the docks import nothing of opening, which imports them: whether a tool window can
   show as one, showing it as one, opening and closing its tab, and taking it back to the docks. */
export interface AsDocument {
  offered: (id: PanelId) => boolean;
  enter: (id: PanelId) => void;
  open: (id: PanelId) => void;
  close: (id: PanelId) => void;
  leave: (id: PanelId) => void;
  shows: (id: PanelId) => boolean;
}
let asDocument: AsDocument | null = null;
export const documentsAre = (given: AsDocument): void => void (asDocument = given);
/* whether a tool window shows as a document of the document area, in place of its place among the docks */
export const inDocument = (id: PanelId): boolean => !!asDocument && state.windowDocuments.includes(id);
/* whether a tool window is in sight: in its place, or as the document that shows */
export const isShown = (id: PanelId): boolean =>
  inDocument(id) ? present(asDocument, 'asDocument').shows(id) : state.active[state.docks[id]] === id;

/* the menu of a tool window, in its header and on its button of a stripe: the place it goes to, the document area
   where it can show as a document, and in or out of sight */
const whereTo = (id: PanelId, x: number, y: number): void => {
  const shown = isShown(id);
  const asOne = inDocument(id);
  menu(
    [
      { heading: 'Move ' + PANELS[id][0] + ' to' },
      /* every place by its icon, as a JetBrains IDE shows them; the place it is at is not one to go to */
      ...PLACES.map(place => ({
        label: PLACE_NAMES[place],
        icon: 'place-' + place,
        disabled: !asOne && state.docks[id] === place,
        action: () => {
          move(id, place);
        },
      })),
      !!asDocument?.offered(id) && {
        label: 'Document Panel',
        icon: 'place-document',
        disabled: asOne,
        action: () => {
          present(asDocument, 'asDocument').enter(id);
        },
      },
      '-',
      {
        label: shown ? 'Hide' : 'Show',
        action: () => {
          toggle(id);
        },
      },
    ],
    x,
    y,
  );
};
const under = (id: PanelId, button: HTMLElement): void => {
  const rect = button.getBoundingClientRect();
  whereTo(id, rect.left - 120, rect.bottom + 3);
};
/* the element of each tool window; it is made once, and moves from place to place with what was drawn in it */
export const panelElements = Object.fromEntries(
  everyPanel.map(id => [
    id,
    elementOf(
      h(Panel, {
        id,
        title: PANELS[id][0],
        hide: () => {
          toggle(id);
        },
        more: button => {
          under(id, button);
        },
      }),
    ),
  ]),
) as Record<PanelId, HTMLElement>;
/* where a tool window draws its content */
export const body = (id: PanelId): HTMLElement => $('.pb', panelElements[id]);

/* a button of a stripe that was dragged is not clicked as well */
let dragged = false;
/* A button of a stripe is pressed: once the pointer goes further than a click does, the tool window is dragged, the
   stripes show the places it can go to, and it goes to the one it is let go over. */
function grab(id: PanelId, event: PointerEvent): void {
  if (event.button !== 0) {
    return;
  }
  const button = event.currentTarget as HTMLElement;
  let over: HTMLElement | null = null;
  let dragging = false;
  const mark = (to: HTMLElement | null): void => {
    over?.classList.remove('over');
    over = to;
    over?.classList.add('over');
  };
  const done = (): void => {
    mark(null);
    button.classList.remove('drag');
    for (const stripe of $$('.stripe')) {
      stripe.classList.remove('dropping');
    }
  };
  follow(event, button, {
    move: (dx, dy, moved) => {
      if (!dragging && still(dx, dy)) {
        return;
      }
      if (!dragging) {
        dragging = true;
        button.classList.add('drag');
        for (const stripe of $$('.stripe')) {
          stripe.classList.add('dropping');
        }
      }
      const under = document.elementFromPoint(moved.clientX, moved.clientY)?.closest<HTMLElement>('[data-place]');
      if (under !== over) {
        mark(under ?? null);
      }
    },
    up: () => {
      const place = over?.dataset.place as PlaceId | undefined;
      done();
      if (!dragging) {
        return;
      }
      dragged = true;
      setTimeout(() => (dragged = false));
      if (place) {
        move(id, place);
      }
    },
    cancel: done,
  });
}

/* A place that shows a tool window the page has no more shows the first other one docked there; where there is none it
   stays the one that shows, so that it is in sight again once the page has it again. The Console does not come in its
   place: it shows once something is started. */
export function leaveGone(): void {
  const have = panelIds();
  for (const place of PLACES) {
    const id = state.active[place];
    const other =
      id && !have.includes(id) && have.find(one => comesForward(one) && state.docks[one] === place && !inDocument(one));
    if (other) {
      update('active', all => void (all[place] = other));
    }
  }
}

/* shows the sides that have a tool window to show, with every tool window in the place it belongs to */
export function layout(): void {
  /* a place shows only a tool window this page has: the Git window a layout kept is not there without git's tool */
  const have = new Set<string>(panelIds());
  const shows = (place: PlaceId): boolean =>
    !!state.active[place] && have.has(present(state.active[place], 'state.active[place]'));
  for (const dock of docks) {
    const [one, other] = PLACES_OF[dock];
    const [up, low] = [shows(one), shows(other)];
    const box = $('#dock-' + dock);
    box.hidden = !up && !low;
    box.classList.toggle('both', up && low);
    $(`[data-split="${dock}"]`).hidden = !up && !low;
    $(`[data-between="${dock}"]`).hidden = !(up && low);
    $('#place-' + one).hidden = !up;
    $('#place-' + other).hidden = !low;
    $('#place-' + one).style.flex = up && low && first[dock] ? `0 0 ${first[dock]}px` : '';
  }
  for (const id of panelIds()) {
    /* one that shows as a document is where the document area put it, and in no place of the docks */
    if (inDocument(id)) {
      if (panelElements[id].parentElement?.classList.contains('dock-g')) {
        panelElements[id].remove();
      }
      continue;
    }
    const place = state.docks[id];
    panelElements[id].classList.remove('as-document');
    /* one that is in its place stays there: put there again, all that scrolls in it would be back at its start */
    if (panelElements[id].parentElement !== $('#place-' + place)) {
      $('#place-' + place).append(panelElements[id]);
    }
    panelElements[id].hidden = state.active[place] !== id;
  }
  /* one the page has no more is in no place */
  for (const id of everyPanel) {
    if (!have.has(id)) {
      panelElements[id].remove();
    }
  }
  drawStripes();
  requestAnimationFrame(() => state.fitCanvas?.(true));
}
/* The stripes: the buttons of the tool windows, each on where its tool window is in sight. They are drawn by
   themselves as well, as when the document that shows changed, which may be a tool window that shows as one. */
export function drawStripes(): void {
  const group = (place: PlaceId): StripeGroup => ({
    place,
    title: PLACE_NAMES[place],
    buttons: panelIds()
      .filter(id => state.docks[id] === place)
      .map((id): StripeButton => ({ id, title: PANELS[id][0], icon: PANELS[id][1], on: isShown(id) })),
  });
  const toggled = (id: string): void => {
    if (!dragged) {
      toggle(id as PanelId);
    }
  };
  const grabbed = (id: string, event: PointerEvent): void => {
    grab(id as PanelId, event);
  };
  const asked = (id: string, event: MouseEvent): void => {
    whereTo(id as PanelId, event.clientX, event.clientY);
  };
  /* a stripe has the two groups of its side at its top, and at its bottom the group of the bottom that is on its side */
  draw(
    $('#stripe-l'),
    h(Stripe, {
      top: group('left-top'),
      split: group('left-bottom'),
      bottom: group('bottom-left'),
      toggle: toggled,
      grab: grabbed,
      more: asked,
    }),
  );
  draw(
    $('#stripe-r'),
    h(Stripe, {
      top: group('right-top'),
      split: group('right-bottom'),
      bottom: group('bottom-right'),
      toggle: toggled,
      grab: grabbed,
      more: asked,
    }),
  );
}
/* Shows a panel where it is hidden and hides it where it shows. */
export function toggle(id: PanelId): void {
  /* one that shows as a document opens its tab, or closes it where it is the document that shows */
  if (inDocument(id)) {
    isShown(id) ? present(asDocument, 'asDocument').close(id) : present(asDocument, 'asDocument').open(id);
    return;
  }
  const place = state.docks[id];
  update('active', all => void (all[place] = state.active[place] === id ? null : id));
  layout();
}
/* Shows a panel, in its dock or as the document it is shown as. */
export function show(id: PanelId): void {
  if (inDocument(id)) {
    present(asDocument, 'asDocument').open(id);
    return;
  }
  update('active', all => void (all[state.docks[id]] = id));
  layout();
}
/* moves a tool window to another place and shows it there; the place it leaves shows another of its own */
export function move(id: PanelId, place: PlaceId): void {
  /* one that shows as a document leaves the document area for the place, and shows there */
  if (inDocument(id)) {
    present(asDocument, 'asDocument').leave(id);
    if (state.docks[id] === place) {
      show(id);
      return;
    }
  }
  if (state.docks[id] === place) {
    return;
  }
  moveTo(state.docks, state.active, id, place);
  layout();
}
/* puts every tool window back where a new window has it, in sides and groups of the size they start with */
export function resetLayout(): void {
  for (const id of state.windowDocuments) {
    asDocument?.leave(id);
  }
  const [dock, act] = defaultLayout();
  state.docks = dock;
  state.active = act;
  for (const side of docks) {
    $('#dock-' + side).style.width = '';
    $('#dock-' + side).style.height = '';
    drop(first, side);
  }
  layout();
}

/* puts the tool windows in their places, and wires the splitters: the ones beside a side, and the ones between the two
   groups of a side */
export function mountDocks(): void {
  for (const id of panelIds()) {
    $('#place-' + state.docks[id]).append(panelElements[id]);
  }
  $$('.split').forEach(split => {
    split.addEventListener('pointerdown', event => {
      const dock = split.dataset.split as DockId;
      const box = $('#dock-' + dock);
      const width = box.offsetWidth;
      const height = box.offsetHeight;
      follow(event, split, {
        move: (dx, dy) => {
          if (dock === 'left') {
            box.style.width = clamp(width + dx, 180, 640) + 'px';
          }
          if (dock === 'right') {
            box.style.width = clamp(width - dx, 200, 640) + 'px';
          }
          if (dock === 'bottom') {
            box.style.height = clamp(height - dy, 110, 620) + 'px';
          }
        },
      });
    });
  });
  $$('.split-in').forEach(split => {
    split.addEventListener('pointerdown', event => {
      const dock = split.dataset.between as DockId;
      const across = dock === 'bottom';
      const [box, group] = [$('#dock-' + dock), $('#place-' + PLACES_OF[dock][0])];
      const [was, whole] = across ? [group.offsetWidth, box.offsetWidth] : [group.offsetHeight, box.offsetHeight];
      follow(event, split, {
        move: (dx, dy) => {
          first[dock] = clamp(was + (across ? dx : dy), LEAST, Math.max(LEAST, whole - LEAST));
          group.style.flex = `0 0 ${first[dock]}px`;
        },
      });
    });
  });
}

/* Draws the canvas of a level: its items, choosing, moving, linking and zooming. */
import { state, toolChanged, update } from '../../state';
import { byId } from '../../model';
import { openDoc, pick } from '../../open';
import { RELATION, SELECT } from '../../../tool/kit/controls/select/held-select';
import { CANVAS_WAYS, type Live, editable } from './edges';
import { $$, $maybe, hit } from '../../../dom';
import { toolHost } from '../../tool-host';
import type { Item, KindName, Point } from '../../types';
import { act, openedProject, refused } from '../../storage';
import { wheelTurn } from '../../../tool/kit/controls/gestures';
import { nth, present } from '../../../../../platform/present';
import { toolboxPart } from '../../window/given-parts';
import type { CanvasActions } from '../canvas-shared';
import { menu } from '../../../dialogs/popups';
import { contextMenu } from '../../tree/explorer/render-explorer';
import { toggleAnimated } from '../animated';
import { drop } from '../../../../../platform/drop';
import { layoutOf } from '../card-places';
import { acceptsOf, addable } from '../../kinds';
import { leaveNotes, noteSelected, showNotes } from '../notes/note-views';
import { addNote } from '../notes/note-actions';
import { onCanvas, paint, choose, held, chosenNow, apply, chooseWay, zoom, fit } from './canvas-now';
import { press } from './canvas-press';
import { key } from './canvas-keys';

const on: CanvasActions = {
  wheel: event => {
    const canvas = onCanvas.live;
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
  press,
  menu: event => {
    const canvas = onCanvas.live;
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
      const canvas = onCanvas.live;
      const chosen = chosenNow().filter(id => canvas?.items.some(item => item.id === id));
      const item =
        chosen.length === 1 && !canvas?.edges.some(edge => edge.key === canvas.picked) && byId(nth(chosen, 0));
      return item ? contextMenu(item) : [];
    },
    keys: event => key(event),
  },
  up: () => {
    const level = onCanvas.live?.level;
    if (level?.parent) {
      openDoc(level.parent, 'canvas');
    }
  },
  animate: () => {
    toggleAnimated();
  },
  zoom: by => {
    if (onCanvas.live) {
      zoom(onCanvas.live, by);
    }
  },
  fit: () => {
    const shown = onCanvas.live;
    if (shown) {
      update('ownViews', set => void set.delete(shown.level.id));
      fit(shown);
    }
  },
  shared: () => {
    const level = onCanvas.live?.level;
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
    const level = onCanvas.live?.level;
    if (level) {
      void act(openedProject().levels.shareLayout(level)).then(() => {
        toolChanged();
      });
    }
  },
};

/* Draws the canvas of a level afresh: the cards where the layout has them, and the plane where it was left, or so that
   every card fits. */
export function renderCanvas(area: HTMLElement, level: Item): void {
  onCanvas.actions = on;
  const kept = state.views[level.id];
  /* the arrow that is picked stays so where the same level is drawn again, as once the storage told of a change */
  const again = onCanvas.carried?.level === level.id ? onCanvas.carried : undefined;
  onCanvas.carried = null;
  const going = onCanvas.holding?.level === level.id ? onCanvas.holding : null;
  const items = level.children ?? [];
  const canvas: Live = (onCanvas.live = {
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
    surface: () => (onCanvas.live === canvas ? $maybe('.cv', area) : null),
    cards: () =>
      $$('.card', area).map((card, i) => ({
        x: nth(canvas.places, i).x,
        y: nth(canvas.places, i).y,
        width: card.offsetWidth,
        height: card.offsetHeight,
      })),
    paint: () => {
      if (onCanvas.live === canvas) {
        paint();
      }
    },
  });
  onCanvas.unheld ??= held.attach();
  /* who takes part in it is drawn again whenever that changes, where it is shared */
  canvas.unwatch = toolHost.collaboration.watch(level, () => {
    if (onCanvas.live === canvas) {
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
      editable(level)
        ? { groups: CANVAS_WAYS, chosen: onCanvas.relating ? RELATION : SELECT, choose: chooseWay }
        : undefined,
    ),
  );
  /* a view the user set by hand is left alone when only the window changed */
  state.fitCanvas = auto => {
    if (onCanvas.live === canvas && (!auto || !state.ownViews.has(level.id))) {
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
/* Leaves the canvas that shows, keeping what was picked where the next item is the same level. */
export function leaveCanvas(next: Item | null = null): void {
  onCanvas.carried =
    onCanvas.live && next?.id === onCanvas.live.level.id
      ? { level: next.id, picked: onCanvas.live.picked, coming: onCanvas.live.coming }
      : null;
  onCanvas.live?.unwatch?.();
  onCanvas.live = null;
  onCanvas.unheld?.();
  onCanvas.unheld = null;
  leaveNotes(next);
}

/* the level whose canvas shows, and none while the document area shows something else */
export const canvasLevel = (): Item | null => onCanvas.live?.level ?? null;

/* Puts a new item of a kind on the canvas that shows, and selects it. With a point of the page, its card goes there
   with its middle, as a card that a person moved; without one it goes where the layout has it, and the canvas shows all
   of it again. */
export async function addToCanvas(kind: KindName, at?: Point): Promise<void> {
  const level = onCanvas.live?.level;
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
  const canvas = onCanvas.live;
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
  if (onCanvas.live === canvas && canvas && !at) {
    update('ownViews', set => void set.delete(level.id));
    fit(canvas);
  }
  if (document.activeElement === keysWere || document.activeElement === document.body) {
    $maybe('.cv', canvas?.area)?.focus();
  }
}

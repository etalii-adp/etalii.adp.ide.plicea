/* The canvas that shows: what a person is doing on it, how it is drawn, fitted, zoomed and chosen on. */

import { type Live, editable, arrowsOf, edges, type Edge } from './edges';
import type { CanvasActions } from '../canvas-shared';
import type { Point } from '../../types';
import { state, update, toolChanged } from '../../state';
import { byId } from '../../model';
import { nth, present } from '../../../../../platform/present';
import { pick } from '../../open';
import { inside, unread } from '../../model/shown-items';
import { HeldSelect, RELATION, SELECT } from '../../../tool/kit/controls/select/held-select';
import { noteViews, noteSelected } from '../notes/note-views';
import { pagePortal } from '../../window/portal';
import { draw, $$, $, clamp } from '../../../dom';
import { h } from 'preact';
import { Canvas } from '../canvas.tsx';
import { noteColours } from '../notes';
import { noteActions, selectNote } from '../notes/note-actions';
import { toolHost } from '../../tool-host';
import { noteBoxes } from '../notes/free-place';
import { zoomedAround } from '../../../tool/kit/controls/zoom';
interface OnCanvasState {
  /* whether a press on a card draws an arrow from it, as the Toolbox chose; it stays chosen from canvas to canvas */
  relating: boolean;
  /* The items whose cards are selected, by their ids, with the selected item (state.selected) the last of them: a click
   selects one alone, Shift or Ctrl adds one or takes it out, and a frame drawn on the empty plane selects the cards it
   touches. What is selected anywhere else is the one item that is selected. */
  chosen: string[];
  unheld: (() => void) | null;
  /* none while the document area shows something else; a canvas that is drawn afresh is another one */
  live: Live | null;
  /* what the canvas asks for, which render-canvas.ts gives when it draws one */
  actions: CanvasActions | undefined;
  /* what a press that is held does to the canvas of its level: whether it moves the plane, and where the cards it drags
   are; the same level drawn afresh meanwhile shows them so as well */
  holding: { level: string; panning: boolean; places: ReadonlyMap<string, Point> } | null;
  /* the document area shows something else from here on, or with next the canvas of that level, drawn afresh */
  carried: { level: string; picked: string | null; coming?: string | null | undefined } | null;
}

/* The canvas that shows, and what a person is doing on it. */
export const onCanvas: OnCanvasState = {
  relating: false,
  chosen: [],
  unheld: null,
  live: null,
  actions: undefined,
  holding: null,
  carried: null,
};

export const chosenNow = (): string[] =>
  onCanvas.chosen.includes(state.selected.id) ? onCanvas.chosen : [state.selected.id];

/* selects the cards of some items of the level that shows, the last of them as the selected item; none selects the
   level itself */
export function choose(ids: readonly string[]): void {
  const canvas = onCanvas.live;
  if (!canvas) {
    return;
  }
  held.picked(ids.length > 0);
  onCanvas.chosen = [...ids];
  const last = ids.length ? byId(nth(ids, ids.length - 1)) : null;
  if (last) {
    pick(last);
  } else if (state.selected !== canvas.level && inside(state.selected, canvas.level)) {
    pick(canvas.level);
  }
  paint();
}

/* Shift held over the canvas chooses Select for as long as it is, where Relation is chosen */
export const held = new HeldSelect(() => ({
  way: onCanvas.relating ? RELATION : SELECT,
  locked: !onCanvas.live || !editable(onCanvas.live.level),
  busy: !!onCanvas.live?.band,
  choose: chooseWay,
}));

/* Draws the canvas as it is now. The arrows follow from how large the cards turned out, so when they differ from the
   ones that were drawn, it is drawn once more with them. */
export function paint(): void {
  const canvas = onCanvas.live;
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
        relating: onCanvas.relating && editable(canvas.level),
        chosen: new Set(noteSelected() ? [] : chosenNow()),
        notes,
        colours: noteColours(),
        noteOn: noteActions,
        animated: state.animated,
        together: toolHost.collaboration.presence(canvas.level),
        beside: Beside ? h(Beside, { key: canvas.level.id, item: canvas.level, host: toolHost }) : null,
        on: present(onCanvas.actions, 'the actions of the canvas'),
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
export function apply(canvas: Live): void {
  update('views', all => void (all[canvas.level.id] = canvas.view));
  paint();
}

/* Moves and zooms the plane so that every card and note shows. */
export function fit(canvas: Live): void {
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
export function zoom(canvas: Live, factor: number, aroundX?: number, aroundY?: number): void {
  const surface = $('.cv', canvas.area);
  const x = aroundX ?? surface.clientWidth / 2;
  const y = aroundY ?? surface.clientHeight / 2;
  canvas.view = zoomedAround(canvas.view, factor, x, y);
  update('ownViews', set => void set.add(canvas.level.id));
  apply(canvas);
}

/* A click beside everything (besideEverything): lets go of the note that is selected, where one is, and else of the
   cards, so that the Properties show the level again. */
export function letGo(canvas: Live): void {
  if (onCanvas.live !== canvas) {
    return;
  }
  if (noteSelected()) {
    selectNote(null);
  } else if (chosenNow().some(id => canvas.items.some(item => item.id === id))) {
    choose([]);
  }
}

/* The canvas that a press on canvas goes on with: the one that shows, also where the same level was drawn afresh
   meanwhile, as it is several times while its project is still being read and whenever the storage tells of a change;
   null where the document area shows something else. A drag that began a moment before is not dropped by that. */
export const goingOn = (canvas: Live): Live | null =>
  onCanvas.live?.level.id === canvas.level.id ? onCanvas.live : null;

/* Chooses what a press on a card does: select it, or draw an arrow from it. */
export function chooseWay(way: string): void {
  if ((way === RELATION) === onCanvas.relating) {
    return;
  }
  onCanvas.relating = way === RELATION;
  toolChanged();
}

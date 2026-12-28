/* Where the tool windows are, as a JetBrains IDE has it: they are docked at the left, the right and the bottom, and
   every side has two groups, so there are six places. A place shows one of its tool windows at a time, and a side
   shows both of its places at once. This is the layout as plain data; docks.ts puts it on the page. */
import type { DockId, PanelId, PlaceId } from '../types';
import { namesIn } from '../../../../platform/fields';

/* the place each tool window is docked at, and the tool window each place shows */
export type Docked = Record<PanelId, PlaceId>;
export type Shown = Record<PlaceId, PanelId | null>;

/* the two places of each side, the first above or left of the second, and all six in the order a menu names them */
export const PLACES_OF: Readonly<Record<DockId, readonly [PlaceId, PlaceId]>> = {
  left: ['left-top', 'left-bottom'],
  bottom: ['bottom-left', 'bottom-right'],
  right: ['right-top', 'right-bottom'],
};
export const PLACES: readonly PlaceId[] = Object.values(PLACES_OF).flat();
/* what a place is called, as the menu that moves a tool window names it */
export const PLACE_NAMES: Record<PlaceId, string> = {
  'left-top': 'Left Top',
  'left-bottom': 'Left Bottom',
  'bottom-left': 'Bottom Left',
  'bottom-right': 'Bottom Right',
  'right-top': 'Right Top',
  'right-bottom': 'Right Bottom',
};
/* The layout a new window starts with: the Toolbox shows over the Properties, so what can be added and what the
   selection is like are in sight together. */
const DOCKS: Docked = {
  explorer: 'left-top',
  commit: 'left-top',
  toolbox: 'right-top',
  problems: 'right-top',
  agent: 'right-top',
  properties: 'right-bottom',
  git: 'bottom-left',
  debug: 'bottom-right',
  console: 'bottom-left',
};
const ACTIVE: Shown = {
  'left-top': 'explorer',
  'left-bottom': null,
  'bottom-left': 'git',
  'bottom-right': null,
  'right-top': 'toolbox',
  'right-bottom': 'properties',
};
export const defaultLayout = (): [Docked, Shown] => [{ ...DOCKS }, { ...ACTIVE }];

const isPlace = (place: unknown): place is PlaceId => PLACES.includes(place as PlaceId);
/* The layout of a window from what was kept of it: where each tool window was docked, and what each place showed
   ('' for nothing). A tool window nothing was kept of is where a new window has it, and a place shows only a tool
   window that is docked there. What was kept before a side had two groups names sides, which are no places and say
   nothing of the group a tool window belongs to: nothing is taken from it, so such a layout starts anew. */
export function layoutFrom(
  docks: Readonly<Record<string, string>>,
  active: Readonly<Record<string, string>>,
): [Docked, Shown] {
  const [docked, shown] = defaultLayout();
  for (const id of namesIn(docked)) {
    if (isPlace(docks[id])) {
      docked[id] = docks[id];
    }
  }
  for (const place of PLACES) {
    const id = active[place] as PanelId | undefined;
    if (place in active) {
      shown[place] = id && docked[id] === place ? id : null;
    } else if (shown[place] && docked[shown[place]] !== place) {
      shown[place] = null;
    }
  }
  return [docked, shown];
}
/* whether a tool window may show by itself in a place that another left: the Console shows once something is started */
export const comesForward = (id: PanelId): boolean => id !== 'console';
/* Moves a tool window to another place and shows it there; the place it leaves shows the first of the tool windows
   that stay, or nothing. */
export function moveTo(docked: Docked, shown: Shown, id: PanelId, place: PlaceId): void {
  const before = docked[id];
  if (before === place) {
    return;
  }
  docked[id] = place;
  if (shown[before] === id) {
    shown[before] = namesIn(docked).find(other => comesForward(other) && docked[other] === before) ?? null;
  }
  shown[place] = id;
}

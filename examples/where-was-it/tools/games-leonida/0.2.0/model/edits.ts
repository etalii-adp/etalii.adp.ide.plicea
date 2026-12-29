/* What changes a map: the page and the agent make every change with these, so that both do the same. */

import { sketch } from './sketch';
import { newShortGuid } from '../../../../../core/platform/ids';
import {
  type At,
  emptyDocument,
  type Height,
  type Land,
  type Place,
  type Question,
  type Region,
  type Route,
  TALL,
  type ToolDocument,
  WIDTH,
} from '../document';
import type { Spot } from './shapes';
import { type By, inOrder } from './travel';

/** A document as it is read, with what a person left out of the file. */
export const whole = (doc: Partial<ToolDocument> | null | undefined): ToolDocument => ({ ...emptyDocument(), ...doc });
/** A place on the sketch, to a hundredth of a step and never beside it. */
export const onSketch = ([x, y]: Spot): At => [
  Math.round(Math.max(0, Math.min(WIDTH, x)) * 100) / 100,
  Math.round(Math.max(0, Math.min(TALL, y)) * 100) / 100,
];
/* a name nobody has yet: Viewpoint, Viewpoint 2 */
function free(name: string, taken: ReadonlyArray<{ readonly name: string }>): string {
  const has = (one: string): boolean => taken.some(other => other.name === one);
  let [out, count] = [name, 1];
  while (has(out)) {
    out = `${name} ${++count}`;
  }
  return out;
}
export type PlaceGiven = Omit<Partial<Place>, 'id'> & Pick<Place, 'name' | 'kind' | 'at'>;
/** Puts a find on the map, under a name no other has. */
export function addPlace(doc: ToolDocument, given: PlaceGiven): Place {
  const place: Place = {
    id: newShortGuid(),
    sure: 'seen',
    ...given,
    name: free(given.name.trim() || 'Find', doc.places),
    at: onSketch(given.at),
  };
  doc.places.push(place);
  return place;
}
type Clearable<T> = { [K in keyof T]?: T[K] | undefined };
/** Changes a part of the map; a value that is emptied, and may be left out, is taken away. */
function set<T extends { id: string }>(list: T[], id: string, to: Clearable<Omit<T, 'id'>>): void {
  const one = list.find(held => held.id === id);
  if (one) {
    for (const [name, value] of Object.entries(to)) {
      if (value === undefined || value === '' || (Array.isArray(value) && !value.length)) {
        Reflect.deleteProperty(one, name);
      } else {
        Reflect.set(one, name, value);
      }
    }
  }
}
export const setPlace = (doc: ToolDocument, id: string, to: Clearable<Omit<Place, 'id'>>): void => {
  set(doc.places, id, { ...to, ...(to.at ? { at: onSketch(to.at) } : {}) });
};
/** Says how high the ground is at a place. */
export function addHeight(doc: ToolDocument, at: Spot, meters: number, sure: Height['sure'] = 'seen'): Height {
  const height: Height = { id: newShortGuid(), at: onSketch(at), meters, sure };
  doc.heights.push(height);
  return height;
}
export const setHeight = (doc: ToolDocument, id: string, to: Clearable<Omit<Height, 'id'>>): void => {
  set(doc.heights, id, { ...to, ...(to.at ? { at: onSketch(to.at) } : {}) });
};
export const setRegion = (doc: ToolDocument, id: string, to: Clearable<Omit<Region, 'id'>>): void => {
  set(doc.regions, id, { ...to, ...(to.at ? { at: onSketch(to.at) } : {}) });
};
/** Puts one point of a shore elsewhere. */
export function moveShore(doc: ToolDocument, id: string, point: number, to: Spot): void {
  const land = doc.land.find(one => one.id === id);
  if (land?.shore[point]) {
    land.shore[point] = onSketch(to);
  }
}
/** A route along some places, in the order that goes the least back and forth where it is not said. */
export function addRoute(doc: ToolDocument, ids: readonly string[], by: By, name = '', ordered = false): Route {
  const places = ids.flatMap(id => doc.places.find(one => one.id === id) ?? []);
  const stops = (ordered ? places : inOrder(places)).map(one => ({ place: one.id }));
  const last = stops.at(-1)?.place;
  const called = name.trim() || `To ${places.find(one => one.id === last)?.name ?? 'somewhere'}`;
  const route: Route = { id: newShortGuid(), name: free(called, doc.routes), by, stops };
  doc.routes.push(route);
  return route;
}
export const setRoute = (doc: ToolDocument, id: string, to: Clearable<Omit<Route, 'id'>>): void => {
  set(doc.routes, id, to);
};
/** Keeps a question, once. */
export function keepQuestion(doc: ToolDocument, ask: string, name = ''): Question {
  const had = doc.questions.find(one => one.ask === ask.trim());
  if (had) {
    return had;
  }
  const question = { id: newShortGuid(), name: free(name.trim() || ask.trim(), doc.questions), ask: ask.trim() };
  doc.questions.push(question);
  return question;
}
/** Takes parts of the map away; a route no longer stops at a place that is gone. */
export function remove(doc: ToolDocument, ids: readonly string[]): void {
  const stays = (one: { readonly id: string }): boolean => !ids.includes(one.id);
  doc.places = doc.places.filter(stays);
  doc.heights = doc.heights.filter(stays);
  doc.regions = doc.regions.filter(stays);
  doc.land = doc.land.filter(stays);
  doc.questions = doc.questions.filter(stays);
  doc.routes = doc.routes
    .filter(stays)
    .map(one => ({ ...one, stops: one.stops.filter(stop => !stop.place || !ids.includes(stop.place)) }));
}
/** Moves parts of the map by as much as they were dragged. */
export function moveBy(doc: ToolDocument, ids: readonly string[], dx: number, dy: number): void {
  for (const one of [...doc.places, ...doc.heights, ...doc.regions]) {
    if (ids.includes(one.id)) {
      one.at = onSketch([one.at[0] + dx, one.at[1] + dy]);
    }
  }
}
/** The places a route stops at, without those that are gone. */
export const stopsOf = (doc: Pick<ToolDocument, 'places'>, route: Pick<Route, 'stops'>): Spot[] =>
  route.stops.flatMap(stop => {
    const at = stop.place ? doc.places.find(one => one.id === stop.place)?.at : stop.at;
    return at ? [at] : [];
  });

/** Lays a base map under the map, or takes it away: its folder, and where the sketch lies on it. */
export function setBase(
  doc: ToolDocument,
  to: { folder: string; origin: readonly [number, number]; wide: number } | undefined,
): void {
  if (!to) {
    delete (doc as { base?: string }).base;
    delete (doc as { origin?: unknown }).origin;
    return;
  }
  /* the sketch a map starts with makes way for the base map; what a person drew themselves stays */
  const { land, regions } = sketch();
  const shape = (lands: readonly Land[], parts: readonly Region[]): string =>
    JSON.stringify([lands.map(one => [one.name, one.shore]), parts.map(one => [one.name, one.at, one.reach])]);
  if (shape(doc.land, doc.regions) === shape(land, regions)) {
    doc.land = [];
    doc.regions = [];
  }
  Object.assign(doc, { base: to.folder, origin: [to.origin[0], to.origin[1]], wide: to.wide });
}

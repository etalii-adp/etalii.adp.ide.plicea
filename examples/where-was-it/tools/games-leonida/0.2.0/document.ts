/* What Leonida Scout keeps of a map: the land somebody sketched, how high it is where somebody measured or guessed, the
   finds, the routes and the questions that are kept. While it is open every place is [x, y] on the sketch: x goes east from
   0 to 1000 and y goes south from 0 to 1430. How far that is in the game is said once, by wide; a map that says where
   its sketch lies in the game (origin) is written with the places in the meters of the game (disk/disk.ts). */
import type { By } from './model/travel';
import type { Kind } from './model/kinds';

export type At = [x: number, y: number];
/** How sure somebody is: seen it, heard of it, or only a sketch of what might be there. */
export type Sure = 'seen' | 'heard' | 'sketch';

/** A piece of land, or a lake in it, by the points of its shore. */
export interface Land {
  id: string;
  name: string;
  lake?: boolean;
  shore: At[];
  /** Whether the shore is drawn exactly through its points, as one of a base map is, and not rounded as a sketch is. */
  exact?: boolean;
}
/** A part of the state, by its middle and how far it reaches. */
export interface Region {
  id: string;
  name: string;
  at: At;
  reach: number;
}
/** How high the ground is at a place, in meters. */
export interface Height {
  id: string;
  at: At;
  meters: number;
  sure: Sure;
}
export interface Place {
  id: string;
  name: string;
  kind: Kind;
  at: At;
  sure: Sure;
  note?: string;
  tags?: string[];
  /** When it is there: in the day, at night, or always where nothing is said. */
  when?: 'day' | 'night';
  stars?: number;
  /** How high it stands above the ground, in meters, as a tower does. */
  tall?: number;
  by?: string;
}
/** Where a route stops: at a place that is on the map, or somewhere else. */
export interface Stop {
  place?: string;
  at?: At;
}
export interface Route {
  id: string;
  name: string;
  by: By;
  stops: Stop[];
}
/** A question that is kept, to ask again. */
export interface Question {
  id: string;
  name: string;
  ask: string;
}
export interface ToolDocument {
  /** How many kilometers the sketch is wide. */
  wide: number;
  /** The file beside the map that holds the base map, where it has one. */
  base?: string;
  /** Where the north-west corner of the sketch is in the game, in its meters: x to the east, y to the north. */
  origin?: [west: number, north: number];
  land: Land[];
  regions: Region[];
  heights: Height[];
  places: Place[];
  routes: Route[];
  questions: Question[];
}
export const WIDTH = 1000;
export const TALL = 1430;

export const emptyDocument = (): ToolDocument => ({
  wide: 12,
  land: [],
  regions: [],
  heights: [],
  places: [],
  routes: [],
  questions: [],
});

export const isToolDocument = (value: unknown): value is ToolDocument =>
  typeof value === 'object' && value !== null && Array.isArray((value as ToolDocument).places);

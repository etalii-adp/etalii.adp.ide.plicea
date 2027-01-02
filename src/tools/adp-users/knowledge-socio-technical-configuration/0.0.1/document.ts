/* The document of a socio-technical configuration: the topics it is about, each drawn as a wheel of its own; the rings
   of a wheel, from the technology in its middle outward, and the segments a ring is cut into, which are the same in
   every wheel; and the elements a topic rests on, each in a segment (or in a ring that is not cut) and in every topic
   that needs it. An element two topics both have is what they share: it is one element, never two with one name, so
   that what is said of it is said for both. Two elements that are not the same and still look alike are said to be
   alike. With one topic it is the socio-technical configuration as constructive technology assessment draws it. */

import type { Noted } from '../../../../core/platform/notes/notes';

/** How an element stands: it is there, it is needed and not there yet, or it is there and under strain. */
export type ConfigState = 'present' | 'needed' | 'strained';

/** A ring of every wheel; the first is the middle. */
export interface ConfigRing {
  id: string;
  name: string;
}
/** A part a ring is cut into, in the order they go round from the top. */
export interface ConfigSegment {
  id: string;
  name: string;
  ring: string;
}
/** What the configuration is about: a technology, a practice, a service. */
export interface ConfigTopic {
  id: string;
  name: string;
  /* a color of Plicea, by its name */
  color: string;
  /* the middle of its wheel, where a person put it; without them the wheels stand in a circle */
  x?: number;
  y?: number;
  note?: string;
  icon?: string;
}
/** Something a topic rests on. */
export interface ConfigElement {
  id: string;
  name: string;
  /* the id of the segment it is in, or of the ring where that is not cut */
  in: string;
  state: ConfigState;
  /* the ids of the topics that rest on it */
  topics: string[];
  note?: string;
  icon?: string;
}
/** Two elements that look alike without being the same. */
export interface ConfigAlike {
  id: string;
  a: string;
  b: string;
  why?: string;
}
export interface ConfigDocument extends Noted {
  rings: ConfigRing[];
  segments: ConfigSegment[];
  topics: ConfigTopic[];
  elements: ConfigElement[];
  alike: ConfigAlike[];
}

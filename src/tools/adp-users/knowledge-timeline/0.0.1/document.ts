/* Diagram of a timeline, as ADP's timeline diagram has it (etalii.adp definitions/diagrams/timeline.dis and .md, the
   tool of the standalone host and of Visual Studio Code): elements, each from its begin to its end on a row of its
   own choosing, an element without an end being a moment, and the connections from one element to what it leads to,
   by their ids. A time is written as a date (2027-03-01) or a date and a time of day (2027-03-01T14:30:00), at offset
   zero; a month (2027-03) reads as its first day. A row is a whole number a person chooses, gaps and negative rows
   allowed, and means nothing beside where the element is drawn. The file holds it as YAML in the shape of the
   timeline's own .tml, so that its keys are those of every host. */

import type { Noted } from '../../../../core/platform/notes/notes';

export interface TimelineElement {
  /* what selects, connects and links to it; a timeline whose elements have none gets them when it is changed */
  id?: string;
  label: string;
  begin: string;
  /* an element without an end is a moment */
  end?: string;
  row: number;
  /* the item of the project it leads to */
  link?: string | undefined;
}
export interface TimelineConnection {
  id?: string;
  /* the ids of the elements it leads from and to */
  from: string;
  to: string;
  label?: string;
}
export interface TimelineDocument extends Noted {
  /* the version of the form, as the .tml of every host writes it */
  timeline?: number;
  elements: TimelineElement[];
  /* a timeline without the member has no connections */
  connections?: TimelineConnection[];
}

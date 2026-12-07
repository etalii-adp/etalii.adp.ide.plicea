/* Diagram of a timeline, as the timeline diagram of ADP has it: elements that last from one month to another and
   moments at one month, each on a row, and what leads to what, by index. A time is a month, as "2027-03". */
export interface TimelineElement {
  name: string;
  begin: string;
  /* an element without an end is a moment */
  end?: string;
  row: number;
  link?: string;
}
export interface TimelineRelation {
  from: number;
  to: number;
  label?: string;
}
export interface TimelineDocument {
  elements: TimelineElement[];
  relations: TimelineRelation[];
}

/* Diagram of an organization structure: the units an organization is composed of, each under the unit it belongs to,
   so that the whole is one hierarchy or several side by side, and the lines between units beside that hierarchy. A unit
   is of a type, and the types are of three sorts: the structure of an organization (an organization, a division, a
   department, a team), the people in it (a position, a person), and its logical units, which group people and units
   across the structure (a function, a committee, a project). So the same chart holds how people report and how the
   work is organized logically. A line between two units says what else joins them than the hierarchy: a dotted line of
   reporting, a membership of a logical unit, or working together. Units and lines are known by their ids, which every
   one has from where it is made, so that a unit names the unit it belongs to and a line its two units by them, and the
   changes of several people are told apart while the chart is shared (spec 102). */

import type { Noted } from '../../../../core/platform/notes/notes';

/* what a unit is */
export type UnitKind =
  'organization' | 'division' | 'department' | 'team' | 'position' | 'person' | 'function' | 'committee' | 'project';
/* the sort of unit a type is: of the structure, of the people, or logical */
export type UnitSort = 'structure' | 'people' | 'logical';

export interface OrgUnit {
  id: string;
  /* what it is called: the name of a unit or a position, or of a person */
  name: string;
  type: UnitKind;
  /* the unit it belongs to, by its id; none for a unit at the top */
  parent?: string;
  /* who leads it, or holds a position */
  lead?: string;
  /* the role a person has, as their title */
  role?: string;
  /* a few words of what it does */
  about?: string;
  link?: string | undefined;
  /* true where what belongs to it is hidden */
  folded?: boolean;
}

/* what else joins two units: a dotted line of reporting (from reports to to), a membership (from is a member of to), or
   working together */
export type LineKind = 'dotted' | 'member' | 'works-with';
export interface OrgLine {
  id: string;
  from: string;
  to: string;
  type: LineKind;
  label?: string;
}

export interface OrgDocument extends Noted {
  units: OrgUnit[];
  lines: OrgLine[];
}

/* The canvas of a project's structure: what is on it, and the arrows between them. An element is a C# type of the
   source, a figure (a shape of UML or of a flowchart, or a design pattern) or a note, each where it is and how large;
   an arrow leads from one element to another, at a named anchor of each where it says so and else at the sides that
   face each other. Elements and arrows are known by their ids, which every one has from where it is made. */
import type { TypeForm } from '../../../libraries/library-dotnet/0.0.1/public';

interface Placed {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}
/* a C# type, by its full name (Namespace.Outer.Name) and the file that declares it, from the folder of the canvas; form
   is what it was when it was last read, and figure the visual a person chose in place of that of its form */
export interface TypeElement extends Placed {
  is: 'type';
  type: string;
  form: TypeForm;
  file: string;
  figure?: string;
}
/* a shape or a pattern, by the name of its figure (client/figures.ts), with what it says */
export interface FigureElement extends Placed {
  is: 'figure';
  figure: string;
  label: string;
}
/* a note in Markdown: with its text here, or of a Markdown document of the project (its id), whose file is its text */
export interface NoteElement extends Placed {
  is: 'note';
  text: string;
  of?: string;
  colour: string;
  author?: string;
  /* when it was added, as an ISO 8601 date and time */
  addedAt?: string;
}
export type StructureElement = TypeElement | FigureElement | NoteElement;
export interface StructureRelation {
  id: string;
  from: string;
  to: string;
  /* the anchor of each it is attached to, by its id; none where it takes the side that faces the other */
  fromAnchor?: string;
  toAnchor?: string;
  label?: string;
}
export interface StructureDocument {
  elements: StructureElement[];
  relations: StructureRelation[];
}

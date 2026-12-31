/* The document of an SDG evaluation: what one document of the project (its text in Markdown, HTML or PDF) does for the
   Sustainable Development Goals. The document itself is only read. Kept beside it are the passages that were marked in
   it, a verdict for each target a passage touches, the targets that were weighed and left without a connection, and how
   two targets help or hinder each other in what the document says. A target that is in none of them was not weighed yet,
   which is told apart from one without a connection. What the agent adds is proposed until a person accepts it. */

import type { Noted } from '../../../../core/platform/notes/notes';

/** What a passage does for a target. */
export type Direction = 'for' | 'against' | 'named';
/** How much of the target it covers. */
export type Substance = 'fully' | 'partly';

/** A stretch of the document, found again by what it says and a little of what stands around it. */
export interface SdgPassage {
  id: string;
  /* what it is called, here and in every document it is linked with */
  name: string;
  /* the page it was marked on, of a PDF file */
  page?: number;
  quote: string;
  before?: string;
  after?: string;
}
/** What somebody says a passage does for a target. Two people who see the same pair differently each have a verdict of
    it. */
export interface SdgVerdict {
  id: string;
  passage: string;
  /* the number of the target, as 7.2 */
  target: string;
  direction: Direction;
  substance?: Substance;
  reason?: string;
  /* what the document leaves out for it to count fully */
  missing?: string;
  by?: string;
  proposed?: boolean;
  /* who accepted what the agent proposed */
  accepted?: string;
}
/** A target that was weighed, and that the document has nothing to do with. */
export interface SdgNoConnection {
  target: string;
  by?: string;
  proposed?: boolean;
}
/** The id a target has once it is linked with an item of another document. */
export interface SdgLinkedTarget {
  target: string;
  id: string;
}
/** How two targets the document touches work on each other, from -3 (the one makes the other impossible) to 3 (the one
    cannot do without the other). */
export interface SdgTension {
  id: string;
  a: string;
  b: string;
  score: number;
  reason?: string;
  source?: string;
  by?: string;
  proposed?: boolean;
  accepted?: string;
}
export interface SdgDocument extends Noted {
  /* the document that is evaluated, by its path from the folder this file is in; empty until one is chosen */
  document: string;
  passages: SdgPassage[];
  verdicts: SdgVerdict[];
  noConnection: SdgNoConnection[];
  linkedTargets: SdgLinkedTarget[];
  tensions: SdgTension[];
}

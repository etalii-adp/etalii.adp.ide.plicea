/* The document of a target audience personas diagram: the topics it is about, the personas who have to do with them, and
   the opinion each persona has on a topic. What is described of them is a list of entries for each of the three sorts,
   so that every persona is described by the same entries, every topic by its own, and every opinion by its own; what is
   written under an entry of one of them is a text of its own, so that two people who write two texts change two lines
   of the file. */
import type { Noted } from '../../../../core/platform/notes/notes';

/** What an entry describes. */
export type PersonaSort = 'topic' | 'persona' | 'opinion';
/** The color something is drawn in, one of Plicea's. */
export type PersonaColor = 'blue' | 'green' | 'red' | 'yellow' | 'purple' | 'orange' | 'teal' | 'muted';

/** What the personas have an opinion on: a place on the canvas, by the top left corner of its box. */
export interface PersonaTopic {
  id: string;
  name: string;
  x: number;
  y: number;
  color?: PersonaColor;
  /* an icon of Plicea */
  icon?: string;
}
/** Somebody of the target audience, by the top left corner of the box around its picture and its name. */
export interface Persona {
  id: string;
  name: string;
  x: number;
  y: number;
  color?: PersonaColor;
}
/** What a persona thinks of a topic; a persona has one of a topic at most. */
export interface PersonaOpinion {
  id: string;
  persona: string;
  topic: string;
  /* the opinion in a few words */
  name?: string;
  color?: PersonaColor;
}
/** An entry everything of a sort is described by, as Goals of every persona. */
export interface PersonaAspect {
  id: string;
  of: PersonaSort;
  name: string;
}
/** What is written of one topic, persona or opinion under an entry. */
export interface PersonaText {
  of: string;
  aspect: string;
  text: string;
}
export interface PersonasDocument extends Noted {
  topics: PersonaTopic[];
  personas: Persona[];
  opinions: PersonaOpinion[];
  aspects: PersonaAspect[];
  texts: PersonaText[];
}

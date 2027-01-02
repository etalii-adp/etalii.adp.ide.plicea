/* What a target audience personas diagram may hold: its colors, what an id is, and what each sort is called and starts
   with. */
import type { PersonaColor, PersonaSort } from '../document';

export const COLORS = [
  'blue',
  'green',
  'red',
  'yellow',
  'purple',
  'orange',
  'teal',
  'muted',
] as const satisfies readonly PersonaColor[];
export const SORTS = ['topic', 'persona', 'opinion'] as const satisfies readonly PersonaSort[];
/* what several of a sort are called */
export const MANY = { topic: 'topics', persona: 'personas', opinion: 'opinions' } as const satisfies Record<
  PersonaSort,
  string
>;
/* the color of a sort where none is chosen, and the icon; that of a persona is always the same */
export const COLOR = { topic: 'blue', persona: 'purple', opinion: 'muted' } as const satisfies Record<
  PersonaSort,
  PersonaColor
>;
export const ICONS = { topic: 'target', persona: 'user', opinion: 'chat' } as const satisfies Record<
  PersonaSort,
  string
>;
/* an id a part of the diagram may have, short enough that a collaboration can name it */
export const ID = /^\S{1,60}$/;
/* the name of an icon of Plicea */
export const ICON = /^[\w-]{1,60}$/;

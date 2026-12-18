/* What window.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */

/* what a field says where the things it is of do not have the same */
export const DIFFERS = 'Differs';

/* the most options a searched list shows at once: the rest are found by typing more */
export const SHOWN = 100;

/* A list of options that is searched (seek): a button that says what is chosen, which opens on a box that finds options
   by what they are called, any word in any order, and the list of those found under it. Up and Down go through what is
   found, Enter chooses it, Escape and leaving it close it without a change. */
/* An option of a long list may say where it belongs, as "Military Combatant / Surface Combatant / Battleship (CLBB--)":
   it is shown by its last part, with the parts before it smaller under it, and found by all of them. */
const PATH = ' / ';

export const leafOf = (name: string): string =>
  name.includes(PATH) ? name.slice(name.lastIndexOf(PATH) + PATH.length) : name;

export const pathOf = (name: string): string => (name.includes(PATH) ? name.slice(0, name.lastIndexOf(PATH)) : '');

/* the most room a searched list takes: its box and the list under it */
const POP_ROOM = 320;

/* where a searched list stands: under its button, or over it where there is no room under it, as wide as the button
   but never less than the list's least width */
export const popAt = (button: Element | null): string => {
  if (!button) return '';
  const r = button.getBoundingClientRect();
  const width = Math.max(r.width, 220);
  const left = Math.max(4, Math.min(r.left, innerWidth - width - 4));
  const below = innerHeight - r.bottom;
  const up = below < POP_ROOM && r.top > below;
  return `left:${left}px;width:${width}px;max-height:${Math.max(120, (up ? r.top : below) - 8)}px;${
    up ? `bottom:${innerHeight - r.top + 2}px` : `top:${r.bottom + 2}px`
  }`;
};

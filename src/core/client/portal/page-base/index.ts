/* The page's own primitives, as the tool kit hands them to the tools (etalii.adp spec 116, FR-020, part G): finding and
   drawing elements, following the pointer, the keys, and the popups and their menus. The page itself imports them
   from their modules beside this folder; the kit takes them from here alone, so what a tool draws with of the page is
   this one module and nothing else of it. It is a part of the kit, which every tool has, and has no version of its
   own. */
export { $, $$, $maybe, clamp, draw, drop, escapeHtml, hit, raise, redraw } from '../dom';
export { follow, still, take } from '../drag';
export { KEYS } from '../keys/default-keys';
export { keyScope, pressed, shownKeys, twice, type KeyScope } from '../keys';
export type { MenuEntry, MenuItem } from '../dialogs/popups';

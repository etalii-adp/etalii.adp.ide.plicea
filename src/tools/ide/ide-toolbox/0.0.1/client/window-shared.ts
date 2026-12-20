/* What window.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */
import type { ToolboxGroup } from '../../../../../core/client/common/tool/kit';

/* what the Toolbox shows: what it adds to, by its icon, its name and the word for how it shows; the ways to work on
   it and the one that is chosen; locked says why nothing can be added or chosen, and how says how adding goes. search
   is what its search field says it searches, where it has one, sought what was typed there, and groups what that
   left of what can be added. */
export interface ToolboxView {
  readonly icon: string;
  readonly colour: string;
  readonly name: string;
  readonly what: string;
  readonly ways: readonly ToolboxGroup[];
  readonly chosen: string;
  readonly groups: readonly ToolboxGroup[];
  readonly locked: string;
  readonly how: string;
  readonly search: string;
  readonly sought: string;
}

/* how an entry that is drawn on what the tool shows is added, said where the pointer rests on it */
export const DRAWS = {
  place: 'Click, then click where it goes; or drag it there. Escape stops.',
  places: 'Click, then click its places one by one; a right click, Enter or a double-click ends it, Escape stops.',
} as const;

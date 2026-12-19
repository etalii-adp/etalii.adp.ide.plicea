/* What the template tabs.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import { KEYS as COMMANDS, pressed } from '../../keys';

/* the tabs of the row a tab is in: those of its own row, not of a row inside one of them */
const rowOf = (tab: HTMLElement): HTMLElement[] => {
  const list = tab.closest('[role="tablist"]');
  return list
    ? [...list.querySelectorAll<HTMLElement>('[role="tab"]')].filter(one => one.closest('[role="tablist"]') === list)
    : [tab];
};

/* where a key moves to in a row of tabs (WAI-ARIA, tabs with automatic activation): Left and Right the tab before and
   after, round, Home and End the first and the last; any other key moves nowhere */
const MOVES: Readonly<Record<string, (at: number, of: number) => number>> = {
  ArrowLeft: (at, of) => (at - 1 + of) % of,
  ArrowRight: (at, of) => (at + 1) % of,
  Home: () => 0,
  End: (_at, of) => of - 1,
};

/* the keys of a tab: one of MOVES chooses the tab it moves to and puts the focus there, and the key of Delete closes a tab that
   can be closed */
export const keyed = (event: KeyboardEvent, close: (() => void) | undefined): void => {
  const tab = event.currentTarget as HTMLElement;
  if (close && pressed(event, COMMANDS.remove)) {
    event.preventDefault();
    close();
    return;
  }
  const move = MOVES[event.key];
  if (!move || event.altKey || event.ctrlKey || event.metaKey) return;
  const row = rowOf(tab);
  const next = row[move(row.indexOf(tab), row.length)];
  if (!next) return;
  event.preventDefault();
  event.stopPropagation();
  next.focus();
  if (next !== tab) next.click();
};

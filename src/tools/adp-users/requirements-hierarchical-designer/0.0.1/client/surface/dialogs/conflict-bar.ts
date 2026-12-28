import type { MouseEvent } from '../events';

/** The bar's class, by which the field knows the focus left for the bar rather than the page. */
export const CONFLICT_BAR = 'hs-conflict';

export interface ConflictBarProps {
  /** Closes the open field and drops what was typed in it. */
  onShowFile: () => void;
  /** Leaves the field open; committing it is a new edit of the file as it is now. */
  onKeepText: () => void;
}

/* what ConflictBar shows and does, for its template */
export function useConflictBar(): { keepFocus: (event: MouseEvent) => void } {
  // A press keeps the focus in the field: leaving it commits the text, which is what the buttons decide on.
  const keepFocus = (event: MouseEvent) => {
    event.preventDefault();
  };
  return { keepFocus };
}

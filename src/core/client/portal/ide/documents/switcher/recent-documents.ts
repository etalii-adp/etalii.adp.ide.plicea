/* The open documents in the order they were last shown, as the Switcher lists them: what a JetBrains IDE keeps as the
   selection history of its editor (FileEditorManagerImpl.getSelectionHistoryList), pairs of a file and the group of
   tabs it was shown in. This module holds no window and touches no page, so the tests read it as it is. */

/* a document in a group of tabs, by the id of each */
export interface Place {
  readonly group: string;
  readonly id: string;
}
const same = (one: Place, other: Place): boolean => one.group === other.group && one.id === other.id;

/* as many places as are kept: more than the groups of a window hold */
const LONGEST = 100;

/* the places with the one that shows now at the front of them */
export const shownFirst = (places: readonly Place[], now: Place): Place[] =>
  [now, ...places.filter(one => !same(one, now))].slice(0, LONGEST);

/* The open tabs, the one shown last first. A tab that was not shown since the window opened comes after those that
   were, in the order of the tabs. */
export function byLastShown<T extends Place>(tabs: readonly T[], places: readonly Place[]): T[] {
  const rank = (tab: T): number => {
    const at = places.findIndex(one => same(one, tab));
    return at < 0 ? places.length : at;
  };
  return tabs
    .map(tab => ({ tab, at: rank(tab) }))
    .sort((one, other) => one.at - other.at)
    .map(({ tab }) => tab);
}

/* The line the Switcher starts at: the first one that is not the document that shows, or the last such one where it
   was opened to go back. */
export function startsAt(tabs: readonly Place[], now: Place, forward: boolean): number {
  const others = tabs.map(tab => !same(tab, now));
  return Math.max(0, forward ? others.indexOf(true) : others.lastIndexOf(true));
}

/* the line after or before one, round from the last to the first */
export const stepped = (at: number, by: 1 | -1, of: number): number => (of ? (at + by + of) % of : 0);

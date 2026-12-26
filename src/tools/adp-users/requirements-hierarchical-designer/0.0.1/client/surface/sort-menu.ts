/** One key the entries can be sorted by, in the query's notation, and what the menu calls it. */
export interface SortKey {
  key: string;
  label: string;
}

export interface SortMenuProps {
  keys: readonly SortKey[];
  /** The key applied, or empty for the file's order. */
  value: string;
  onChange: (key: string) => void;
}

/* what SortMenu shows and does, for its template */
export function useSortMenu(props: SortMenuProps): { known: boolean } {
  const { keys, value } = props;
  const known = value === '' || keys.some(key => key.key === value);
  return { known };
}

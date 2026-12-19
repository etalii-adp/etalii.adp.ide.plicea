import { type SortMenuProps, useSortMenu } from './sort-menu';

/**
 * The order of the requirements within each item (FR-020): the file's, or by one of the keys. It changes the query's
 * `sort:` word, so a stored filter keeps it, and it writes nothing.
 */
export function SortMenu(props: SortMenuProps) {
  const { keys, value, onChange } = props;
  const { known } = useSortMenu(props);
  return (
    <label class="hs-sort">
      <span class="mdi mdi-sort" aria-hidden="true" />
      <select aria-label="Sort" value={value} onInput={event => onChange(event.currentTarget.value)}>
        <option value="">File order</option>
        {keys.map(key => (
          <option key={key.key} value={key.key}>
            {key.label}
          </option>
        ))}
        {!known && <option value={value}>{value}</option>}
      </select>
    </label>
  );
}

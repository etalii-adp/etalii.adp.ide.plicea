/* The keys of the table of sample data. */

/* a key that goes to the cell above or below, as in a spreadsheet */
export function stepped(event: KeyboardEvent, row: number, column: number): void {
  const by = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' || event.key === 'Enter' ? 1 : 0;
  if (by) {
    event.preventDefault();
    const field = event.currentTarget as HTMLInputElement;
    field.blur();
    field
      .closest('table')
      ?.querySelector<HTMLInputElement>(`[data-cell="${row + by}.${column}"]`)
      ?.select();
  }
}

/* The columns the lists of a solution's or a project's designer are made of. A list names its columns, and its header,
   its rows and the rows that add to it all stand in them; the widths are the same in every list of every designer
   (view.css), so what stands under each other lines up. */

/** What a column holds: the name of the entry, a value that takes the room there is, where it comes from, what it is
    needed for, or a button. */
export type Column = 'name' | 'value' | 'source' | 'use' | 'act';

/** The columns as a grid's: grid-template-columns. */
export const templateOf = (columns: readonly Column[]): string => columns.map(one => `var(--cd-${one})`).join(' ');

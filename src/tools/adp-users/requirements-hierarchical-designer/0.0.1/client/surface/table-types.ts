/* What the editor of a list of options is written against in the standalone IDE, where the table surface shares it: a
   list as a column with its options, and what was done to it as a gesture. */

export interface TableOption {
  id: string;
  name: string;
  /* a colour name of the theme, never a colour value */
  color: string;
}

export interface TableColumn {
  id: string;
  name: string;
  kind: string;
  options: readonly TableOption[];
  width: number;
  visible: boolean;
  isTitle: boolean;
  wraps: boolean;
  settings: Readonly<Record<string, string>>;
}

export interface TableGesture {
  /* what was done, as `setCell` */
  kind: string;
  rowId?: string;
  columnId?: string;
  viewId?: string;
  values?: readonly string[];
  index?: number;
  targetId?: string;
  settings?: Readonly<Record<string, string>>;
}

/* where a dragged line lands: after every other line whose middle the pointer has passed */
export function dropIndex(
  from: number,
  pointer: number,
  lines: ReadonlyArray<{ left: number; right: number }>,
): number {
  return lines.filter((line, index) => index !== from && (line.left + line.right) / 2 < pointer).length;
}

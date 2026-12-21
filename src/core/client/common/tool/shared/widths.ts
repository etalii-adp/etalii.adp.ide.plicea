/* What the template widths.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */

/* the widths, the widest first: it is the one a page is looked at in before another was chosen */
export const WIDTHS: ReadonlyArray<readonly [width: number, name: string]> = [
  [880, 'Desktop'],
  [620, 'Tablet'],
  [360, 'Phone'],
];

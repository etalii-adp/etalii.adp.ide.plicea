/* What about.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */

/* each picture shows for a few seconds here: the dialog is read, not watched */
export const HOLD = 3500;

/* a small cloud has fewer points, or they run together */
export const POINTS = 900;

/* what the About dialog says, a line at a time, in the order it shows them */
export interface AboutFacts {
  version: string;
  built: string;
  runtime: string;
  storage: string;
}

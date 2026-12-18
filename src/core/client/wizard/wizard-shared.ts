/* What wizard.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */

/* one line of the hierarchy a project would start with */
export interface Level {
  name: string;
  kind: string;
  icon: string;
  colour: string;
  children: Level[];
}

/* an icon and the colour it is drawn in */
export interface Drawn {
  icon: string;
  colour: string;
}

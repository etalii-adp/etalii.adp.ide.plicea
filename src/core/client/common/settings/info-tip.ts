/* What the template info-tip.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */

/* how far from the icon and from the edges of the window the tooltip is kept, and how wide it is at most */
const GAP = 6;

const EDGE = 8;

const WIDTH = 420;

export interface Place {
  left: number;
  top: number;
  above: boolean;
}

/* where the tooltip goes for an icon: below it, or above it where the window has more room there */
export function placeOf(icon: DOMRect): Place {
  const width = Math.min(WIDTH, window.innerWidth - 2 * EDGE);
  const left = Math.max(EDGE, Math.min(icon.left, window.innerWidth - width - EDGE));
  const above = icon.bottom > window.innerHeight * 0.6;
  return { left, top: above ? window.innerHeight - icon.top + GAP : icon.bottom + GAP, above };
}

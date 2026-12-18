/* What the template presence.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */

/* the colour of an avatar, as CSS takes it */
import type { Collaborator } from './contract';

export const avatarColour = (colour: string): string => `var(--${colour})`;

/* what SelectionFrame shows and what its events do, worked out before it is drawn */
export function useSelectionFrame({
  who,
  box,
  k,
}: {
  who: Collaborator;
  box: { x: number; y: number; width: number; height: number };
  k: number;
}) {
  const gap = 4 / k;
  return { gap, who, box, k };
}

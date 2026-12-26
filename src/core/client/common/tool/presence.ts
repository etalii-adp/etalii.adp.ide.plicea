/* What the template presence.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */

/* the colour of an avatar, as CSS takes it */
import type { Collaborator, Presence } from '../../contract/contract';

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
}): { gap: number; who: Collaborator; box: { x: number; y: number; width: number; height: number }; k: number } {
  const gap = 4 / k;
  return { gap, who, box, k };
}

/* what PresenceRow shows and what its events do, worked out before it is drawn */
export function usePresenceRow({
  presence,
  follow,
  lift = 0,
}: {
  presence: Presence;
  follow?: (id: string | null) => void;
  lift?: number;
}): {
  follow: ((id: string | null) => void) | undefined;
  lift: number;
  all: Collaborator[];
  byId: Map<string, Collaborator>;
  followed: Collaborator | undefined;
} {
  const all = [presence.me, ...presence.others];
  const byId = new Map(all.map(one => [one.id, one]));
  const followed = presence.following ? byId.get(presence.following.id) : undefined;
  return { follow, lift, all, byId, followed };
}

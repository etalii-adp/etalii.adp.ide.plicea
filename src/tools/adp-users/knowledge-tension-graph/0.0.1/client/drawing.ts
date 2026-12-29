/* What every part of the drawing of a tension graph takes, and how it says what it says: which colour, and what steps
   back. */
import { colourOfParty } from './sheets';
import type { TensionGestures } from './handling/gestures';
import type { TensionDrawn, TensionShown, TensionState } from './use-tension';

export interface Drawing {
  readonly shown: TensionShown;
  readonly state: TensionState;
  readonly drawn: TensionDrawn;
  readonly gestures: TensionGestures;
}

/* the colour of how far something is missed */
export const toneOf = (by: number): string => (Math.abs(by) <= 0.5 ? 'met' : Math.abs(by) < 15 ? 'strained' : 'odds');
export const degrees = (direction: number): string => ((direction * 180) / Math.PI).toFixed(2);
/* what does not belong to what is selected steps back */
export const dim = ({ near }: TensionDrawn, id: string): string => (near && !near.has(id) ? ' dim' : '');

/* the colour of a party, by its id, for what is drawn in it */
export const partyColour = ({ doc }: TensionDrawn, id: string): string =>
  `color:var(--${colourOfParty(doc.parties.findIndex(one => one.id === id))})`;

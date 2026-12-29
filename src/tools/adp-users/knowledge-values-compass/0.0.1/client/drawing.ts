/* What every part of the drawing of a values compass takes, and what steps back. */
import type { CompassGestures } from './handling/gestures';
import type { CompassDrawn, CompassShown, CompassState } from './use-compass';

export interface Drawing {
  readonly shown: CompassShown;
  readonly state: CompassState;
  readonly drawn: CompassDrawn;
  readonly gestures: CompassGestures;
}
/* what does not belong to what is selected or asked about steps back */
export const dim = ({ near }: CompassDrawn, id: string): string => (near && !near.has(id) ? ' dim' : '');
/* the head an arrow has, by its look */
export const HEAD = { on: 'ar-on', against: 'vc-against', plain: 'vc-to' } as const;

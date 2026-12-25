/* What changes a hype cycle graph beyond one of its keys, as the canvas, the Properties and the agent do it. */
import type { HypeGraphInfluence } from '../document';
import { present } from '../../../../../core/platform/present';

/* what is left of the influences once a trend or a trigger is gone: none that named it, and the others by the places
   that are left */
export const without = (list: HypeGraphInfluence[], what: 'trend' | 'trigger', at: number): HypeGraphInfluence[] => {
  const up = (place: number | undefined): number | undefined =>
    place === undefined ? undefined : place - (place > at ? 1 : 0);
  return list
    .filter(influence => influence[what] !== at && !(what === 'trend' && influence.to === at))
    .map(influence =>
      what === 'trend'
        ? { ...influence, trend: up(influence.trend), to: present(up(influence.to), 'up(influence.to)') }
        : { ...influence, trigger: up(influence.trigger) },
    );
};

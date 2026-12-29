/* What changes a hype cycle graph beyond one of its keys, as the canvas, the Properties and the agent do it. */
import type { HypeGraphDocument, HypeGraphInfluence, HypeGraphTrend, HypeGraphTrigger } from '../document';
import { newShortGuid } from '../../../../../core/platform/ids';
import { present } from '../../../../../core/platform/present';

/* what is left of the influences once a trend or a trigger is gone: none that named it, and the others by the places
   that are left */
const without = (list: HypeGraphInfluence[], what: 'trend' | 'trigger', at: number): HypeGraphInfluence[] => {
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

/* adds a trend and says its place; it is known by its id while others add one of the same name */
export const addTrend = (doc: HypeGraphDocument, trend: HypeGraphTrend): number =>
  doc.trends.push({ id: newShortGuid(), ...trend }) - 1;
/* adds a trigger, in the same way */
export const addTrigger = (doc: HypeGraphDocument, trigger: HypeGraphTrigger): number =>
  doc.triggers.push({ id: newShortGuid(), ...trigger }) - 1;

/* takes a trend away, with the influences from and to it */
export function removeTrend(doc: HypeGraphDocument, at: number): void {
  doc.trends.splice(at, 1);
  doc.influences = without(doc.influences, 'trend', at);
}
/* takes a trigger away, with its influences */
export function removeTrigger(doc: HypeGraphDocument, at: number): void {
  doc.triggers.splice(at, 1);
  doc.influences = without(doc.influences, 'trigger', at);
}

const isSame = (a: HypeGraphInfluence, b: HypeGraphInfluence): boolean =>
  a.to === b.to && a.trend === b.trend && a.trigger === b.trigger;
/* says that a trend or a trigger influences a trend; answers whether it did not say so already */
export function addInfluence(doc: HypeGraphDocument, influence: HypeGraphInfluence): boolean {
  if (doc.influences.some(one => isSame(one, influence))) {
    return false;
  }
  doc.influences.push(influence);
  return true;
}
/* says it no longer; answers whether it did */
export function removeInfluence(doc: HypeGraphDocument, influence: HypeGraphInfluence): boolean {
  const left = doc.influences.filter(one => !isSame(one, influence));
  const did = left.length < doc.influences.length;
  doc.influences = left;
  return did;
}

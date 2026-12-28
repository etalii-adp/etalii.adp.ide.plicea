import type { Item } from '../../../../../core/client/portal/tool/kit';

/** Whether an item is somewhere below another. */
export function isUnder(one: Item, level: Item): boolean {
  for (let at = one.parent; at; at = at.parent) {
    if (at.id === level.id) {
      return true;
    }
  }
  return false;
}

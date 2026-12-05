/* What the Properties say of an item of a kind beside what they say of every item, each from the folder of its tool. A
   kind that is not named here has nothing of its own to say. */
import type { Item, PropGroup } from '../../common/ide/types';
import { properties as entity } from './data-entity/tools-properties';
import { properties as link } from './structure-link/tools-properties';

const PROPERTIES: Record<string, (item: Item) => PropGroup | false> = { entity };

/* what a link says of itself; it shows as the element it leads to, so it is asked of an item of any kind */
export const linkedOf = (item: Item): PropGroup | false => link(item);
/* the group of an item that is of its kind alone, where its tool has one */
export const propertiesOf = (item: Item): PropGroup | false =>
  Object.hasOwn(PROPERTIES, item.kind) && PROPERTIES[item.kind](item);

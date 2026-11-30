/* What the Properties say of an item of a kind beside what they say of every item, each from the folder of its tool. A
   kind that is not named here has nothing of its own to say. */
import type { Item, PropGroup } from '../../ide/types';
import { properties as entity } from './data-entity/tools-properties';

const PROPERTIES: Record<string, (item: Item) => PropGroup | false> = { entity };

/* the group of an item that is of its kind alone, where its tool has one */
export const propertiesOf = (item: Item): PropGroup | false =>
  Object.hasOwn(PROPERTIES, item.kind) && PROPERTIES[item.kind](item);

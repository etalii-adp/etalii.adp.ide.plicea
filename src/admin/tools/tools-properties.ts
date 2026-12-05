/* What the Properties say of an item of a kind of the administration portal beside what they say of every item, each
   from the folder of its tool. A kind that is not named here has nothing of its own to say. */
import type { Item, PropGroup } from '../../common/ide/types';
import { properties as user } from './admin-user/tools-properties';

const PROPERTIES: Record<string, (item: Item) => PropGroup | false> = { 'admin-user': user };

/* nothing here is a link to another repository */
export const linkedOf = (): PropGroup | false => false;
export const propertiesOf = (item: Item): PropGroup | false =>
  Object.hasOwn(PROPERTIES, item.kind) && PROPERTIES[item.kind](item);

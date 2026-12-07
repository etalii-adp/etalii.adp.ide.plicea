import { properties as entity } from './data-entity/tools-properties';
import { properties as doc } from './document-markdown/tools-properties';
import { properties as htmldoc } from './document-html/tools-properties';
import { properties as link } from './structure-link/tools-properties';
import { type Item, type PropGroup } from '../../common/tool/kit';

const PROPERTIES: Record<string, (item: Item) => PropGroup | false> = { entity, doc, htmldoc };

/* what a link says of itself; it shows as the element it leads to, so it is asked of an item of any kind */
export const linkedOf = (item: Item): PropGroup | false => link(item);
/* the group of an item that is of its kind alone, where its tool has one */
export const propertiesOf = (item: Item): PropGroup | false =>
  Object.hasOwn(PROPERTIES, item.kind) && PROPERTIES[item.kind](item);

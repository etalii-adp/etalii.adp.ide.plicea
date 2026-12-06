import { properties as user } from './admin-user/tools-properties';
import { properties as workspace, repositoryProperties } from './admin-workspace/tools-properties';
import { type Item, type PropGroup } from '../../common/tool/kit';

const PROPERTIES: Record<string, (item: Item) => PropGroup | false> = {
  'admin-user': user,
  'admin-workspace': workspace,
  'admin-repository': repositoryProperties,
};

/* nothing here is a link to another repository */
export const linkedOf = (): PropGroup | false => false;
export const propertiesOf = (item: Item): PropGroup | false =>
  Object.hasOwn(PROPERTIES, item.kind) && PROPERTIES[item.kind](item);

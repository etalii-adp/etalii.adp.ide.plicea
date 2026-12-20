import { type Item, type PropGroup, type ToolHost } from '../../../../../core/client/common/tool/kit';
import { sizeGroup } from '../../../admin-repository/0.0.1/client/public';

/* what a workspace takes on disk, as its repositories' size is shown (admin-repository) */
export const properties = (item: Item, host: ToolHost): PropGroup | false => sizeGroup(item, host);

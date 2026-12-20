import { type Item, type PropGroup, type PropRow } from '../../../../../core/client/common/tool/kit';

export const properties = (item: Item): PropGroup | false =>
  !!item.parent && [
    'Entity type',
    [
      ['Model', item.parent.name],
      ['Attributes', String(item.attributes?.length ?? 0)],
      ...(item.definedIn ? [['Defined in', item.definedIn] satisfies PropRow] : []),
    ],
  ];

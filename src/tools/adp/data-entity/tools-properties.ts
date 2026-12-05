/* What the Properties say of an entity type beside what they say of every item: the model it is of, how many
   attributes it has, and the model it is defined in when it is a reference. */
import type { Item, PropGroup, PropRow } from '../../../common/ide/types';

export const properties = (item: Item): PropGroup | false =>
  !!item.parent && [
    'Entity type',
    [
      ['Model', item.parent.name],
      ['Attributes', String(item.attributes?.length ?? 0)],
      ...(item.definedIn ? [['Defined in', item.definedIn] satisfies PropRow] : []),
    ],
  ];

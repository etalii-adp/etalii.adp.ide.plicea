/* Where the nodes of a behavior model are once somebody else changed its text: a node is named by its place in the tree
   and has no id of its own, so it is known again by what it says. */
import { followWords } from '../../../../../core/client/portal/tool/kit';
import type { AbmBox } from '../document';
import { readBehavior } from '../format/body';
import { elementOf } from './opened';

export const followElements = followWords<AbmBox>(box =>
  readBehavior(box.text).nodes.map(
    ({ id, kind, attempts, label, notes }) => [elementOf(id), JSON.stringify([kind, attempts, label, notes])] as const,
  ),
);

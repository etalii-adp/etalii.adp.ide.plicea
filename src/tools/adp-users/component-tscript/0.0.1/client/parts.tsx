/* The state of a component's check, as a button at the right of the breadcrumbs. */
import type { VNode } from 'preact';
import type { Item, ToolHost } from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { useTypesChecked } from './parts';

/** The state of the last check of an item, which opens the Problems. */
export const TypesChecked = ({ item, host }: { item: Item; host: ToolHost }): VNode | null => {
  const { said, choose } = useTypesChecked(item, host);
  return said ? (
    <button class="btn types-checked" title={said.title} onClick={choose}>
      {ico(said.icon, `c-${said.colour}`)}
      <span aria-live="polite">{said.words}</span>
    </button>
  ) : null;
};

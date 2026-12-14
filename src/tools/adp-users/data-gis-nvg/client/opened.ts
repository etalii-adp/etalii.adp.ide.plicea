/* NATO Vector Graphics data as a page draws it (etalii.adp spec 117): its elements as a table (rows.tsx), from the text
   of its file as it is now. */
import { h } from 'preact';
import { draw, type Item, type Tool, type ToolHost } from '../../../../core/client/common/tool/kit';
import type { NvgText } from '../document';
import { Elements } from './rows.tsx';

export const view: Tool = (area: HTMLElement, item: Item, host: ToolHost): void => {
  const text = host.hierarchy.doc<NvgText>(item);
  if (text === undefined) {
    host.shell.waiting(area, item);
    return;
  }
  draw(
    area,
    h(Elements, { key: item.id, item, text: typeof text === 'string' ? text : '', up: host.shell.higher(item) }),
  );
};

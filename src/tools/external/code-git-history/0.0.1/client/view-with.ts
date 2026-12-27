/* The view of the history of a repository as the page opens it. */
import { type Item, type Tool, type ToolHost, draw } from '../../../../../core/client/common/tool/kit';
import { type VNode, h } from 'preact';

/* the tool, drawn with the component of its template (opened.tsx), which hands it in */
export const viewWith =
  ({ History }: { History: (props: { item: Item; host: ToolHost }) => VNode }): Tool =>
  (area, item, host) => {
    draw(area, h(History, { key: item.id, item, host }));
  };

/* The items of a report as Link and search list them: each by its title, its words or its name,
   under what holds it. One gets an id of Plicea once it is linked; a cell of a table is no item of its own. Nothing here reads a
   disk. */
import type { ItemsForm, LinkableItem } from '../../../../../core/platform/service/items';
import { isShortGuid } from '../../../../../core/platform/ids';
import type { ReportFormat } from '../format/format';
import type { Item } from '../format/report';
import { nonEmpty } from '../../../../../core/platform/present';

export const reportItems = (format: ReportFormat): ItemsForm<string> => ({
  read: text => text,
  write: text => text,
  items(text) {
    const report = format.read(text);
    return [...report.items.values()].flatMap((one): LinkableItem[] => {
      if (one.fixed) {
        return [];
      }
      const path: string[] = [];
      for (let up = one.within; up !== undefined; up = report.items.get(up)?.within) {
        path.unshift(called(format, report.items.get(up)) || up);
      }
      const id = format.idOf(one.key);
      return [{ key: one.key, ...(id === undefined ? {} : { id }), name: called(format, one), path, what: one.what }];
    });
  },
  update(text, { key, newId, name }) {
    const item = format.read(text).items.get(key);
    if (!item) {
      return undefined;
    }
    try {
      const now = newId === undefined ? text : format.write.identified(text, key, newId);
      const own = newId === undefined ? key : format.keyOf(newId);
      if (name === undefined || name === called(format, item)) {
        return now;
      }
      if (item.chart) {
        return format.write.chart(now, own, { title: format.expressions.text(name) });
      }
      /* a text that is worked out, a table and a picture have no words of their own to change */
      return item.kind === 'text' && format.expressions.plain(item.text ?? '') !== undefined
        ? format.write.set(now, [own], { text: format.expressions.text(name) }).text
        : now;
    } catch {
      return undefined;
    }
  },
  accepts: id => isShortGuid(id),
});
/* a chart is called by its title and a text by what it says; anything else by its name */
function called(format: ReportFormat, item: Item | undefined): string {
  const title = item?.chart ? format.expressions.plain(item.chart.title) : undefined;
  const says = item?.kind === 'text' ? item.says : undefined;
  return nonEmpty(title) ?? nonEmpty(says?.trim().slice(0, 120)) ?? nonEmpty(item?.name) ?? '';
}

/* The context menu of an entry of a calendar. */
import { KEYS, type MenuEntry } from '../../../../../../core/client/portal/tool/kit';
import { dayText } from '../../disk/days';
import { ruleOf } from '../../format/occurrences';
import { removeEntries, skipDay } from '../../format/operations';
import type { CalendarShown, CalendarState } from '../use-calendar';

/** What is done with an entry, at the one of its times the menu was asked at, where it was asked at one. */
export function entryMenu(
  { host, item }: Pick<CalendarShown, 'host' | 'item'>,
  { doc, selecting, no, run, rename, offered, show, look }: CalendarState,
  id: string,
  day?: number,
): MenuEntry[] {
  const entry = doc?.entries.find(one => one.id === id);
  if (!entry) {
    return [];
  }
  const removal = (label: string, ids: readonly string[]): MenuEntry => ({
    label,
    shortcut: KEYS.remove,
    icon: 'trash',
    disabled: no,
    action: () => {
      run(d => {
        removeEntries(d, ids);
        return '';
      });
    },
  });
  if (selecting.ids.length > 1 && selecting.on(id)) {
    return [removal(`Delete ${selecting.ids.length} Selected`, selecting.ids), ...offered()];
  }
  const recurs = !!ruleOf(entry);
  return [
    {
      label: 'Rename',
      shortcut: KEYS.rename,
      disabled: no,
      action: () => {
        rename(id);
      },
    },
    host.links.entry(item, id, no),
    ...(day === undefined || look.view === 'day'
      ? []
      : [
          {
            label: 'Show This Day',
            icon: 'clock',
            action: () => {
              show({ view: 'day', day });
            },
          },
        ]),
    '-',
    ...(recurs && day !== undefined
      ? [
          {
            label: 'Delete This One',
            sub: `It skips ${dayText(day)}`,
            icon: 'x',
            disabled: no,
            action: () => {
              run(d => skipDay(d, id, day));
            },
          },
        ]
      : []),
    removal(recurs ? 'Delete Every One' : 'Delete', [id]),
    ...offered(),
  ];
}

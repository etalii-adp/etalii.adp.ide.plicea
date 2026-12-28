/* The menus and the keys of a report, and the frame around what is selected. */
import { ARROWS, type Guide, K, capital, isIn } from '../opened';
import {
  KEYS,
  type KeyScope,
  type MenuEntry,
  type Point,
  SELECT,
  wayOfKey,
} from '../../../../../../core/client/portal/tool/kit';
import type { Box, Item } from '../../format/report';
import { WAYS, chartIn } from '../toolbox';
import { kindSaid } from '../../chart/kinds';
import { chartNow, inList, tableNow } from '../follow';
import { asKind, dataOf } from '../../format/compose';
import { movable, readOf } from '../scene';
import { columnOf, lineUps } from '../sheet-of';
import { titled } from '../../format/format';
import { REPORT, withColumn } from '../properties';
import type { ReportState } from './report-state';
import type { ReportSurfaceParts } from './report-surface';
import type { ReportShapingParts } from './report-shaping';

/** What the other parts of the page take from here. */
export interface ReportActionsParts {
  readonly shift:
    | {
        readonly does: 'moves';
        readonly keys: readonly string[];
        readonly dx: number;
        readonly dy: number;
        readonly guides: readonly Guide[];
      }
    | undefined;
  readonly isMoving: (key: string) => boolean;
  readonly larger: (box: Box) => Box;
  readonly frame: (key: string) => Box[];
  readonly box: Box | undefined;
  readonly canResize: false | Box | undefined;
  readonly keys: KeyScope;
  readonly menu: (event: MouseEvent) => void;
}

/** The menus and the keys of a report, and the frame around what is selected. */
export function makeReportActions(
  { together, groups, format, report, pick, host, item, latest, typing, locked, choose, selecting, live }: ReportState,
  { run, no, ids, only, addAt, placeOf, selectedBox, spotOf, hit, going, movedBy, chainOf, spots }: ReportSurfaceParts,
  { typeIn, copyable }: ReportShapingParts,
): ReportActionsParts {
  const offered = (): MenuEntry[] => {
    const entry = together?.offer();
    return entry ? ['-', entry] : [];
  };
  const chartEntries = (one: Item): MenuEntry[] => {
    const { chart } = one;
    if (!chart) {
      return [];
    }
    return groups.flatMap(({ title, entries }): MenuEntry[] => {
      const kinds = entries.flatMap(entry => chartIn(entry.id) ?? []);
      return kinds.length
        ? [
            {
              label: title,
              icon: 'chart',
              submenu: kinds.map(kind => ({
                label: kindSaid(kind).label,
                ...(kind === chart.kind ? { icon: 'check' } : {}),
                action: () =>
                  void run((now, named) =>
                    chartNow(format, now, named.one(one.key), was => asKind(format, readOf(format, now), was, kind)),
                  ),
              })),
            },
          ]
        : [];
    });
  };
  const tableEntries = (one: Item): MenuEntry[] => {
    const holder = report.items.get(movable(report, one.key));
    const table = holder?.table;
    if (!holder || !table) {
      return [];
    }
    const fields = dataOf(report, table.data)?.fields ?? [];
    const at = one.fixed ? columnOf(holder, one) : undefined;
    return [
      {
        label: 'Add Column',
        icon: 'plus',
        disabled: no ?? (fields.length ? null : 'The data of the table has no fields.'),
        submenu: fields.map(field => ({
          label: titled(field.name),
          action: () =>
            void run((now, named) =>
              tableNow(format, now, named.one(holder.key), was => ({ columns: withColumn(format, was, field) })),
            ),
        })),
      },
      ...(at === undefined || table.columns.length < 2
        ? []
        : [
            {
              label: 'Delete Column',
              icon: 'trash',
              disabled: no,
              action: () =>
                void run(
                  (now, named) =>
                    tableNow(format, now, named.one(holder.key), was => ({
                      columns: inList(table.columns, was.columns, at, (all, place) =>
                        all.filter((_, i) => i !== place),
                      ),
                    })),
                  holder.key,
                ),
            },
          ]),
      {
        label: 'Group By',
        icon: 'folder',
        disabled: no,
        submenu: [
          {
            label: 'Nothing',
            ...(table.group ? {} : { icon: 'check' }),
            action: () =>
              void run(
                (now, named) => format.write.table(now, named.one(holder.key), { group: '', summary: false }),
                holder.key,
              ),
          },
          ...fields.map(field => ({
            label: titled(field.name),
            ...(format.expressions.split(table.group)?.field === field.name ? { icon: 'check' } : {}),
            action: () =>
              void run(
                (now, named) =>
                  format.write.table(now, named.one(holder.key), { group: format.expressions.field(field.name) }),
                holder.key,
              ),
          })),
        ],
      },
      ...(one.fixed
        ? [
            {
              label: 'Select Table',
              icon: 'table',
              action: () => {
                pick(holder.key);
              },
            },
          ]
        : []),
      '-',
    ];
  };
  const actions = (): MenuEntry[] => {
    const lines = lineUps(format, report, ids);
    const link = only && !only.fixed ? host.links.entry(item, only.key, no) : null;
    return [
      ...(only?.kind === 'text'
        ? [
            {
              label: 'Edit Text',
              icon: 'text-label',
              shortcut: KEYS.rename,
              disabled: no,
              action: () => {
                typeIn(only.key);
              },
            },
          ]
        : []),
      ...(only?.chart ? [{ label: 'Change Chart', icon: 'chart', disabled: no, submenu: chartEntries(only) }] : []),
      ...(only ? tableEntries(only) : []),
      ...(link ? [link] : []),
      '-',
      ...host.shell.edits.entries(['cut', 'copy', 'paste', 'duplicate']),
      '-',
      ...(lines.length
        ? [
            {
              label: 'Align',
              icon: 'move',
              disabled: no,
              submenu: lines.map(one => ({ label: capital(one.label), action: () => void run(one.run) })),
            },
          ]
        : []),
      ...host.shell.edits.entries(['toFront', 'forward', 'backward', 'toBack']),
      '-',
      ...host.shell.edits.entries(['remove']),
      ...offered(),
    ];
  };
  const everything = (at: Point): MenuEntry[] => [
    ...host.shell.edits.entries(['paste', 'selectAll']),
    '-',
    {
      label: 'Add',
      icon: 'plus',
      disabled: no,
      submenu: groups.map(({ title, entries }) => ({
        label: title,
        icon: 'chart',
        submenu: entries.map(entry => ({
          label: entry.label,
          action: () => {
            addAt(entry.id, at);
          },
        })),
      })),
    },
    '-',
    {
      label: 'Page Setup',
      icon: 'edit',
      action: () => {
        pick(REPORT);
      },
    },
    ...offered(),
  ];
  const menu = (event: MouseEvent): void => {
    const at = placeOf(event);
    const inside =
      selectedBox && isIn(selectedBox, at) ? ids.find(key => isIn(spotOf(key, at) ?? selectedBox, at)) : undefined;
    if (inside !== undefined) {
      host.shell.menu(actions(), event.clientX, event.clientY);
      return;
    }
    const key = hit(at);
    if (key === undefined) {
      host.shell.menu(everything(at), event.clientX, event.clientY);
      return;
    }
    pick(key);
    /* the menu is of what is selected once it is drawn */
    requestAnimationFrame(() => {
      host.shell.menu(latest.current(), event.clientX, event.clientY);
    });
  };
  latest.current = actions;
  const keys: KeyScope = {
    commands: () => (ids.length ? actions() : []),
    keys: event => {
      if (typing) {
        return false;
      }
      const to = locked ? undefined : wayOfKey(event, [...WAYS, ...groups]);
      if (to) {
        choose?.(to);
        return true;
      }
      if (event.key === 'Escape') {
        if (going !== SELECT) {
          choose?.(SELECT);
          return true;
        }
        /* a step out again: from a cell to its table */
        if (only?.within !== undefined) {
          pick(only.within);
          return true;
        }
        return selecting.key(event);
      }
      if (event.key === 'Enter' && only?.kind === 'text' && !locked) {
        event.preventDefault();
        typeIn(only.key);
        return true;
      }
      const arrow = !event.ctrlKey && !event.metaKey && !event.altKey && ARROWS[event.key];
      if (arrow && ids.length && !locked) {
        event.preventDefault();
        const far = event.shiftKey ? 10 : 1;
        void run((now, named) => movedBy(now, named.all(copyable), arrow[0] * far, arrow[1] * far));
        return true;
      }
      return false;
    },
  };
  const larger = (box: Box): Box => ({ x: box.x * K, y: box.y * K, width: box.width * K, height: box.height * K });
  const shift = live?.does === 'moves' ? live : undefined;
  const isMoving = (key: string): boolean => !!shift && chainOf(key).some(one => shift.keys.includes(one));
  const frame = (key: string): Box[] =>
    spots
      .filter(one => one.key === key)
      .map(one =>
        larger(shift && isMoving(key) ? { ...one.box, x: one.box.x + shift.dx, y: one.box.y + shift.dy } : one.box),
      );
  const box =
    live?.does === 'resizes'
      ? live.box
      : shift && selectedBox
        ? { ...selectedBox, x: selectedBox.x + shift.dx, y: selectedBox.y + shift.dy }
        : selectedBox;
  const canResize = only && !only.fixed && only.kind !== 'other' && !locked && going === SELECT && !typing && box;
  return { shift, isMoving, larger, frame, box, canResize, keys, menu };
}

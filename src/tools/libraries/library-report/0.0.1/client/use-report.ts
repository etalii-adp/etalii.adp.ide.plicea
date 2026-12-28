/* An open report: what is chosen, its views, its changes and the gestures on its pages. */
import {
  ARROWS,
  type DrawnReport,
  HANDLES,
  type Handle,
  K,
  type Live,
  NEAR,
  type ReportShown,
  capital,
  copiedOf,
  handlePoint,
  isIn,
  modeName,
  modeOf,
  movedLive,
  removed,
  resized,
  sheetRoom,
  showsNoScene,
  showsScene,
  snapped,
  swallowClick,
  usePictures,
} from './opened';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { type Mode, type Scene, type Sheet, joinedBox, movable, placeIn, readOf, sceneOf } from './scene';
import { type Box, type Item, topOf } from '../format/report';
import {
  type Edits,
  KEYS,
  type KeyScope,
  type MenuEntry,
  type Point,
  SELECT,
  addsToSelection,
  follow,
  joined,
  middleOf as sightOf,
  onPlane,
  pickedOf,
  selectingOf,
  showMiddle,
  still,
  take,
  toggled,
  useFollowed,
  useHeldSelect,
  wayOfKey,
} from '../../../../../core/client/portal/tool/kit';
import { chartNow, followItems, inList, movedKey, tableNow } from './follow';
import { type Files, type Ordering, titled } from '../format/format';
import { changesOf } from './changes';
import { chooseFile, pictureOf, useFiles } from './files';
import { REPORT, type ReportBox, SECTION, saidOf, withColumn } from './properties';
import { present } from '../../../../../core/platform/present';
import { IMAGE, WAYS, chartIn, drawsNew } from './toolbox';
import { type NewKind, asKind, composed, dataOf, mainSectionOf, putAt } from '../format/compose';
import { kindSaid } from '../chart/kinds';
import { columnOf, lineUps } from './sheet-of';

/** What the report shows and what its events do, worked out before it is drawn: nothing while the document is on its
    way, and only what is wrong where the file cannot be read. */
export function useReport(shown: ReportShown): { stop: 0 } | { stop: 1; fault: string } | DrawnReport {
  const { host, item, doc, picked, pick, locked, change, way, choose, together, groups, format } = shown;
  const [, again] = useState(0);
  useEffect(
    () =>
      together?.watch(() => {
        again(times => times + 1);
      }),
    [item.id],
  );
  const shared = together?.presence() ?? null;
  const plane = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<Mode>(() => modeOf(host, item.id));
  const following = { doc, follow: useMemo(() => followItems(format), [format]), first: null };
  const [live, drag] = useFollowed<ReportBox, Live | null>(following, movedLive);
  const [typing, type] = useFollowed<ReportBox, { key: string; text: string; box: Box } | null>(following, movedKey);
  const [tip, tell] = useState<{ text: string; x: number; y: number } | null>(null);
  const latest = useRef<() => MenuEntry[]>(() => []);
  const chosen = useRef('');
  chosen.current = picked;
  const looks = (to: Mode): void => {
    host.shell.look(modeName(item.id), to === 'preview' ? null : to);
    setMode(to);
  };
  const held = useHeldSelect(() => ({
    way: way ?? SELECT,
    locked,
    busy: live !== null,
    choose: to => choose?.(to),
  }));
  const selecting = selectingOf({ picked, pick, change, locked }, () => undefined, { held });
  const text = doc?.text ?? '';
  const report = readOf(format, text);
  const files: Files = useFiles(host, item, report.fault ? [] : format.files(report));
  let failure: string | undefined;
  let scene: Scene | undefined;
  try {
    scene = doc && !report.fault ? sceneOf(format, text, mode, files) : undefined;
  } catch (error) {
    failure = saidOf(error);
  }
  const pictureFor = usePictures(shown, [...new Set(scene?.marks.flatMap(one => one.source ?? []) ?? [])]);

  const findings = [
    ...report.findings,
    ...(report.fault ? [report.fault] : []),
    ...(scene?.problems ?? []).map(one => ({
      severity: 'error' as const,
      message: `${report.items.get(one.item)?.name ?? one.item}: ${one.message}`,
      line: report.items.get(one.item)?.line ?? 1,
      item: one.item,
    })),
    ...(failure === undefined ? [] : [{ severity: 'error' as const, message: failure, line: 1, item: undefined }]),
  ];
  useEffect(() => {
    host.problems.report(
      item,
      findings.map(({ severity, message, line, item: of }) => ({
        severity,
        message: `${message} (line ${line})`,
        ...(of === undefined
          ? {}
          : {
              select: () => {
                pick(of);
              },
            }),
      })),
    );
  });
  useEffect(
    () => () => {
      host.problems.report(item, []);
      showsNoScene(item.id);
    },
    [item.id],
  );
  useEffect(() => {
    if (shared) {
      together?.report({ selection: [...selecting.ids] });
    }
  }, [!!shared, picked]);
  const followed = shared?.following?.view;
  useLayoutEffect(() => {
    const surface = plane.current?.closest<HTMLElement>('.surf');
    if (followed && surface) {
      showMiddle(surface, item.id, followed);
    }
  }, [followed?.x, followed?.y]);
  useLayoutEffect(() => {
    drag(null);
  }, [way, item.id, mode]);
  const marks = useMemo(() => scene?.marks ?? [], [scene]);

  if (!doc) {
    host.shell.edits.takes(() => ({}));
    return { stop: 0 };
  }
  if (!scene) {
    host.shell.edits.takes(() => ({}));
    return { stop: 1, fault: report.fault?.message ?? failure ?? '' };
  }
  const { spots, sheets } = scene;
  const no = locked ? 'The report cannot be changed.' : null;
  const going = locked ? SELECT : (way ?? SELECT);
  const ids = selecting.ids.filter(key => report.items.has(key));
  const items = ids.flatMap(key => report.items.get(key) ?? []);
  const only = items.length === 1 ? items[0] : undefined;
  const zoom = (): number => Number(plane.current?.closest<HTMLElement>('[data-zoom]')?.dataset.zoom) || 1;
  const placeOf = (event: { clientX: number; clientY: number }): Point => {
    const at = onPlane(present(plane.current, 'plane.current'), { x: event.clientX, y: event.clientY });
    return { x: at.x / K, y: at.y / K };
  };
  const focusHere = (): void => {
    plane.current?.closest<HTMLElement>('.surf')?.focus({ preventScroll: true });
  };
  const run = changesOf(shown, chosen, focusHere);

  /* ---- what is under the pointer, and what is selected ---- */

  const spotsAt = (at: Point): string[] =>
    [...spots]
      .reverse()
      .filter(({ box }) => isIn(box, at, box.height < 3 || box.width < 3 ? 3 : 0))
      .map(one => one.key);
  /* what holds something, from the outside in, itself last */
  const chainOf = (key: string): string[] => {
    const chain: string[] = [];
    for (
      let up: Item | undefined = report.items.get(key);
      up;
      up = up.within === undefined ? undefined : report.items.get(up.within)
    ) {
      chain.unshift(up.key);
    }
    return chain;
  };
  /* the item a press is on: the outermost that lies there, or one further in where what holds it is chosen already */
  const hit = (at: Point): string | undefined => {
    const inner = topmostAt(at);
    if (inner === undefined) {
      return undefined;
    }
    const chain = chainOf(inner);
    const deepest = chain.reduce(
      (last, key, at) => (ids.includes(key) || ids.some(one => report.items.get(one)?.within === key) ? at : last),
      -1,
    );
    return chain[Math.min(deepest + 1, chain.length - 1)];
  };
  /* what is drawn last there: a table is under its cells */
  const topmostAt = (at: Point): string | undefined =>
    spotsAt(at).find(key => report.items.get(key)?.kind !== 'table') ?? spotsAt(at)[0];
  const spotOf = (key: string, near?: Point): Box | undefined => {
    const own = spots.filter(one => one.key === key).map(one => one.box);
    return (near && own.find(box => isIn(box, near, 3))) ?? own[0];
  };
  const selectedBox = ids.reduce<Box | undefined>((all, key) => {
    const own = spotOf(key);
    return own ? joinedBox(all, own) : all;
  }, undefined);

  /* moves what is selected, or clicks on it */
  const moving = (event: PointerEvent, keys: readonly string[], clicked: () => void): void => {
    const holder = present(plane.current, 'plane.current');
    const z = zoom();
    const movers = [...new Set(keys.map(key => movable(report, key)))];
    const around = movers.reduce<Box | undefined>((all, key) => {
      const own = spotOf(key);
      return own ? joinedBox(all, own) : all;
    }, undefined);
    const others = spots
      .filter(({ key }) => !movers.includes(key) && report.items.get(key)?.within === undefined)
      .map(one => one.box)
      .concat(sheets.map(sheet => sheetRoom(sheet, scene)));
    let by: { dx: number; dy: number } | null = null;
    take(event);
    follow(event, holder, {
      move: (px, py, now) => {
        if (locked || (!by && still(px, py))) {
          return;
        }
        const [dx, dy] = [
          (now.shiftKey && Math.abs(px) < Math.abs(py) ? 0 : px) / z / K,
          (now.shiftKey && Math.abs(py) < Math.abs(px) ? 0 : py) / z / K,
        ];
        const to =
          around && !now.altKey
            ? snapped({ ...around, x: around.x + dx, y: around.y + dy }, others, NEAR / z)
            : { dx: 0, dy: 0, guides: [] };
        by = { dx: dx + to.dx, dy: dy + to.dy };
        drag({ does: 'moves', keys: movers, ...by, guides: to.guides });
      },
      up: () => {
        held.ended();
        const went = by;
        if (!went) {
          drag(null);
          clicked();
          return;
        }
        swallowClick();
        void run((now, named) => movedBy(now, named.all(movers), went.dx, went.dy), pickedOf(movers)).finally(() => {
          drag(null);
        });
      },
      cancel: () => {
        drag(null);
      },
    });
  };
  /* items moved by so much, into the section their top comes to lie in where the sections show */
  const movedBy = (now: string, keys: readonly string[], dx: number, dy: number): string => {
    const { items: all } = format.read(now);
    return format.write.place(
      now,
      new Map(
        keys.flatMap(key => {
          const one = all.get(key);
          if (!one || one.fixed) {
            return [];
          }
          const from = mode === 'design' ? sheets.find(sheet => sheet.section === one.section) : undefined;
          const top =
            from && placeIn(scene, { x: 0, y: from.origin.y + one.box.y + dy + Math.min(4, one.box.height / 2) });
          const into =
            !one.within && from && top && top.section !== one.section
              ? sheets.find(sheet => sheet.section === top.section)
              : undefined;
          const y = one.box.y + dy + (into && from ? from.origin.y - into.origin.y : 0);
          return [
            [
              key,
              {
                box: { ...one.box, x: Math.max(0, one.box.x + dx), y: Math.max(0, y) },
                section: into?.section ?? one.section,
              },
            ] as const,
          ];
        }),
      ),
    );
  };
  const pressSelect = (event: PointerEvent): void => {
    const at = placeOf(event);
    const inside =
      selectedBox && isIn(selectedBox, at) ? ids.find(key => isIn(spotOf(key, at) ?? selectedBox, at)) : undefined;
    const key = hit(at);
    if (key === undefined) {
      return;
    }
    if (addsToSelection(event)) {
      take(event);
      pick(pickedOf(toggled(ids, key)));
      swallowClick();
      return;
    }
    /* what is selected is dragged by any part of it; a click on it goes a step further in */
    if (inside !== undefined) {
      moving(event, ids, () => {
        pick(key);
      });
      return;
    }
    pick(key);
    moving(event, [key], () => undefined);
  };

  /* ---- something new ---- */

  const addAt = (what: string, box: Partial<Box> & Point): void => {
    const place = placeIn(scene, box);
    if (!place) {
      return;
    }
    const at = { ...box, ...place };
    if (what === IMAGE) {
      asksPicture({ width: 120, height: 90, ...at });
    } else {
      void run(now => composed(format, now, place.section, what as NewKind, at));
    }
    choose?.(SELECT);
  };
  const asksPicture = (at?: Box & { section: string }): void => {
    void chooseFile('image/png,image/jpeg,image/gif,image/bmp').then(async file => {
      if (!file) {
        return;
      }
      try {
        const source = await pictureOf(file);
        await run(now => composed(format, now, at?.section ?? mainSectionOf(format.read(now)), { source }, at));
      } catch (error) {
        host.problems.failed(item, saidOf(error));
      }
    });
  };
  showsScene(item.id, { scene, asksPicture });
  const pressDraw = (event: PointerEvent, what: string): void => {
    const holder = present(plane.current, 'plane.current');
    const from = placeOf(event);
    let box: Box | undefined;
    take(event);
    follow(event, holder, {
      move: (dx, dy, now) => {
        if (!box && still(dx, dy)) {
          return;
        }
        const to = placeOf(now);
        box = {
          x: Math.min(from.x, to.x),
          y: Math.min(from.y, to.y),
          width: Math.max(4, Math.abs(to.x - from.x)),
          height: what === 'line' ? 0 : Math.max(4, Math.abs(to.y - from.y)),
        };
        drag({ does: 'draws', box });
      },
      up: () => {
        drag(null);
        if (box) {
          swallowClick();
        }
        addAt(what, box ?? from);
      },
      cancel: () => {
        drag(null);
      },
    });
  };
  const press = (event: PointerEvent): void => {
    if (event.button !== 0 || typing) {
      return;
    }
    tell(null);
    if (drawsNew(going)) {
      pressDraw(event, going);
    } else {
      pressSelect(event);
    }
  };
  const pressHandle =
    (handle: Handle) =>
    (event: PointerEvent): void => {
      if (event.button !== 0 || !only || !selectedBox || locked) {
        return;
      }
      const holder = present(plane.current, 'plane.current');
      const z = zoom();
      const from = selectedBox;
      let to: Box | null = null;
      /* the press is the handle's alone: it does not move what lies under it as well */
      event.stopPropagation();
      take(event);
      follow(event, holder, {
        move: (dx, dy, now) => {
          to = resized(from, handle, dx / z / K, dy / z / K, now.shiftKey);
          drag({ does: 'resizes', key: only.key, from, box: to });
        },
        up: () => {
          held.ended();
          const box = to;
          if (!box) {
            drag(null);
            return;
          }
          swallowClick();
          /* what grew on the page is as much higher than it is designed as it was */
          const { box: own } = only;
          const next = {
            x: Math.max(0, own.x + box.x - from.x),
            y: Math.max(0, own.y + box.y - from.y),
            width: own.width + box.width - from.width,
            height: Math.max(own.height ? 4 : 0, own.height + box.height - from.height),
          };
          void run((now, named) => putAt(format, now, new Map([[named.one(only.key), next]]))).finally(() => {
            drag(null);
          });
        },
        cancel: () => {
          drag(null);
        },
      });
    };
  /* the lower edge of a section, which makes it higher or lower */
  const pressEdge =
    (sheet: Sheet) =>
    (event: PointerEvent): void => {
      const { section } = sheet;
      if (event.button !== 0 || locked || section === undefined) {
        return;
      }
      const z = zoom();
      let by = 0;
      event.stopPropagation();
      take(event);
      follow(event, present(plane.current, 'plane.current'), {
        move: (_, dy) => {
          by = Math.max(4 - sheet.box.height, dy / z / K);
          drag({ does: 'section', key: section, by });
        },
        up: () => {
          if (still(0, by * z * K)) {
            drag(null);
            return;
          }
          swallowClick();
          void run(now => format.write.section(now, section, sheet.box.height + by)).finally(() => {
            drag(null);
          });
        },
        cancel: () => {
          drag(null);
        },
      });
    };

  /* ---- texts ---- */

  const typeIn = (key: string, near?: Point): void => {
    const one = report.items.get(key);
    const box = spotOf(key, near);
    if (!locked && one?.kind === 'text' && box) {
      pick(key);
      type({ key, text: one.text ?? '', box });
    }
  };
  const doubled = (event: MouseEvent): void => {
    const at = placeOf(event);
    const key = topmostAt(at);
    if (key !== undefined && going === SELECT) {
      if (report.items.get(key)?.kind === 'text') {
        typeIn(key, at);
      } else {
        pick(key);
      }
    }
  };
  const typed = (value: string): void => {
    const was = typing;
    type(null);
    if (!was || value === was.text) {
      return;
    }
    void run((now, named) => {
      const wrong = format.expressions.wrong(value);
      if (wrong) {
        throw new Error(`"${value}" is not understood: ${wrong}`);
      }
      return format.write.set(now, [named.one(was.key)], { text: value });
    });
  };
  const pointed = (event: PointerEvent): void => {
    if (shared) {
      together?.report({
        pointer: onPlane(present(plane.current, 'plane.current'), { x: event.clientX, y: event.clientY }),
      });
    }
    const said = live
      ? undefined
      : (event.target instanceof Element ? event.target.closest('[data-tip]') : null)?.getAttribute('data-tip');
    if (said) {
      const at = placeOf(event);
      tell({ text: said, x: at.x * K, y: at.y * K });
    } else if (tip) {
      tell(null);
    }
  };

  /* ---- the commands ---- */

  host.shell.edits.takes(() => edits());
  const order =
    (to: Ordering): (() => void) =>
    () =>
      void run((now, named) => format.write.order(now, named.all(ids), to));
  const copyable = [...new Set(ids.map(key => movable(report, key)))];
  function edits(): Edits {
    const selected = (does: () => void): (() => void) | string => no ?? (ids.length ? does : 'Nothing is selected');
    const copy = (): void => {
      host.shell.clipboard.set({ of: copiedOf(format), from: item.id, lines: format.write.copied(text, copyable) });
    };
    const was = host.shell.clipboard.get(copiedOf(format));
    const all = topOf(report).map(one => one.key);
    return {
      cut: selected(() => {
        copy();
        void run((now, named) => format.write.remove(now, named.all(copyable)), '');
      }),
      copy: ids.length ? copy : 'Nothing is selected',
      paste:
        no ??
        (was?.lines.length
          ? () => {
              const times = (was.into === item.id ? (was.times ?? 0) : 0) + (was.from === item.id ? 1 : 0);
              const section = only?.section ?? mainSectionOf(report);
              void run(now => format.write.pasted(now, section, was.lines, { x: 12 * times, y: 12 * times })).then(
                () => {
                  host.shell.clipboard.set({
                    ...was,
                    into: item.id,
                    times: (was.into === item.id ? (was.times ?? 0) : 0) + 1,
                  });
                },
              );
            }
          : 'Nothing was copied from a report of this kind'),
      duplicate: selected(
        () =>
          void run((now, named) =>
            format.write.pasted(
              now,
              items[0]?.section ?? mainSectionOf(report),
              format.write.copied(now, named.all(copyable)),
              {
                x: 12,
                y: 12,
              },
            ),
          ),
      ),
      selectAll: all.length
        ? () => {
            choose?.(SELECT);
            pick(pickedOf(all));
          }
        : 'The report holds nothing',
      toFront: selected(order('front')),
      forward: selected(order('forward')),
      backward: selected(order('backward')),
      toBack: selected(order('back')),
      remove: selected(() => void run((now, named) => removed(format, now, named.all(ids)), '')),
    };
  }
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
  return {
    stop: 2,
    mode,
    looks,
    scene,
    marks,
    pictureFor,
    plane,
    width: scene.width * K,
    height: scene.height * K,
    shift: shift && { x: shift.dx * K, y: shift.dy * K },
    isMoving,
    guides: (shift?.guides ?? []).map(one => ({
      ...(one.x === undefined ? {} : { x: one.x * K }),
      ...(one.y === undefined ? {} : { y: one.y * K }),
    })),
    boxes: spots
      .filter(one => report.items.get(one.key)?.within === undefined)
      .map((one, i) => ({ id: `${one.key}.${i}`, key: one.key, box: larger(one.box) })),
    frames: ids.flatMap(frame).slice(0, 400),
    box: box && larger(box),
    handles: canResize
      ? HANDLES.filter(
          handle =>
            (only.box.height >= 1 || handle === 'e' || handle === 'w') &&
            (only.box.width >= 1 || handle === 'n' || handle === 's'),
        ).map(handle => {
          const at = handlePoint(larger(box), handle);
          return { handle, ...at };
        })
      : [],
    drawing: live?.does === 'draws' ? larger(live.box) : undefined,
    edge: live?.does === 'section' ? live : undefined,
    pressEdge,
    pickSection: section => {
      pick(SECTION + section);
    },
    pickedSection: picked.startsWith(SECTION) ? picked.slice(SECTION.length) : undefined,
    pageSetup: () => {
      pick(REPORT);
    },
    typing: typing && { ...typing, box: larger(typing.box), size: Math.max(11, 10 * K) },
    typed,
    stopTyping: () => {
      type(null);
    },
    tip,
    empty: report.items.size === 0,
    dragging: live !== null,
    cursor: going === SELECT ? undefined : 'crosshair',
    canBand: !locked && going === SELECT,
    band: (elements, adds) => {
      held.ended();
      const found = [...new Set(elements)];
      pick(pickedOf(adds ? joined(ids, found) : found));
    },
    unpick: () => {
      pick('');
    },
    selecting,
    shared,
    others: shared?.others ?? [],
    boxFor: key => frame(key)[0],
    held,
    keys,
    menu,
    press,
    pressHandle,
    doubled,
    pointed,
    away: () => {
      tell(null);
      if (shared) {
        together?.report({ pointer: null });
      }
    },
    looked: () => {
      if (shared) {
        requestAnimationFrame(() => {
          const surface = plane.current?.closest<HTMLElement>('.surf');
          const at = surface && sightOf(surface);
          if (at) {
            together?.report({ view: at });
          }
        });
      }
    },
    /* a page that moves its surface itself follows no one */
    unfollow: event => {
      if (shared?.following && !(event.target as Element).closest('.co-row')) {
        together?.follow(null);
      }
    },
    follow: id => {
      together?.follow(id);
    },
  };
}

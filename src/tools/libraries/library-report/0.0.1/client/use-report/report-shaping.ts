/* Changing the size and the text of the items of a report, and what is copied of them. */
import { type Handle, K, copiedOf, removed, resized, swallowClick } from '../opened';
import { present } from '../../../../../../core/platform/present';
import { type Box, topOf } from '../../format/report';
import {
  type Edits,
  type Point,
  SELECT,
  follow,
  onPlane,
  pickedOf,
  still,
  take,
} from '../../../../../../core/client/portal/tool/kit';
import { mainSectionOf, putAt } from '../../format/compose';
import { type Sheet, movable } from '../scene';
import type { Ordering } from '../../format/format';
import type { ReportSurfaceParts } from './report-surface';
import type { ReportState } from './report-state';

/** What the other parts of the page take from here. */
export interface ReportShapingParts {
  readonly typeIn: (key: string, near?: Point) => void;
  readonly copyable: string[];
  readonly pressEdge: (sheet: Sheet) => (event: PointerEvent) => void;
  readonly typed: (value: string) => void;
  readonly pressHandle: (handle: Handle) => (event: PointerEvent) => void;
  readonly doubled: (event: MouseEvent) => void;
  readonly pointed: (event: PointerEvent) => void;
}

/** Changing the size and the text of the items of a report, and what is copied of them. */
export function makeReportShaping(
  { only, selectedBox, zoom, run, spotOf, placeOf, topmostAt, going, ids, no, items }: ReportSurfaceParts,
  {
    locked,
    plane,
    drag,
    held,
    format,
    report,
    pick,
    type,
    typing,
    shared,
    together,
    live,
    tell,
    tip,
    host,
    item,
    text,
    choose,
  }: ReportState,
): ReportShapingParts {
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
  return { typeIn, copyable, pressEdge, typed, pressHandle, doubled, pointed };
}

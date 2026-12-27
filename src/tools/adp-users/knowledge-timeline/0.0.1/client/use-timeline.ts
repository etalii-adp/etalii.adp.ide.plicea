/* What the canvas of a timeline does: choosing, dragging, linking and editing its elements. */
import {
  $,
  type DeepReadonly,
  KEYS,
  type MenuEntry,
  type Point,
  RELATION,
  type Shown,
  addsToSelection,
  canvasKeys,
  follow,
  middleOf,
  onPlane,
  selectingOf,
  showMiddle,
  still,
  take,
  thingAt,
  useHeldSelect,
  useRenaming,
  useLive,
  placeNow,
} from '../../../../../core/client/common/tool/kit';
import { followElements } from './follow';
import type { TimelineDocument, TimelineElement } from '../document';
import { type Together, WAYS, connectionPath, into, outOf } from './opened';
import { type VNode, h } from 'preact';
import type { DrawnTimeline } from './drawn-timeline';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { GRID, laidOut, placed } from './layout';
import {
  SELF,
  addAfter,
  addBelow,
  addElement,
  addRelated,
  connectionAt,
  connectionKey,
  connectionsOf,
  elementAt,
  elementKey,
  idOfKey,
  moveBy,
  placeOfId,
  relate,
  removeAll,
  resize,
  whyNotEnd,
} from './operations';
import { type Finding, NOTHING_TO_ARRANGE, arrange, findingsOf } from './arrange-and-check';
import { DAY, hasClock, readTime, textLike } from './times';
import { nth } from '../../../../../core/platform/present';

/* what Timeline shows and what its events do, worked out before it is drawn; ${tag} says which of its returns it reached */
export function useTimeline(
  {
    host,
    item,
    doc: kept,
    picked,
    pick,
    named,
    open,
    locked,
    change,
    up,
    way,
    choose,
    together,
    renaming: naming,
    rename: name,
  }: Shown<TimelineDocument> & { together?: Together },
  /* what the dialog that asks for a text shows */
  Asked: (props: { label: string; value: string }) => VNode,
): DrawnTimeline {
  /* the document as it is drawn: while something is dragged or resized, with it where the pointer has it */
  const [doc, live] = useLive<TimelineDocument>(kept);
  const [, again] = useState(0);
  useEffect(
    () =>
      together?.watch(() => {
        again(times => times + 1);
      }),
    [item.id],
  );
  const shared = together?.presence() ?? null;
  /* the element whose label is typed in place */
  const { renaming, rename, renamingNow } = useRenaming({ renaming: naming, rename: name });
  const plane = useRef<HTMLDivElement>(null);
  /* the document as it is drawn now, and what changes it, for a gesture that goes on while somebody else changes it */
  const drawnNow = useRef<{
    doc: DeepReadonly<TimelineDocument>;
    run: (operation: (doc: TimelineDocument) => string, typing?: boolean) => void;
    placeOf: (x: number, y: number) => { time: number; row: number };
  } | null>(null);
  /* the connection that is being drawn, from an element to the pointer */
  const [band, drawBand] = useState<string | null>(null);
  const relating = way === RELATION && !locked;
  const held = useHeldSelect(() => ({
    way: way ?? '',
    locked,
    busy: !!renamingNow.current || band !== null,
    choose: to => choose?.(to),
  }));
  const laid = doc ? laidOut(item.id, doc) : null;
  /* what is selected, and how it moves: an element by time and rows, a connection not at all */
  const selecting = selectingOf(
    { picked, pick, change, locked },
    element =>
      element.startsWith('e.') && laid
        ? {
            by: (doc, dx, dy) => {
              doc.elements[Number(element.slice(2))] &&
                moveBy(nth(doc.elements, Number(element.slice(2))), dx / laid.per, Math.round(dy / GRID.row));
            },
          }
        : undefined,
    { held, live },
  );
  useLayoutEffect(() => {
    const field = renaming ? plane.current?.querySelector<HTMLInputElement>('.km-edit') : null;
    if (field && document.activeElement !== field) {
      field.focus();
      field.select();
    }
  });
  /* what this page selected, told to the others while the timeline is shared */
  const markedAll = doc ? selecting.ids.flatMap(key => idOfKey(doc, key) ?? []) : [];
  useEffect(() => {
    if (shared) {
      together?.report({ selection: markedAll });
    }
  }, [!!shared, markedAll.join(' ')]);
  const followed = shared?.following?.view;
  useLayoutEffect(() => {
    const surface = plane.current?.closest<HTMLElement>('.surf');
    if (followed && surface) {
      showMiddle(surface, item.id, followed);
    }
  }, [followed?.x, followed?.y]);
  const looked = (): void => {
    if (!shared) {
      return;
    }
    requestAnimationFrame(() => {
      const surface = plane.current?.closest<HTMLElement>('.surf');
      const view = surface && middleOf(surface);
      if (view) {
        together?.report({ view });
      }
    });
  };
  useEffect(looked, [!!shared]);
  /* what is wrong, listed in the Problems while the timeline shows; picking one there selects what it is about */
  const findings = doc ? findingsOf(doc) : [];
  useEffect(() => {
    host.problems.report(
      item,
      findings.map(finding => ({
        severity: finding.severity,
        message: finding.message,
        select: () => {
          pick(finding.element);
        },
      })),
    );
  });
  useEffect(
    () => () => {
      host.problems.report(item, []);
    },
    [item.id],
  );
  const no = locked ? 'The timeline cannot be changed.' : null;
  /* changes the document and selects what the change answers; typing starts in what it added */
  const run = (operation: (doc: TimelineDocument) => string, typing = false): void => {
    if (locked) {
      return;
    }
    let next = '';
    void change(
      doc => void (next = operation(doc)),
      () => next,
      typing,
    );
  };
  const offered = (): MenuEntry[] => {
    const entry = together?.offer();
    return entry ? ['-', entry] : [];
  };
  const arranging = (): MenuEntry => ({
    label: 'Arrange diagram',
    icon: 'layout',
    disabled: no ?? (doc?.elements.length ? null : NOTHING_TO_ARRANGE),
    action: () => {
      run(d => {
        arrange(d);
        return picked;
      });
    },
  });
  /* what can be added where the menu was opened */
  const adds = (time: number, row: number): MenuEntry[] => [
    {
      label: 'Add element here',
      icon: 'plus',
      disabled: no,
      action: () => {
        run(d => addElement(d, { begin: time, end: time + 14 * DAY, row }), true);
      },
    },
    {
      label: 'Add moment here',
      disabled: no,
      action: () => {
        run(d => addElement(d, { begin: time, row }), true);
      },
    },
  ];
  if (!doc || !laid || !doc.elements.length) {
    return { stop: 0 as const, host, up, offered, arranging, adds };
  }
  const boxes = doc.elements.map(element => placed(laid, element));
  const connections = doc.connections ?? [];
  const findingOf = new Map<string, Finding>();
  for (const finding of findings) {
    if (!findingOf.has(finding.element)) {
      findingOf.set(finding.element, finding);
    }
  }
  /* where a point of the page is on the plane, and the time and the row there */
  const onIt = (x: number, y: number): Point => (plane.current ? onPlane(plane.current, { x, y }) : { x: 0, y: 0 });
  const placeOf = (x: number, y: number): { time: number; row: number } => {
    const at = onIt(x, y);
    return { time: laid.timeAt(at.x), row: laid.rowAt(at.y) };
  };
  /* the label typed in place is the element's label */
  const typed = (key: string, text: string): void => {
    renamingNow.current = null;
    rename(null);
    const at = elementAt(doc, key);
    const was = doc.elements[at]?.label;
    const label = text.trim() || (doc.elements[at]?.end === undefined ? 'Moment' : 'Element');
    if (locked || was === undefined || label === was) {
      return;
    }
    void change(d => void (nth(d.elements, at).label = label));
  };
  drawnNow.current = { doc, run, placeOf };
  /* Draws a connection from an element to the pointer (from its begin: from the pointer to it), and once it is let go
     over another element connects the two; let go on the empty timeline, it adds an element there, connected. */
  const relateFrom = (event: PointerEvent, at: number, backwards: boolean): void => {
    const surface = plane.current;
    if (!surface || locked || event.button) {
      return;
    }
    event.stopPropagation();
    event.preventDefault();
    take(event);
    surface.closest<HTMLElement>('.surf')?.focus({ preventScroll: true });
    let moved = false;
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy, now) => {
        if (!moved && still(dx, dy)) {
          return;
        }
        moved = true;
        const pointer = onIt(now.clientX, now.clientY);
        drawBand(
          backwards ? connectionPath(pointer, into(nth(boxes, at))) : connectionPath(outOf(nth(boxes, at)), pointer),
        );
      },
      up: now => {
        drawBand(null);
        if (!moved) {
          pick(elementKey(at));
          return;
        }
        /* let go in the timeline as it is drawn by now, which somebody else may have changed since the press */
        const drawn = drawnNow.current ?? { doc, run, placeOf };
        const own = placeNow(followElements, doc, drawn.doc, elementKey(at));
        if (own < 0) {
          return;
        }
        const target = thingAt(surface, now.clientX, now.clientY, 'data-elm');
        if (target !== null) {
          const other = Number(target);
          if (other === own) {
            host.shell.toast(SELF);
          } else {
            drawn.run(d => (backwards ? relate(d, other, own) : relate(d, own, other)));
          }
          return;
        }
        if (thingAt(surface, now.clientX, now.clientY, 'data-link') !== null) {
          return;
        }
        const place = drawn.placeOf(now.clientX, now.clientY);
        drawn.run(d => addRelated(d, own, place.time, place.row, backwards), true);
      },
      cancel: () => {
        drawBand(null);
      },
    });
  };
  /* A press on an element: with Relation it starts a connection from its end, and otherwise selects it and moves
     what is selected. */
  const pressElement = (at: number) => {
    const press = selecting.press(elementKey(at));
    return (event: PointerEvent): void => {
      if (renaming === elementKey(at)) {
        return;
      }
      if (relating && !addsToSelection(event)) {
        relateFrom(event, at, false);
      } else {
        press(event);
      }
    };
  };
  /* A grip of a selected period is dragged: that edge follows the pointer, and stops at the other edge. */
  const grip = (at: number, edge: 'begin' | 'end') => (event: PointerEvent) => {
    if (locked || event.button || !plane.current) {
      return;
    }
    event.stopPropagation();
    event.preventDefault();
    take(event);
    const to = (x: number, y: number): number => placeOf(x, y).time;
    let time: number | null = null;
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy, now) => {
        if (time === null && still(dx, dy)) {
          return;
        }
        time = to(now.clientX, now.clientY);
        const draft = structuredClone(live.doc) as TimelineDocument | null;
        if (!draft?.elements[at]) {
          return;
        }
        resize(draft.elements[at], edge, time);
        live.show(draft);
      },
      up: () => {
        if (time === null) {
          return;
        }
        const at2 = time;
        void change(d => {
          if (d.elements[at]) {
            resize(d.elements[at], edge, at2);
          }
        }, elementKey(at));
      },
      cancel: () => {
        live.show(null);
      },
    });
  };
  /* while something is dragged: the time its left edge would land on and its row, above it */
  const dragging = doc !== kept;
  const hint = (element: DeepReadonly<TimelineElement>): string => {
    const begin = readTime(element.begin);
    return `${begin === undefined ? element.begin : textLike(begin, hasClock(element.begin) ? element.begin : undefined)} · row ${element.row}`;
  };
  const lone = selecting.ids.length === 1 ? elementAt(doc, nth(selecting.ids, 0)) : -1;
  const boxOf = (id: string): { x: number; y: number; width: number; height: number } | undefined => {
    const at = placeOfId(doc, id);
    if (at < 0) {
      return undefined;
    }
    const box = nth(boxes, at);
    return { x: box.left - 4, y: box.middle - GRID.box / 2 - 4, width: box.right - box.left + 8, height: GRID.box + 8 };
  };
  const others = shared?.others ?? [];
  /* asks for a text in a dialog, and gives it to done */
  const ask = (title: string, label: string, value: string, ok: string, done: (text: string) => void): void => {
    host.shell.dialog(title, h(Asked, { label, value }), ok, form => {
      done($<HTMLInputElement>('#tl-ask', form).value.trim());
    });
    requestAnimationFrame(() => document.querySelector<HTMLInputElement>('.dlg #tl-ask')?.select());
  };
  const giveEnd = (at: number): void => {
    ask('Give it an end', 'End', nth(doc.elements, at).begin, 'Set', end => {
      const why = whyNotEnd(nth(doc.elements, at), end);
      if (why) {
        host.shell.toast(why);
      } else {
        run(d => {
          nth(d.elements, at).end = end;
          return elementKey(at);
        });
      }
    });
  };
  const relabel = (at: number): void => {
    ask('Relabel', 'Label', connections[at]?.label ?? '', 'Set', label => {
      run(d => {
        const one = d.connections?.[at];
        if (one) {
          if (label) {
            one.label = label;
          } else {
            delete one.label;
          }
        }
        return connectionKey(at);
      });
    });
  };
  /* what can be done to an element, a connection, or several that are selected */
  const actions = (key: string): MenuEntry[] => {
    if (selecting.ids.length > 1 && selecting.on(key)) {
      const all = selecting.ids;
      return [
        {
          label: `Delete ${all.length} selected`,
          shortcut: KEYS.remove,
          icon: 'trash',
          disabled: no,
          action: () => {
            run(d => removeAll(d, all));
          },
        },
        arranging(),
        ...offered(),
      ];
    }
    const connection = connectionAt(doc, key);
    if (connection >= 0) {
      return [
        {
          label: 'Relabel',
          shortcut: KEYS.rename,
          disabled: no,
          action: () => {
            relabel(connection);
          },
        },
        '-',
        {
          label: 'Remove relation',
          shortcut: KEYS.remove,
          icon: 'trash',
          disabled: no,
          action: () => {
            run(d => removeAll(d, [key]));
          },
        },
        arranging(),
        ...offered(),
      ];
    }
    const at = elementAt(doc, key);
    if (at < 0) {
      return [];
    }
    const element = nth(doc.elements, at);
    const count = connectionsOf(doc, at).length;
    return [
      {
        label: 'Rename',
        shortcut: KEYS.rename,
        disabled: no,
        action: () => {
          rename(key);
        },
      },
      element.end === undefined
        ? {
            label: 'Give it an end',
            disabled: no,
            action: () => {
              giveEnd(at);
            },
          }
        : {
            label: 'Remove its end',
            disabled: no,
            action: () => {
              run(d => {
                delete nth(d.elements, at).end;
                return key;
              });
            },
          },
      /* linked with an item of another document (ide-links): by its id, or by its place where it has none yet */
      host.links.entry(item, element.id ?? `@e.${at}`, no),
      '-',
      {
        label: 'Add element after',
        shortcut: KEYS.addChild,
        icon: 'plus',
        disabled: no,
        action: () => {
          run(d => addAfter(d, at), true);
        },
      },
      {
        label: 'Add element below',
        shortcut: KEYS.addSibling,
        disabled: no,
        action: () => {
          run(d => addBelow(d, at), true);
        },
      },
      '-',
      arranging(),
      {
        label: count ? `Remove, with ${count === 1 ? 'its relation' : `its ${count} relations`}` : 'Remove',
        shortcut: KEYS.remove,
        icon: 'trash',
        disabled: no,
        action: () => {
          run(d => removeAll(d, [key]));
        },
      },
      ...offered(),
    ];
  };
  /* the keys of the timeline, as every canvas has them (keys.ts) */
  const keys = canvasKeys({ selecting, actions, renaming, ways: WAYS, locked, choose });
  return {
    stop: 1 as const,
    host,
    item,
    picked,
    pick,
    named,
    open,
    locked,
    up,
    choose,
    together,
    doc,
    again,
    shared,
    renaming,
    rename,
    renamingNow,
    plane,
    band,
    relating,
    held,
    laid,
    selecting,
    looked,
    no,
    run,
    offered,
    arranging,
    adds,
    boxes,
    connections,
    findingOf,
    placeOf,
    typed,
    relateFrom,
    pressElement,
    grip,
    dragging,
    hint,
    lone,
    boxOf,
    others,
    actions,
    keys,
  };
}

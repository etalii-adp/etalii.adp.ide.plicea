/* What an open causal loop diagram shows and does, kept while it is open. */
import {
  type DeepReadonly,
  KEYS,
  type MenuEntry,
  type Point,
  RELATION,
  type Shown,
  addsToSelection,
  canvasKeys,
  middleOf,
  onPlane,
  relate,
  selectingOf,
  showMiddle,
  thingAt,
  useHeldSelect,
  useRenaming,
  useLive,
  placeNow,
} from '../../../../../core/client/portal/tool/kit';
import { followShown } from './follow';
import type { CausalLoopDocument } from '../document';
import type { Together } from './canvas-of';
import type { DrawnCausalLoops } from './drawn-causal-loops';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { CANVAS, WAYS } from './opened';
import {
  addLoop,
  addVariable,
  flipCurve,
  idOfElement,
  invertLink,
  invertSign,
  moveElement,
  removeElements,
  removeLoop,
  removeVariable,
  setCause,
  setEnd,
  setLoopCycle,
  unturnable,
} from './operations';
import { useLinkedKeys } from '../../../../ide/ide-links/0.0.1/client/public';
import { BOX, arrow, laidOut } from './layout';
import { type Finding, cycleKey, cycleName, cyclesOf, findingsOf, idsOfCycle, loopState } from './loops';
import { nth } from '../../../../../core/platform/present';

/* what CausalLoops shows and what its events do, worked out before it is drawn; ${tag} says which of its returns it reached */
export function useCausalLoops({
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
}: Shown<CausalLoopDocument> & { together?: Together }): DrawnCausalLoops {
  /* the document as it is drawn: while something is dragged, with it where the pointer has it */
  const [doc, live] = useLive<CausalLoopDocument>(kept);
  /* drawn again whenever what the others are doing changed */
  const [, again] = useState(0);
  useEffect(
    () =>
      together?.watch(() => {
        again(times => times + 1);
      }),
    [item.id],
  );
  const shared = together?.presence() ?? null;
  /* the variable or loop whose name is typed in place */
  const { renaming, rename, renamingNow } = useRenaming({ renaming: naming, rename: name });
  const plane = useRef<HTMLDivElement>(null);
  /* the document as it is drawn now, and what changes it, for a gesture that goes on while somebody else changes it */
  const drawnNow = useRef<{ doc: DeepReadonly<CausalLoopDocument>; change: typeof change } | null>(null);
  /* the arrow that is being drawn, from a variable to the pointer, as the svg draws it */
  const [band, drawBand] = useState<string | null>(null);
  const relating = way === RELATION && !locked;
  /* the loop whose mark is held down, which shows the arrows it runs through while it is */
  const [pulling, pull] = useState<number | null>(null);
  useEffect(() => {
    if (pulling === null) {
      return;
    }
    const letGo = (): void => {
      pull(null);
    };
    window.addEventListener('pointerup', letGo);
    window.addEventListener('pointercancel', letGo);
    return () => {
      window.removeEventListener('pointerup', letGo);
      window.removeEventListener('pointercancel', letGo);
    };
  }, [pulling]);
  /* Shift held chooses Select for as long as it is, where Relation is chosen */
  const held = useHeldSelect(() => ({
    way: way ?? '',
    locked,
    busy: !!renamingNow.current || band !== null,
    choose: to => choose?.(to),
  }));
  /* what is selected, and how it is selected and moved: a variable and a loop move, an arrow follows them, and the
     diagram itself (CANVAS) moves nothing */
  const selecting = selectingOf(
    { picked, pick, change, locked },
    element =>
      element === CANVAS || element.startsWith('l.')
        ? undefined
        : {
            by: (doc, dx, dy) => {
              moveElement(doc, element, dx, dy);
            },
          },
    { nudge: true, held, live },
  );
  useLayoutEffect(() => {
    const field = renaming ? plane.current?.querySelector<HTMLInputElement>('.km-edit') : null;
    if (field && document.activeElement !== field) {
      field.focus();
      field.select();
    }
  });
  /* what this page marked, told to the others while the diagram is shared */
  const markedAll = doc ? selecting.ids.flatMap(element => idOfElement(doc, element) ?? []) : [];
  useEffect(() => {
    if (shared) {
      together?.report({ selection: markedAll });
    }
  }, [!!shared, markedAll.join(' ')]);
  /* following another: the place it looks at comes to the middle of this page's surface */
  const followed = shared?.following?.view;
  useLayoutEffect(() => {
    const surface = plane.current?.closest<HTMLElement>('.surf');
    if (followed && surface) {
      showMiddle(surface, item.id, followed);
    }
  }, [followed?.x, followed?.y]);
  /* where this page looks, told to the others once the surface was moved or zoomed */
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
  const no = locked ? 'The causal loop diagram cannot be changed.' : null;
  /* changes the document and marks what the change answers; typing starts in what it added */
  const run = (operation: (doc: CausalLoopDocument) => string, typing = false): void => {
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
  /* the variables and loops that are linked with items of other documents, whose names the link icon follows
     (ide-links) */
  const linked = useLinkedKeys(host, item);
  /* the entry Collaborate, where the page offers it */
  const offered = (): MenuEntry[] => {
    const entry = together?.offer();
    return entry ? ['-', entry] : [];
  };
  /* what can be added, at a place of the document */
  const adds = (place: Point): MenuEntry[] => [
    {
      label: 'Add Variable',
      icon: 'plus',
      disabled: no,
      action: () => {
        run(d => addVariable(d, place), true);
      },
    },
    {
      label: 'Add Reinforcing Loop',
      disabled: no,
      action: () => {
        run(d => addLoop(d, 'R', place), true);
      },
    },
    {
      label: 'Add Balancing Loop',
      disabled: no,
      action: () => {
        run(d => addLoop(d, 'B', place), true);
      },
    },
  ];
  /* what can be done to the whole diagram, for the context menu beside its variables */
  const everything = (place: Point): MenuEntry[] => [...adds(place), ...offered()];
  if (!doc || !(doc.variables.length + doc.loops.length)) {
    return { stop: 0 as const, host, up, doc, everything };
  }
  const { boxes, arrows, moved, width, height } = laidOut(doc, linked);
  /* where the document places a point of the page */
  const placeOf = (event: MouseEvent): Point => {
    const on = plane.current ? onPlane(plane.current, { x: event.clientX, y: event.clientY }) : { x: 0, y: 0 };
    return { x: Math.round(on.x - moved.x), y: Math.round(on.y - moved.y) };
  };
  /* what one variable does to each other one, as a submenu that sets it */
  const causes = (at: number): MenuEntry[] =>
    doc.variables.flatMap((other, to) => {
      if (to === at) {
        return [];
      }
      const sign = doc.links.find(link => link.from === at && link.to === to)?.sign ?? null;
      return [
        {
          label: other.name,
          submenu: [
            {
              label: 'Raises it (+)',
              checked: sign === '+',
              disabled: no,
              action: () => {
                run(d => {
                  setCause(d, at, to, '+');
                  return `v.${at}`;
                });
              },
            },
            {
              label: 'Lowers it (−)',
              checked: sign === '-',
              disabled: no,
              action: () => {
                run(d => {
                  setCause(d, at, to, '-');
                  return `v.${at}`;
                });
              },
            },
            {
              label: 'Nothing',
              checked: !sign,
              disabled: no,
              action: () => {
                run(d => {
                  setCause(d, at, to, null);
                  return `v.${at}`;
                });
              },
            },
          ],
        },
      ];
    });
  /* the cycles of the arrows, and those of them a loop can be said to be, as a submenu that says it */
  const cycles = cyclesOf(doc);
  const runsThrough = (at: number): MenuEntry[] => {
    const now = cycleKey(doc.loops[at]?.members ?? []);
    if (!cycles.length) {
      return [{ label: 'The arrows make no loop yet', disabled: true }];
    }
    return [
      ...cycles.map(cycle => ({
        label: cycleName(doc, cycle),
        checked: !!now && cycleKey(idsOfCycle(doc, cycle) ?? []) === now,
        disabled: no,
        action: () => {
          run(d => setLoopCycle(d, at, cycle));
        },
      })),
      '-',
      {
        label: 'None',
        checked: !now,
        disabled: no,
        action: () => {
          run(d => setLoopCycle(d, at, null));
        },
      },
    ];
  };
  /* what is wrong with the diagram, and what with each element of it */
  const findings = findingsOf(doc);
  const findingOf = new Map<string, Finding>();
  for (const finding of findings) {
    if (!findingOf.has(finding.element)) {
      findingOf.set(finding.element, finding);
    }
  }
  /* they are listed in the Problems tool window while the diagram shows, and picking one there selects what it is about */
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
  /* the dashed lines from the mark of the loop that is held down to the middle of each arrow it runs through */
  const pulled = pulling !== null && doc.loops[pulling] ? loopState(doc, pulling) : null;
  const pulledArrows = pulled ? [...(pulled.links ?? []), ...pulled.against] : [];
  /* what can be done to a variable, a loop or an arrow, for its context menu; to several that are selected, Delete */
  const actions = (element: string): MenuEntry[] => {
    const [what, place] = element.split('.');
    const at = Number(place);
    if (selecting.ids.length > 1 && selecting.on(element)) {
      const all = selecting.ids;
      return [
        {
          label: `Delete ${all.length} selected`,
          shortcut: KEYS.remove,
          icon: 'trash',
          disabled: no,
          action: () => {
            run(d => removeElements(d, all));
          },
        },
        ...offered(),
      ];
    }
    if (what === 'l') {
      const link = doc.links[at];
      if (!link) {
        return [];
      }
      return [
        {
          label: 'Raises it (+)',
          checked: link.sign === '+',
          disabled: no,
          action: () => {
            run(d => {
              nth(d.links, at).sign = '+';
              return element;
            });
          },
        },
        {
          label: 'Lowers it (−)',
          checked: link.sign === '-',
          disabled: no,
          action: () => {
            run(d => {
              nth(d.links, at).sign = '-';
              return element;
            });
          },
        },
        {
          label: 'Comes late',
          checked: !!link.delay,
          disabled: no,
          action: () => {
            run(d => {
              nth(d.links, at).delay = !nth(d.links, at).delay || undefined;
              return element;
            });
          },
        },
        {
          label: 'Flip curve',
          icon: 'line-curve',
          checked: !!link.flipped,
          disabled: no,
          action: () => {
            run(d => flipCurve(d, at));
          },
        },
        {
          label: 'Invert direction',
          icon: 'relation',
          disabled: no ?? unturnable(doc, at),
          action: () => {
            run(d => invertLink(d, at));
          },
        },
        {
          label: 'Invert polarity',
          disabled: no,
          action: () => {
            run(d => invertSign(d, at));
          },
        },
        '-',
        {
          label: 'Delete',
          shortcut: KEYS.remove,
          icon: 'trash',
          disabled: no,
          action: () => {
            run(d => removeElements(d, [element]));
          },
        },
        ...offered(),
      ];
    }
    if (what === 'o') {
      const loop = doc.loops[at];
      if (!loop) {
        return [];
      }
      return [
        {
          label: 'Rename',
          shortcut: KEYS.rename,
          disabled: no,
          action: () => {
            rename(element);
          },
        },
        {
          label: 'Type',
          submenu: (['R', 'B'] as const).map(type => ({
            label: type === 'R' ? 'Reinforcing' : 'Balancing',
            checked: loop.type === type,
            disabled: no,
            action: () => {
              run(d => {
                nth(d.loops, at).type = type;
                return element;
              });
            },
          })),
        },
        { label: 'Runs through', submenu: runsThrough(at) },
        /* linked with an item of another document (ide-links): by its id, or by its place where it has none yet */
        host.links.entry(item, loop.id ?? `@o.${at}`, no),
        '-',
        {
          label: 'Delete',
          shortcut: KEYS.remove,
          icon: 'trash',
          disabled: no,
          action: () => {
            run(d => removeLoop(d, at));
          },
        },
        ...offered(),
      ];
    }
    if (!doc.variables[at]) {
      return [];
    }
    return [
      {
        label: 'Rename',
        shortcut: KEYS.rename,
        disabled: no,
        action: () => {
          rename(element);
        },
      },
      doc.variables.length > 1 && { label: 'Causes', submenu: causes(at) },
      host.links.entry(item, doc.variables[at].id ?? `@v.${at}`, no),
      '-',
      {
        label: 'Delete',
        shortcut: KEYS.remove,
        icon: 'trash',
        disabled: no,
        action: () => {
          run(d => removeVariable(d, at));
        },
      },
      ...offered(),
    ];
  };
  /* the name typed in place is the element's name */
  const typed = (element: string, text: string): void => {
    renamingNow.current = null;
    rename(null);
    const [what, place] = element.split('.');
    const at = Number(place);
    const list = what === 'o' ? doc.loops : doc.variables;
    const was = list[at]?.name;
    const name = text.trim() || (what === 'o' ? 'Loop' : 'Variable');
    if (locked || was === undefined || name === was) {
      return;
    }
    void change(d => void (nth<{ name: string }>(what === 'o' ? d.loops : d.variables, at).name = name));
  };
  /* the keys of the diagram, as every canvas has them (keys.ts) */
  const keys = canvasKeys({ selecting, actions, renaming, ways: WAYS, locked, choose });
  /* where a point of the page is on the diagram, as the arrows are drawn */
  const drawnAt = (x: number, y: number): Point => {
    const on = plane.current ? onPlane(plane.current, { x, y }) : { x: 0, y: 0 };
    return { x: on.x - moved.x, y: on.y - moved.y };
  };
  drawnNow.current = { doc, change };
  /* Draws an arrow from a variable (anchor) to the pointer, or from the pointer to it (towards), and once it is let go
     over another variable makes it: a new arrow, or the one that was (was) led there instead. */
  const relateFrom = (event: PointerEvent, anchor: number, towards: boolean, was?: number): void => {
    const surface = plane.current;
    if (!surface || locked) {
      return;
    }
    event.stopPropagation();
    event.preventDefault();
    /* the keys of the diagram are heard from here on, Delete for the arrow that is drawn among them */
    surface.closest<HTMLElement>('.surf')?.focus({ preventScroll: true });
    relate(event, event.currentTarget as HTMLElement, String(anchor), {
      targetAt: (x, y) => thingAt(surface, x, y, 'data-var'),
      draw: to => {
        if (!to) {
          drawBand(null);
          return;
        }
        const at = drawnAt(to.x, to.y);
        const pointer = { ...at, w: 0, h: 0 };
        drawBand(
          (towards ? arrow(pointer, nth(boxes, anchor), [], false) : arrow(nth(boxes, anchor), pointer, [], false)).d,
        );
      },
      click: () => {
        if (was === undefined) {
          pick(`v.${anchor}`);
        }
      },
      done: target => {
        /* let go in the diagram as it is drawn by now, which somebody else may have changed since the press */
        const drawn = drawnNow.current ?? { doc, change };
        const own = placeNow(followShown, doc, drawn.doc, `v.${anchor}`);
        const link = was === undefined ? undefined : placeNow(followShown, doc, drawn.doc, `l.${was}`);
        const other = Number(target);
        if (own < 0 || own === other || (link !== undefined && link < 0)) {
          return;
        }
        const [from, to] = towards ? [other, own] : [own, other];
        let at = -1;
        void drawn.change(
          d => void (at = setEnd(d, link, from, to)),
          () => (at >= 0 ? `l.${at}` : picked),
        );
      },
    });
  };
  /* a press on a variable: with Relation it starts an arrow, and otherwise selects it and moves what is selected */
  const pressVariable = (at: number) => {
    const press = selecting.press(`v.${at}`);
    return (event: PointerEvent): void => {
      if (renaming === `v.${at}`) {
        return;
      }
      if (relating && !addsToSelection(event)) {
        relateFrom(event, at, false);
      } else {
        press(event);
      }
    };
  };
  /* the arrow that is selected alone, which has its ends as handles */
  const lone =
    selecting.ids.length === 1 && nth(selecting.ids, 0).startsWith('l.') ? Number(nth(selecting.ids, 0).slice(2)) : -1;
  const loneLink = lone >= 0 && !locked ? doc.links[lone] : undefined;
  const loneDrawn = loneLink ? nth(arrows, lone) : null;
  /* the box of what another marked, where it shows */
  const boxOf = (id: string): { x: number; y: number; width: number; height: number } | undefined => {
    const variable = doc.variables.findIndex(one => one.id === id);
    if (variable >= 0) {
      const box = nth(boxes, variable);
      return { x: moved.x + box.x - box.w, y: moved.y + box.y - box.h, width: box.width, height: BOX.height };
    }
    const loop = doc.loops.find(one => one.id === id);
    return loop && { x: moved.x + loop.x - 30, y: moved.y + loop.y - 16, width: 60, height: 44 };
  };
  const others = shared?.others ?? [];
  return {
    stop: 1 as const,
    host,
    item,
    pick,
    named,
    open,
    locked,
    up,
    together,
    doc,
    shared,
    renaming,
    rename,
    renamingNow,
    plane,
    band,
    relating,
    pulling,
    pull,
    held,
    selecting,
    looked,
    everything,
    boxes,
    arrows,
    moved,
    width,
    height,
    placeOf,
    findingOf,
    pulledArrows,
    actions,
    typed,
    keys,
    relateFrom,
    pressVariable,
    lone,
    loneLink,
    loneDrawn,
    boxOf,
    others,
  };
}

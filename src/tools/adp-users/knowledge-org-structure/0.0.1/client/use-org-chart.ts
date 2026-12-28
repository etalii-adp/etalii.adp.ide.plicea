/* What an open organization structure shows and does, kept while it is open. */
import { type Dragging, type DrawnOrgChart, type OrgShown, STILL, lineEntries, walked } from './drawn-org-chart';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  type DeepReadonly,
  KEYS,
  type MenuEntry,
  RELATION,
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
  placeNow,
} from '../../../../../core/client/common/tool/kit';
import { followElements } from './follow';
import {
  type Finding,
  addLine,
  elementOfId,
  findingsOf,
  foldAll,
  idOfElement,
  relabel,
  toggleFold,
  turnLine,
  whyNotLine,
} from './folds-lines-and-findings';
import type { OrgDocument, UnitKind } from '../document';
import {
  LINE_TYPES,
  LINE_TYPE_NAMES,
  SORTS,
  TYPES,
  UNIT_TYPES,
  addBelow,
  addBeside,
  addUnit,
  childrenOf,
  moveAmong,
  moveUnder,
  parentOf,
  placesFor,
  removeElements,
  removeUnit,
  topsOf,
  typeOf,
  under,
  whyNotAmong,
  whyNotUnder,
} from './operations';
import { WAYS } from './opened';
import { BOX, laidOut, toPoint } from './layout';
import { namesIn } from '../../../../../core/platform/fields';
import { nth } from '../../../../../core/platform/present';

/* What the organization chart shows and does: its tree, its layout, and the changes of each gesture. */
export function useOrgChart({
  host,
  item,
  doc,
  picked,
  pick,
  locked,
  change,
  way,
  choose,
  together,
  renaming: naming,
  rename: name,
}: OrgShown): DrawnOrgChart {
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
  /* the unit or line whose name is typed in place */
  const { renaming, rename, renamingNow } = useRenaming({ renaming: naming, rename: name });
  const plane = useRef<HTMLDivElement>(null);
  /* the document as it is drawn now, and what changes it, for a gesture that goes on while somebody else changes it */
  const drawnNow = useRef<{
    doc: DeepReadonly<OrgDocument>;
    run: (operation: (doc: OrgDocument) => string) => void;
  } | null>(null);
  /* the line that is being drawn, from a unit to the pointer, as the svg draws it */
  const [band, drawBand] = useState<string | null>(null);
  /* the unit that is dragged onto another */
  const [dragging, drag] = useState<Dragging | null>(null);
  /* what a drag that was let go was refused for, said on the canvas until the next one */
  const [refused, refuse] = useState<string | null>(null);
  const relating = way === RELATION && !locked;
  /* Shift held chooses Select for as long as it is, where Relation is chosen */
  const held = useHeldSelect(() => ({
    way: way ?? '',
    locked,
    busy: !!renamingNow.current || band !== null || dragging !== null,
    choose: to => choose?.(to),
  }));
  /* what is selected: a unit is not moved freely, as the chart lays itself out, and goes under another by a drag */
  const selecting = selectingOf({ picked, pick, change, locked }, () => undefined, { held });
  useLayoutEffect(() => {
    const field = renaming ? plane.current?.querySelector<HTMLInputElement>('.org-edit') : null;
    if (field && document.activeElement !== field) {
      field.focus();
      field.select();
    }
  });
  /* what this page marked, told to the others while the chart is shared */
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
  /* what is wrong with the chart is listed in the Problems window while it shows, and picking one there selects what
     it is about */
  const findings: Finding[] = doc ? findingsOf(doc) : [];
  useEffect(() => {
    host.problems.report(
      item,
      findings.map(finding => ({
        severity: 'warning',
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
  const findingOf = new Map<string, Finding>();
  for (const finding of findings) {
    if (!findingOf.has(finding.element)) {
      findingOf.set(finding.element, finding);
    }
  }

  const no = locked ? 'The organization structure cannot be changed.' : null;
  /* changes the document and marks what the change answers; typing starts in what it added */
  const run = (operation: (doc: OrgDocument) => string, typing = false): void => {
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
  /* the entry Collaborate, where the page offers it */
  const offered = (): MenuEntry[] => {
    const entry = together?.offer();
    return entry ? ['-', entry] : [];
  };
  /* a submenu of every type of unit, each adding one as made says */
  const typesMenu = (made: (type: UnitKind) => (doc: OrgDocument) => string): MenuEntry[] =>
    namesIn(SORTS).flatMap((sort, i) => [
      ...(i ? ['-' as const] : []),
      ...UNIT_TYPES.filter(type => TYPES[type].sort === sort).map(type => ({
        label: TYPES[type].label,
        icon: TYPES[type].icon,
        action: () => {
          run(made(type), true);
        },
      })),
    ]);
  /* what can be done on the chart beside its units */
  const everything = (): MenuEntry[] => [
    { label: 'Add at the Top', icon: 'plus', disabled: no, submenu: typesMenu(type => d => addUnit(d, type)) },
    '-',
    {
      label: 'Expand All',
      disabled: no,
      action: () => {
        run(d => {
          foldAll(d, false);
          return picked;
        });
      },
    },
    {
      label: 'Collapse All',
      disabled: no,
      action: () => {
        run(d => {
          foldAll(d, true);
          return '';
        });
      },
    },
    ...offered(),
  ];
  /* what can be done to a unit or a line, for its context menu; to several that are selected, Delete */
  const actions = (element: string): MenuEntry[] => {
    if (!doc) {
      return [];
    }
    const [what, place] = element.split('.');
    const at = Number(place);
    if (selecting.ids.length > 1 && selecting.on(element)) {
      const all = selecting.ids;
      return [
        {
          label: `Delete ${all.length} Selected`,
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
      const line = doc.lines[at];
      if (!line) {
        return [];
      }
      return [
        {
          label: 'Relabel',
          shortcut: KEYS.rename,
          disabled: no,
          action: () => {
            rename(element);
          },
        },
        {
          label: 'Type',
          disabled: no,
          submenu: LINE_TYPE_NAMES.map(type => ({
            label: LINE_TYPES[type].label,
            checked: line.type === type,
            action: () => {
              run(d => {
                nth(d.lines, at).type = type;
                return element;
              });
            },
          })),
        },
        {
          label: 'Turn Round',
          icon: 'relation',
          disabled: no,
          action: () => {
            run(d => turnLine(d, at));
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
    const unit = doc.units[at];
    if (!unit) {
      return [];
    }
    const type = typeOf(unit.type);
    const below = under(doc, at).length;
    const kids = childrenOf(doc, at).length;
    const parent = parentOf(doc, at);
    return [
      {
        label: 'Rename',
        shortcut: KEYS.rename,
        disabled: no,
        action: () => {
          rename(element);
        },
      },
      /* linked with an item of another document (ide-links), by its id */
      host.links.entry(item, unit.id, no),
      '-',
      {
        label: `Add ${TYPES[TYPES[type].below].label} Under It`,
        shortcut: KEYS.addChild,
        icon: 'plus',
        disabled: no,
        action: () => {
          run(d => addBelow(d, at), true);
        },
      },
      { label: 'Add Under It', disabled: no, submenu: typesMenu(to => d => addBelow(d, at, to)) },
      {
        label: `Add ${TYPES[type].label} Beside It`,
        shortcut: KEYS.addSibling,
        disabled: no,
        action: () => {
          run(d => addBeside(d, at), true);
        },
      },
      {
        label: 'Type',
        disabled: no,
        submenu: UNIT_TYPES.map(one => ({
          label: TYPES[one].label,
          icon: TYPES[one].icon,
          checked: type === one,
          action: () => {
            run(d => {
              nth(d.units, at).type = one;
              return element;
            });
          },
        })),
      },
      !!kids && {
        label: unit.folded ? 'Expand' : 'Collapse',
        shortcut: KEYS.fold,
        disabled: no,
        action: () => {
          run(d => toggleFold(d, at));
        },
      },
      '-',
      {
        label: 'Move Left',
        shortcut: KEYS.moveLeft,
        disabled: no ?? whyNotAmong(doc, at, -1),
        action: () => {
          run(d => moveAmong(d, at, -1));
        },
      },
      {
        label: 'Move Right',
        shortcut: KEYS.moveRight,
        disabled: no ?? whyNotAmong(doc, at, 1),
        action: () => {
          run(d => moveAmong(d, at, 1));
        },
      },
      {
        label: 'Move Under',
        disabled: no,
        submenu: [
          {
            label: 'Nothing: to the Top',
            icon: 'up',
            disabled: parent < 0 ? 'It is at the top.' : null,
            action: () => {
              run(d => moveUnder(d, at, undefined));
            },
          },
          '-',
          ...placesFor(doc, at).map(one => ({
            label: nth(doc.units, one.at).name || '(no name)',
            depth: one.depth,
            checked: one.at === parent,
            disabled: whyNotUnder(doc, at, one.at),
            action: () => {
              run(d => moveUnder(d, at, one.at));
            },
          })),
        ],
      },
      ...lineEntries(doc, at, no, run),
      '-',
      {
        label: 'Delete',
        sub: below ? `With the ${below === 1 ? 'unit' : `${below} units`} under it` : undefined,
        shortcut: KEYS.remove,
        icon: 'trash',
        disabled: no,
        action: () => {
          run(d => removeElements(d, [element]));
        },
      },
      !!kids && {
        label: 'Delete Only This Unit',
        sub: 'What is under it goes to the unit above it',
        disabled: no,
        action: () => {
          run(d => {
            removeUnit(d, at, true);
            return '';
          });
        },
      },
      ...offered(),
    ];
  };
  /* the name typed in place is the element's name or label */
  const typedIn = (element: string, text: string): void => {
    renamingNow.current = null;
    rename(null);
    if (!doc) {
      return;
    }
    const [what, place] = element.split('.');
    const was = what === 'u' ? doc.units[Number(place)]?.name : doc.lines[Number(place)]?.label;
    if (locked || (what === 'u' && was === undefined) || text.trim() === (was ?? '')) {
      return;
    }
    void change(d => {
      relabel(d, element, text);
    });
  };
  const stopTyping = (): void => {
    renamingNow.current = null;
    rename(null);
  };
  /* the keys of the chart, as every canvas has them (keys.ts), and the arrows, which walk the chart */
  const keys = canvasKeys({
    selecting,
    actions,
    renaming,
    ways: WAYS,
    locked,
    choose,
    more: event => {
      if (!doc || !event.key.startsWith('Arrow') || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) {
        return false;
      }
      if (selecting.ids.length > 1) {
        return false;
      }
      const [what, place] = (selecting.ids[0] ?? '').split('.');
      const at = Number(place);
      if (what === 'u' && doc.units[at]) {
        const next = walked(doc, at, event.key);
        if (next >= 0) {
          pick(`u.${next}`);
        }
        return true;
      }
      const first = topsOf(doc)[0];
      if (first === undefined || what === 'l') {
        return false;
      }
      pick(`u.${first}`);
      return true;
    },
  });
  const laid = doc ? laidOut(doc) : null;
  drawnNow.current = doc && { doc, run };
  /* Draws a line from a unit to the pointer, and once it is let go makes it: on another unit, a dotted line from the
     first to the second; on the unit itself or beside every unit, nothing. */
  const connect = (event: PointerEvent, at: number): void => {
    const surface = plane.current;
    const from = laid?.byUnit.get(at);
    if (!surface || !from || locked || event.button) {
      return;
    }
    take(event);
    event.stopPropagation();
    event.preventDefault();
    /* the keys of the chart are heard from here on */
    surface.closest<HTMLElement>('.surf')?.focus({ preventScroll: true });
    let moved = false;
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy, now) => {
        if (!moved && still(dx, dy)) {
          return;
        }
        moved = true;
        drawBand(toPoint(from, onPlane(surface, { x: now.clientX, y: now.clientY })));
      },
      up: now => {
        drawBand(null);
        if (!moved) {
          pick(`u.${at}`);
          return;
        }
        /* let go in the chart as it is drawn by now, which somebody else may have changed since the press */
        const drawn = drawnNow.current;
        const target = thingAt(surface, now.clientX, now.clientY, 'data-unit');
        const own = doc && drawn ? placeNow(followElements, doc, drawn.doc, `u.${at}`) : -1;
        if (target === null || !drawn || own < 0) {
          return;
        }
        const other = Number(target);
        const { units } = drawn.doc;
        const why = units[other] ? whyNotLine(drawn.doc, nth(units, own).id, units[other].id, 'dotted') : null;
        if (why) {
          refuse(why);
          return;
        }
        refuse(null);
        drawn.run(d => addLine(d, own, other, 'dotted') || picked);
      },
      cancel: () => {
        drawBand(null);
      },
    });
  };
  /* A unit pressed and dragged onto another goes under it, with everything under it, once it is let go there. */
  const carry = (event: PointerEvent, at: number): void => {
    const surface = plane.current;
    if (!surface || locked || event.button || !doc) {
      return;
    }
    const [x, y] = [event.clientX, event.clientY];
    let going: Dragging | null = null;
    let runs = run;
    const move = (now: PointerEvent): void => {
      if (!going && Math.hypot(now.clientX - x, now.clientY - y) < STILL) {
        return;
      }
      /* over the chart as it is drawn by now, which somebody else may have changed since the press */
      const drawn = drawnNow.current ?? { doc, run };
      const own = placeNow(followElements, doc, drawn.doc, `u.${at}`);
      if (own < 0) {
        going = null;
        drag(null);
        return;
      }
      const target = thingAt(surface, now.clientX, now.clientY, 'data-unit');
      const over = target === null ? -1 : Number(target);
      const onto = over >= 0 && over !== parentOf(drawn.doc, own) && !whyNotUnder(drawn.doc, own, over) ? over : -1;
      runs = drawn.run;
      going = { at: own, point: onPlane(surface, { x: now.clientX, y: now.clientY }), onto };
      drag(going);
    };
    const end = (): void => {
      removeEventListener('pointermove', move, true);
      removeEventListener('pointerup', up, true);
      removeEventListener('pointercancel', end, true);
      drag(null);
      held.ended();
    };
    const up = (): void => {
      const was = going;
      end();
      if (!was) {
        return;
      }
      /* the click that letting go gives is not one on the unit */
      const swallow = (click: Event): void => {
        click.stopPropagation();
      };
      addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => {
        removeEventListener('click', swallow, true);
      }, 0);
      if (was.onto >= 0) {
        runs(d => moveUnder(d, was.at, was.onto));
      }
    };
    addEventListener('pointermove', move, true);
    addEventListener('pointerup', up, true);
    addEventListener('pointercancel', end, true);
  };
  /* a press on a unit: with Relation it starts a line, and otherwise selects it and carries it onto another */
  const pressUnit = (at: number) => {
    const press = selecting.press(`u.${at}`);
    return (event: PointerEvent): void => {
      if (renaming === `u.${at}`) {
        return;
      }
      if (relating && !addsToSelection(event)) {
        connect(event, at);
      } else {
        press(event);
        if (!addsToSelection(event)) {
          carry(event, at);
        }
      }
    };
  };
  /* the box of what another marked, where it shows */
  const boxOf = (id: string): { x: number; y: number; width: number; height: number } | undefined => {
    if (!doc || !laid) {
      return undefined;
    }
    const element = elementOfId(doc, id);
    if (element?.startsWith('u.')) {
      const box = laid.byUnit.get(Number(element.slice(2)));
      return box && { x: box.x, y: box.y, width: BOX.width, height: BOX.height };
    }
    const curve = element ? laid.curves[Number(element.slice(2))] : null;
    return curve
      ? {
          x: Math.min(curve.start.x, curve.end.x),
          y: Math.min(curve.start.y, curve.end.y) - 6,
          width: Math.abs(curve.end.x - curve.start.x),
          height: Math.abs(curve.end.y - curve.start.y) + 12,
        }
      : undefined;
  };
  /* the context menu of the surface: of what was right-clicked, and otherwise of the chart */
  const menu = (event: MouseEvent): void => {
    const on = (event.target as Element).closest('[data-el],[data-link]');
    const element = on?.getAttribute('data-el') ?? on?.getAttribute('data-link') ?? undefined;
    if (element && !selecting.on(element)) {
      pick(element);
    }
    host.shell.menu(element ? actions(element) : everything(), event.clientX, event.clientY);
  };
  /* the pointer of this page, told to the others while the chart is shared */
  const pointed = (event: PointerEvent): void => {
    if (shared) {
      together?.report({ pointer: onPlane(event.currentTarget as Element, { x: event.clientX, y: event.clientY }) });
    }
  };
  const away = (): void => {
    if (shared) {
      together?.report({ pointer: null });
    }
  };
  /* a page that moves its surface itself follows no one */
  const unfollow = (event: PointerEvent): void => {
    if (shared?.following && !(event.target as Element).closest('.kx,.co-row')) {
      together?.follow(null);
    }
  };
  return {
    laid,
    shared,
    others: shared?.others ?? [],
    renaming,
    rename,
    typedIn,
    stopTyping,
    renamingNow,
    plane,
    band,
    dragging,
    refused,
    clearRefused: () => {
      if (refused) {
        refuse(null);
      }
    },
    relating,
    held,
    selecting,
    findingOf,
    keys,
    menu,
    everything,
    pressUnit,
    boxOf,
    looked,
    pointed,
    away,
    unfollow,
    fold: (at: number) => {
      run(d => toggleFold(d, at));
    },
    follow: (id: string | null) => together?.follow(id),
  };
}

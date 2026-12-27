/* What an open Sankey diagram shows and does, kept while it is open. */
import { type SankeyShown, WAYS } from './opened';
import { type Dragging, type DrawnSankey, slotOf, walked } from './drawn-sankey';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  KEYS,
  type Marked,
  type MenuEntry,
  RELATION,
  addsToSelection,
  canvasKeys,
  follow,
  idsOf,
  markKept,
  middleOf,
  onPlane,
  selectingOf,
  showMiddle,
  still,
  take,
  thingAt,
  useHeldSelect,
} from '../../../../../core/client/common/tool/kit';
import {
  type Finding,
  arrange,
  elementOfId,
  findingsOf,
  idOfElement,
  relabel,
  scaleThickness,
  whyNotThicker,
} from './thickness-and-findings';
import type { FlowColour, SankeyDocument } from '../document';
import {
  COLOURS,
  addFlow,
  addNode,
  flowColourOf,
  labelOf,
  moveAmong,
  placeInColumn,
  removalSaid,
  removeElements,
  stepValue,
  whyNotAmong,
  whyNotArrange,
  whyNotFlow,
  whyNotLess,
} from './operations';
import { setColour } from './diagram-group';
import { laidOut } from './layout';
import { GEOMETRY } from './geometry';
import { present } from '../../../../../core/platform/present';

/* What the Sankey diagram shows and does: its nodes and flows, its layout, and the changes of each gesture. */
export function useSankey({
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
}: SankeyShown): DrawnSankey {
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
  /* the node whose name is typed in place */
  const [renaming, rename] = useState<string | null>(null);
  /* the same as it is this moment: Enter and Escape end a rename before the page is drawn again, and the blur of the
     field that follows then names nothing, so that a name is not given twice, nor given at all after Escape */
  const renamingNow = useRef<string | null>(null);
  renamingNow.current = renaming;
  const plane = useRef<HTMLDivElement>(null);
  /* the element that is marked, by its id, and the document it was marked in */
  const marked = useRef<Marked<NonNullable<typeof doc>>>({});
  /* the flow that is being drawn, from a node to the pointer */
  const [band, drawBand] = useState<string | null>(null);
  /* the node that is dragged up or down its column */
  const [dragging, drag] = useState<Dragging | null>(null);
  /* what a gesture that was let go was refused for, said on the canvas until the next one */
  const [refused, refuse] = useState<string | null>(null);
  const relating = way === RELATION && !locked;
  /* Shift held chooses Select for as long as it is, where Relation is chosen */
  const held = useHeldSelect(() => ({
    way: way ?? '',
    locked,
    busy: !!renamingNow.current || band !== null || dragging !== null,
    choose: to => choose?.(to),
  }));
  /* what is selected: a node is not moved freely, as the diagram lays itself out, and changes its place by a drag */
  const selecting = selectingOf({ picked, pick, change, locked }, () => undefined, { held });
  useLayoutEffect(() => {
    const field = renaming ? plane.current?.querySelector<HTMLInputElement>('.sk-edit') : null;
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
  /* what is marked stays marked where another's change gave it another place, as a node taken away before it */
  useLayoutEffect(() => {
    if (!shared || !doc) {
      return;
    }
    const now = markKept(marked.current, doc, picked, {
      idAt: (of, at) => (idsOf(at).length === 1 ? idOfElement(of, idsOf(at)[0]) : undefined),
      placeOf: elementOfId,
    });
    marked.current = now.marked;
    if (now.pick) {
      pick(now.pick);
    }
  });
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
  /* what is wrong with the diagram is listed in the Problems window while it shows, and picking one there selects what
     it is about */
  const findings: Finding[] = doc ? findingsOf(doc) : [];
  useEffect(() => {
    host.problems.report(
      item,
      findings.map(finding => ({
        severity: finding.severity,
        message: finding.message,
        select: finding.element
          ? () => {
              pick(finding.element);
            }
          : undefined,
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

  const no = locked ? 'The Sankey diagram cannot be changed.' : null;
  /* changes the document and marks what the change answers; typing starts in what it added */
  const run = (operation: (doc: SankeyDocument) => string, typing = false): void => {
    if (locked) {
      return;
    }
    let next = '';
    void change(
      doc => void (next = operation(doc)),
      () => next,
    ).then(() => {
      if (typing && next) {
        rename(next);
      }
    });
  };
  /* the entry Collaborate, where the page offers it */
  const offered = (): MenuEntry[] => {
    const entry = together?.offer();
    return entry ? ['-', entry] : [];
  };
  /* the colours a node or a flow can be, for a submenu */
  const coloursMenu = (now: string | undefined, set: (doc: SankeyDocument, colour: string) => void): MenuEntry[] => [
    {
      label: 'Default',
      checked: !now,
      action: () => {
        run(d => {
          set(d, '');
          return picked;
        });
      },
    },
    '-',
    ...COLOURS.map(word => ({
      label: word[0].toUpperCase() + word.slice(1),
      checked: now === word,
      action: () => {
        run(d => {
          set(d, word);
          return picked;
        });
      },
    })),
  ];
  /* what can be done on the diagram beside its nodes and flows */
  const everything = (): MenuEntry[] => [
    {
      label: 'Add Node',
      icon: 'plus',
      disabled: no,
      action: () => {
        run(d => addNode(d), true);
      },
    },
    '-',
    {
      label: 'Arrange Diagram',
      icon: 'wand',
      disabled: no ?? (doc ? whyNotArrange(doc) : null),
      action: () => {
        run(d => arrange(d));
      },
    },
    {
      label: 'Thicker',
      icon: 'plus',
      disabled: no ?? (doc ? whyNotThicker(doc, 1) : null),
      action: () => {
        run(d => {
          scaleThickness(d, 1);
          return picked;
        });
      },
    },
    {
      label: 'Thinner',
      icon: 'minus',
      disabled: no ?? (doc ? whyNotThicker(doc, -1) : null),
      action: () => {
        run(d => {
          scaleThickness(d, -1);
          return picked;
        });
      },
    },
    {
      label: 'Flows Take the Colour Of',
      disabled: no,
      submenu: (
        [
          ['target', 'The Node They Reach'],
          ['source', 'The Node They Leave'],
        ] as Array<[FlowColour, string]>
      ).map(([one, label]) => ({
        label,
        checked: doc ? flowColourOf(doc) === one : false,
        action: () => {
          run(d => {
            if (one === 'source') {
              d['flow-color'] = 'source';
            } else {
              delete d['flow-color'];
            }
            return picked;
          });
        },
      })),
    },
    ...offered(),
  ];
  /* what can be done to a node or a flow, for its context menu; to several that are selected, Delete */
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
    if (what === 'f') {
      const flow = doc.flows[at];
      if (!flow) {
        return [];
      }
      return [
        {
          label: 'Increase Value',
          shortcut: KEYS.increase,
          icon: 'plus',
          disabled: no,
          action: () => {
            run(d => stepValue(d, at, 1));
          },
        },
        {
          label: 'Decrease Value',
          shortcut: KEYS.decrease,
          icon: 'minus',
          disabled: no ?? whyNotLess(doc, at),
          action: () => {
            run(d => stepValue(d, at, -1));
          },
        },
        {
          label: 'Colour',
          icon: 'brush',
          disabled: no,
          submenu: coloursMenu(flow.color, (d, colour) => {
            setColour(d.flows[at], colour);
          }),
        },
        {
          label: 'Turn Round',
          icon: 'relation',
          disabled:
            no ?? whyNotFlow({ ...doc, flows: doc.flows.filter((_, place) => place !== at) }, flow.to, flow.from),
          action: () => {
            run(d => {
              const one = d.flows[at];
              [one.from, one.to] = [one.to, one.from];
              return element;
            });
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
    const node = doc.nodes[at];
    if (!node) {
      return [];
    }
    const columns = Math.max(1, ...laidOut(doc).bars.map(bar => bar.column + 1)) + 1;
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
      host.links.entry(item, node.id, no),
      '-',
      {
        label: 'Add Flow To',
        icon: 'relation',
        disabled: no,
        submenu: doc.nodes.flatMap((other, place) =>
          place === at || !other.id
            ? []
            : [
                {
                  label: labelOf(other),
                  disabled: whyNotFlow(doc, node.id, other.id),
                  action: () => {
                    run(d => addFlow(d, at, place));
                  },
                },
              ],
        ),
      },
      {
        label: 'Add Node After It',
        icon: 'plus',
        shortcut: KEYS.addSibling,
        disabled: no,
        action: () => {
          run(d => addNode(d, undefined, d.nodes[at].column, at + 1), true);
        },
      },
      {
        label: 'Colour',
        icon: 'brush',
        disabled: no,
        submenu: coloursMenu(node.color, (d, colour) => {
          setColour(d.nodes[at], colour);
        }),
      },
      {
        label: 'Column',
        disabled: no,
        submenu: [
          {
            label: 'Placed by Its Flows',
            checked: node.column === undefined,
            action: () => {
              run(d => {
                delete d.nodes[at].column;
                return element;
              });
            },
          },
          '-',
          ...Array.from({ length: columns }, (_, i) => ({
            label: `Column ${i + 1}`,
            checked: node.column === i + 1,
            action: () => {
              run(d => {
                d.nodes[at].column = i + 1;
                return element;
              });
            },
          })),
        ],
      },
      '-',
      {
        label: 'Move Up',
        shortcut: KEYS.moveUp,
        disabled: no ?? whyNotAmong(doc, at, -1),
        action: () => {
          run(d => moveAmong(d, at, -1));
        },
      },
      {
        label: 'Move Down',
        shortcut: KEYS.moveDown,
        disabled: no ?? whyNotAmong(doc, at, 1),
        action: () => {
          run(d => moveAmong(d, at, 1));
        },
      },
      '-',
      {
        label: 'Delete',
        sub: removalSaid(doc, at),
        shortcut: KEYS.remove,
        icon: 'trash',
        disabled: no,
        action: () => {
          run(d => removeElements(d, [element]));
        },
      },
      ...offered(),
    ];
  };
  /* the name typed in place is the node's name */
  const typedIn = (element: string, text: string): void => {
    renamingNow.current = null;
    rename(null);
    if (!doc) {
      return;
    }
    const was = doc.nodes[Number(element.slice(2))]?.name;
    if (locked || was === undefined || !text.trim() || text.trim() === was) {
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
  const laid = doc ? laidOut(doc) : null;
  /* the keys of the diagram, as every canvas has them (keys.ts), and the arrows, which walk a column and along the
     flows */
  const keys = canvasKeys({
    selecting,
    actions,
    renaming,
    ways: WAYS,
    locked,
    choose,
    more: event => {
      if (!doc || !laid || !event.key.startsWith('Arrow') || event.ctrlKey || event.metaKey || event.altKey) {
        return false;
      }
      if (event.shiftKey || selecting.ids.length > 1) {
        return false;
      }
      const [what, place] = (selecting.ids[0] ?? '').split('.');
      const at = Number(place);
      if (what === 'f' && doc.flows[at]) {
        return false;
      }
      if (what === 'n' && doc.nodes[at]) {
        const next = walked(doc, at, event.key);
        if (next >= 0) {
          pick(`n.${next}`);
        }
        return true;
      }
      if (!laid.bars[0]) {
        return false;
      }
      pick(`n.${laid.bars[0].at}`);
      return true;
    },
  });
  /* Draws a flow from a node to the pointer, and once it is let go makes it: on another node, a flow from the first to
     the second; on the node itself or beside every node, nothing. */
  const connect = (event: PointerEvent, at: number): void => {
    const surface = plane.current;
    const from = laid?.byNode.get(at);
    if (!surface || !from || locked || event.button) {
      return;
    }
    take(event);
    event.stopPropagation();
    event.preventDefault();
    /* the keys of the diagram are heard from here on */
    surface.closest<HTMLElement>('.surf')?.focus({ preventScroll: true });
    let moved = false;
    const start = { x: from.x + GEOMETRY.width, y: from.y + from.height / 2 };
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy, now) => {
        if (!moved && still(dx, dy)) {
          return;
        }
        moved = true;
        const point = onPlane(surface, { x: now.clientX, y: now.clientY });
        drawBand(`M${start.x.toFixed(1)} ${start.y.toFixed(1)}L${point.x.toFixed(1)} ${point.y.toFixed(1)}`);
      },
      up: now => {
        drawBand(null);
        if (!moved) {
          pick(`n.${at}`);
          return;
        }
        const target = thingAt(surface, now.clientX, now.clientY, 'data-node');
        if (target === null || !doc) {
          return;
        }
        const other = Number(target);
        const why = doc.nodes[other] ? whyNotFlow(doc, doc.nodes[at].id, doc.nodes[other].id) : null;
        if (why) {
          refuse(why);
          return;
        }
        refuse(null);
        run(d => addFlow(d, at, other) || picked);
      },
      cancel: () => {
        drawBand(null);
      },
    });
  };
  /* A node pressed and dragged up or down takes another place in its column once it is let go: the nodes it passes
     make room for it. */
  const carry = (event: PointerEvent, at: number): void => {
    const surface = plane.current;
    const bar = laid?.byNode.get(at);
    if (!surface || !bar || !laid || locked || event.button || !doc) {
      return;
    }
    const column = laid.columns[bar.column].map(place => present(laid.byNode.get(place), 'laid.byNode.get(place)'));
    const startY = onPlane(surface, { x: event.clientX, y: event.clientY }).y;
    let going: Dragging | null = null;
    const move = (now: PointerEvent): void => {
      const y = onPlane(surface, { x: now.clientX, y: now.clientY }).y;
      if (!going && Math.abs(y - startY) < 4) {
        return;
      }
      const dy = y - startY;
      going = { at, dy, slot: slotOf(column, bar, bar.y + bar.height / 2 + dy) };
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
      /* the click that letting go gives is not one on the node */
      const swallow = (click: Event): void => {
        click.stopPropagation();
      };
      addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => {
        removeEventListener('click', swallow, true);
      }, 0);
      run(d => placeInColumn(d, at, bar.y + bar.height / 2 + was.dy) || picked);
    };
    addEventListener('pointermove', move, true);
    addEventListener('pointerup', up, true);
    addEventListener('pointercancel', end, true);
  };
  /* a press on a node: with Relation it starts a flow, and otherwise selects it and carries it up or down */
  const pressNode = (at: number) => {
    const press = selecting.press(`n.${at}`);
    return (event: PointerEvent): void => {
      if (renaming === `n.${at}`) {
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
    if (element?.startsWith('n.')) {
      const bar = laid.byNode.get(Number(element.slice(2)));
      return bar && { x: bar.x, y: bar.y, width: GEOMETRY.width, height: bar.height };
    }
    const band = element ? laid.byFlow.get(Number(element.slice(2))) : undefined;
    return band
      ? {
          x: band.from.x + GEOMETRY.width,
          y: Math.min(band.y0, band.y1) - band.thickness / 2,
          width: band.to.x - band.from.x - GEOMETRY.width,
          height: Math.abs(band.y1 - band.y0) + band.thickness,
        }
      : undefined;
  };
  /* the context menu of the surface: of what was right-clicked, and otherwise of the diagram */
  const menu = (event: MouseEvent): void => {
    const on = (event.target as Element).closest('[data-el],[data-link]');
    const element = on?.getAttribute('data-el') ?? on?.getAttribute('data-link') ?? undefined;
    if (element && !selecting.on(element)) {
      pick(element);
    }
    host.shell.menu(element ? actions(element) : everything(), event.clientX, event.clientY);
  };
  /* the pointer of this page, told to the others while the diagram is shared */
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
    pressNode,
    boxOf,
    looked,
    pointed,
    away,
    unfollow,
    follow: (id: string | null) => together?.follow(id),
  };
}

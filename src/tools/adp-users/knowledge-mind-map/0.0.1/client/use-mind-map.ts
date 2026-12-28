/* What an open mind map shows and does, kept while it is open. */
import {
  type DeepReadonly,
  KEYS,
  type KeyScope,
  type MenuEntry,
  type Shown,
  middleOf,
  onPlane,
  showMiddle,
  still,
  take,
  useRenaming,
} from '../../../../../core/client/portal/tool/kit';
import type { MindMapDocument, MindNode } from '../document';
import { type Placed, type Together, laidOut } from './laid-out';
import { followNodes } from './follow';
import { type DrawnMindMap, dropOn, walk } from './drawn-mind-map';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { noteMark, noteMarked, useNotes } from './notes';
import {
  MODE_LABELS,
  TEXT_MODES,
  addChild,
  addNote,
  addSibling,
  foldAll,
  mapMode,
  moveIn,
  moveOut,
  moveTo,
  moveUnder,
  movedCopy,
  nodeAt,
  parentOf,
  placeOf,
  placesFor,
  remove,
  setMapMode,
  setMode,
  toggleFold,
  whyNotIn,
  whyNotOut,
  whyNotUnder,
} from './operations';
import { useLinkedKeys } from '../../../../ide/ide-links/0.0.1/client/public';
import { present } from '../../../../../core/platform/present';

/* what MindMap shows and what its events do, worked out before it is drawn; ${tag} says which of its returns it reached */
export function useMindMap({
  host,
  item,
  doc,
  picked,
  pick,
  named,
  open,
  up,
  locked,
  change,
  together,
  renaming: naming,
  rename: name,
}: Shown<MindMapDocument> & { together?: Together }): DrawnMindMap {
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
  /* the node that is dragged among its siblings and the place it is at, for the document it was dragged on, and the node
     it goes under where it is let go now, by its path as the dragged map is drawn */
  const [dragging, drag] = useState<{ path: string; to: number; of: object; onto?: string | undefined } | null>(null);
  /* the node whose text is typed in place */
  const { renaming, rename, renamingNow } = useRenaming({ renaming: naming, rename: name });
  /* the marked node takes the focus once it is drawn, after a key or the menu changed what is marked */
  const focusing = useRef(false);
  const plane = useRef<HTMLDivElement>(null);
  const laid = useRef<Placed[]>([]);
  /* the map as it is drawn now, and what changes it, for a drag that goes on while somebody else changes it */
  const drawnNow = useRef<{ doc: DeepReadonly<MindMapDocument>; change: typeof change }>({
    doc: { root: { text: '' } },
    change,
  });
  useLayoutEffect(() => {
    const field = renaming ? plane.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>('.km-edit') : null;
    if (field && document.activeElement !== field) {
      field.focus();
      field.select();
      return;
    }
    if (!focusing.current || renaming) {
      return;
    }
    focusing.current = false;
    plane.current?.querySelector<HTMLElement>(`.kn[data-el="${picked}"]`)?.focus();
  });
  /* the notes of the map: what draws them, and the keys of the one that is selected */
  const notes = useNotes({
    doc: doc?.root ? doc : { root: { text: '' } },
    picked,
    pick,
    change,
    locked,
    plane,
    menu: (entries, x, y) => {
      host.shell.menu(entries, x, y);
    },
  });
  /* what this page marked, told to the others while the mind map is shared: a node, or a note */
  const markedNow = doc?.root ? (nodeAt(doc, picked)?.id ?? noteMarked(picked) ?? undefined) : undefined;
  useEffect(() => {
    if (shared) {
      together?.report({ selection: markedNow ? [markedNow] : [] });
    }
  }, [!!shared, markedNow]);
  /* following another: the place it looks at comes to the middle of this page's surface (FR-027) */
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
  /* the nodes that are linked with items of other documents, which show the link icon after their names (ide-links) */
  const linked = useLinkedKeys(host, item);
  if (!doc?.root) {
    return { stop: 0 as const, up };
  }
  const drawn = dragging?.of === doc ? movedCopy(doc, dragging.path, dragging.to) : doc;
  const moving = dragging?.of === doc ? `${parentOf(dragging.path)}.${dragging.to}` : '';
  const onto = dragging?.of === doc ? (dragging.onto ?? '') : '';
  const { nodes, notes: placedNotes, origin, width, height } = laidOut(drawn, linked);
  laid.current = nodes;
  /* the others' marked nodes, where they show */
  const others = shared?.others ?? [];
  const boxOf = (id: string): { x: number; y: number; width: number; height: number } | undefined => {
    const one = nodes.find(placed => placed.node.id === id) ?? placedNotes.find(placed => placed.note.id === id);
    return one && { x: one.x, y: one.y, width: one.width, height: one.height };
  };
  /* the entry Collaborate, where the page offers it */
  const offered = (): MenuEntry[] => {
    const entry = together?.offer();
    return entry ? ['-', entry] : [];
  };
  /* marks a node and gives it the focus */
  const mark = (path: string): void => {
    focusing.current = true;
    pick(path);
  };
  /* changes the document as an operation does, and marks the node it answers; typing starts in a node it added */
  const run = (operation: (doc: MindMapDocument) => string, typing = false): void => {
    if (locked) {
      return;
    }
    let next = '';
    focusing.current = true;
    void change(
      doc => void (next = operation(doc)),
      () => next,
      typing,
    ).then(() => {
      /* the marked node takes the focus once more where it is now: a node that moved to another parent is drawn anew,
         and the one that had the focus may be gone, with the keys that would have reached the map */
      focusing.current = true;
      again(times => times + 1);
    });
  };
  const typed = (path: string, text: string): void => {
    renamingNow.current = null;
    rename(null);
    focusing.current = true;
    const was = nodeAt(doc, path)?.text;
    if (locked || was === undefined || text.trim() === was) {
      return;
    }
    void change(
      doc =>
        void (present(nodeAt(doc, path), 'nodeAt(doc, path)').text =
          text.trim() || (path === 'r' ? 'Central topic' : 'Branch')),
    );
  };
  const node = (path: string): DeepReadonly<MindNode> | undefined => (path ? nodeAt(doc, path) : undefined);
  /* the side of the central topic a node is drawn on: 1 to the right, -1 to the left, 0 for the topic */
  const sideOf = (path: string): number => laid.current.find(one => one.path === path)?.side ?? 1;
  /* what can be done to a node, for its context menu */
  const actions = (path: string): MenuEntry[] => {
    const one = node(path);
    if (!one) {
      return [];
    }
    const root = path === 'r';
    const siblings = root ? 0 : (node(parentOf(path))?.children?.length ?? 0);
    const no = locked ? 'The mind map cannot be changed.' : null;
    return [
      {
        label: 'Add Branch',
        shortcut: KEYS.addChild,
        icon: 'plus',
        disabled: no,
        action: () => {
          run(d => addChild(d, path), true);
        },
      },
      !root && {
        label: 'Add Sibling',
        shortcut: KEYS.addSibling,
        disabled: no,
        action: () => {
          run(d => addSibling(d, path), true);
        },
      },
      {
        label: 'Rename',
        shortcut: KEYS.rename,
        disabled: no,
        action: () => {
          rename(path);
        },
      },
      /* how its text shows: in the map's mode, or in one of its own */
      {
        label: 'Text Mode',
        disabled: no,
        submenu: [
          {
            label: `As the Map (${MODE_LABELS[mapMode(doc)]})`,
            checked: !one.mode,
            action: () => {
              run(d => setMode(d, path, undefined));
            },
          },
          '-',
          ...TEXT_MODES.map(mode => ({
            label: MODE_LABELS[mode],
            checked: one.mode === mode,
            action: () => {
              run(d => setMode(d, path, mode));
            },
          })),
        ],
      },
      /* linked with an item of another document (ide-links): by its id, or by its path where it has none yet */
      host.links.entry(item, one.id ?? `@${path}`, no),
      !!one.children?.length && {
        label: one.folded ? 'Expand' : 'Collapse',
        shortcut: KEYS.fold,
        disabled: no,
        action: () => {
          run(d => toggleFold(d, path));
        },
      },
      !root && '-',
      !root && {
        label: 'Move Up',
        shortcut: KEYS.moveUp,
        disabled: no ?? (placeOf(path) === 0 ? 'It is the first.' : null),
        action: () => {
          run(d => moveTo(d, path, placeOf(path) - 1));
        },
      },
      !root && {
        label: 'Move Down',
        shortcut: KEYS.moveDown,
        disabled: no ?? (placeOf(path) === siblings - 1 ? 'It is the last.' : null),
        action: () => {
          run(d => moveTo(d, path, placeOf(path) + 1));
        },
      },
      !root && {
        label: 'Move In',
        sub: 'Under the branch before it',
        shortcut: sideOf(path) < 0 ? KEYS.moveLeft : KEYS.moveRight,
        disabled: no ?? whyNotIn(doc, path),
        action: () => {
          run(d => moveIn(d, path));
        },
      },
      !root && {
        label: 'Move Out',
        sub: 'Next to the node it is under',
        shortcut: sideOf(path) < 0 ? KEYS.moveRight : KEYS.moveLeft,
        disabled: no ?? whyNotOut(doc, path),
        action: () => {
          run(d => moveOut(d, path));
        },
      },
      !root && {
        label: 'Move To',
        disabled: no,
        submenu: placesFor(doc, path).map(place => ({
          label: place.text || '(no text)',
          depth: place.depth,
          disabled: whyNotUnder(doc, path, place.path),
          action: () => {
            run(d => moveUnder(d, path, place.path));
          },
        })),
      },
      !root && '-',
      !root && {
        label: 'Delete',
        shortcut: KEYS.remove,
        icon: 'trash',
        disabled: no,
        action: () => {
          run(d => remove(d, path));
        },
      },
      ...offered(),
    ];
  };
  /* what can be done to the whole map, for the context menu beside its nodes */
  const everything = (at: { x: number; y: number } | null): MenuEntry[] => {
    const no = locked ? 'The mind map cannot be changed.' : null;
    return [
      {
        label: 'Add Branch',
        icon: 'plus',
        disabled: no,
        action: () => {
          run(d => addChild(d, 'r'), true);
        },
      },
      /* a note where the menu was opened, counted from the middle of the central topic */
      {
        label: 'Add Note',
        icon: 'note',
        disabled: no,
        action: () => {
          run(d =>
            noteMark(
              addNote(d, at ? { x: at.x - origin.x, y: at.y - origin.y } : { x: 40, y: 60 }, {
                author: host.shell.me(),
              }),
            ),
          );
        },
      },
      '-',
      /* the mode the nodes without one of their own show their text in */
      {
        label: 'Text Mode',
        disabled: no,
        submenu: TEXT_MODES.map(mode => ({
          label: MODE_LABELS[mode],
          checked: mapMode(doc) === mode,
          action: () => {
            run(d => {
              setMapMode(d, mode);
              return picked;
            });
          },
        })),
      },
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
            return nodeAt(d, picked) ? picked : '';
          });
        },
      },
      ...offered(),
    ];
  };
  /* The keys (keys.ts): those of the menu of the node or note that is selected, and besides them the arrows, which go
     from node to node, or to the central topic where none is selected. */
  const keys: KeyScope = {
    commands: () => {
      if (renaming) {
        return [];
      }
      const notesNow = notes.commands();
      return notesNow.length ? notesNow : node(picked) ? actions(picked) : [];
    },
    keys: event => {
      if (renaming || notes.key(event)) {
        return !renaming;
      }
      if (!event.key.startsWith('Arrow') || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) {
        return false;
      }
      const path = node(picked) ? picked : '';
      if (!path) {
        mark('r');
      } else {
        const from = laid.current.find(one => one.path === path);
        const to = from && walk(laid.current, from, event.key);
        if (to) {
          mark(to.path);
        }
      }
      return true;
    },
  };
  drawnNow.current = { doc, change };
  /* a node that is pressed and moved goes up or down among its siblings, which make room for it at once, or onto
     another node, which it goes under once it is let go there */
  const press = (event: PointerEvent, pressed: string): void => {
    if (event.button || pressed === 'r' || locked || renaming) {
      return;
    }
    /* the map the node is dragged in, what changes it and the node's path there: those of now, also once somebody else
       changed the map while it is dragged */
    let of = drawnNow.current;
    let path = pressed;
    let gone = false;
    const catchUp = (): void => {
      const now = drawnNow.current;
      if (now.doc === of.doc) {
        return;
      }
      const at = followNodes(of.doc, now.doc).at(path);
      gone ||= at === undefined;
      path = at ?? path;
      parent = parentOf(path);
      to = to === null ? null : placeOf(path);
      target = undefined;
      of = now;
    };
    /* the node is moved among its siblings, and the plane stays where it is */
    take(event);
    const [x, y] = [event.clientX, event.clientY];
    let parent = parentOf(path);
    let to: number | null = null;
    let target: string | undefined;
    const move = (moved: PointerEvent): void => {
      catchUp();
      if (gone) {
        return;
      }
      if (to === null && still(moved.clientX - x, moved.clientY - y)) {
        return;
      }
      const at = plane.current && onPlane(plane.current, { x: moved.clientX, y: moved.clientY });
      if (!at) {
        return;
      }
      const was = to;
      to ??= placeOf(path);
      /* the node it is dragged over, as the map is drawn now, with the dragged node where it is now */
      const now = `${parent}.${to}`;
      const over = dropOn(laid.current, now, at);
      if (over?.swap !== undefined) {
        to = over.swap;
      } else if (!over) {
        /* Over no node: the sibling nearest the pointer, where they are drawn now, is the place it goes to, once the
           pointer is past its middle from where the dragged node is, so that a sibling is not moved aside before it
           can be reached and let go onto. */
        const own = laid.current.find(one => one.path === now);
        let nearest: Placed | undefined;
        let best = Infinity;
        for (const one of laid.current) {
          if (one.path === 'r' || one.path === now || parentOf(one.path) !== parent) {
            continue;
          }
          const far = Math.hypot(one.x + one.width / 2 - at.x, one.y + one.height / 2 - at.y);
          if (far < best) {
            [best, nearest] = [far, one];
          }
        }
        const middle = nearest ? nearest.y + nearest.height / 2 : 0;
        if (own && nearest && (own.y < nearest.y ? at.y > middle : at.y < middle)) {
          to = placeOf(nearest.path);
        }
      }
      const onto = over?.onto;
      if (to !== was || onto !== target) {
        target = onto;
        drag({ path, to, of: of.doc, onto });
      }
    };
    const end = (): void => {
      removeEventListener('pointermove', move, true);
      removeEventListener('pointerup', end, true);
      removeEventListener('pointercancel', end, true);
      catchUp();
      if (to === null || gone) {
        drag(null);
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
      const place = to;
      if (target !== undefined) {
        /* the node goes under the one it was let go onto: in the map as it was drawn, the dragged node at its place */
        const under = target;
        let next = '';
        focusing.current = true;
        void of
          .change(
            doc => {
              moveTo(doc, path, place);
              next = moveUnder(doc, `${parent}.${place}`, under);
            },
            () => next,
          )
          .finally(() => {
            focusing.current = true;
            drag(null);
          });
        return;
      }
      if (place === placeOf(path)) {
        drag(null);
        return;
      }
      focusing.current = true;
      void of
        .change(doc => void moveTo(doc, path, place), `${parent}.${place}`)
        .finally(() => {
          focusing.current = true;
          drag(null);
        });
    };
    addEventListener('pointermove', move, true);
    addEventListener('pointerup', end, true);
    addEventListener('pointercancel', end, true);
  };
  return {
    stop: 1 as const,
    host,
    item,
    picked,
    pick,
    named,
    open,
    up,
    locked,
    together,
    shared,
    dragging,
    renaming,
    rename,
    renamingNow,
    focusing,
    plane,
    notes,
    looked,
    linked,
    moving,
    onto,
    nodes,
    placedNotes,
    width,
    height,
    others,
    boxOf,
    run,
    typed,
    actions,
    everything,
    keys,
    press,
  };
}

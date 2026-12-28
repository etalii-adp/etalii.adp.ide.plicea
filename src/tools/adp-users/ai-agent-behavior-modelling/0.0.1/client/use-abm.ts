/* What the canvas of an agent behavior model does: choosing, dragging, folding and editing its nodes. */
import {
  type AbmShown,
  type Dragging,
  type DrawnAbm,
  type Landing,
  type NotesField,
  laidLanding,
  landingIn,
  landingOf,
  offsetsOf,
  walked,
} from './drawn-abm';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { findingsOf, keywordOfNode, readBehavior, takesAnotherChild } from '../format/body';
import { FAMILIES, WAYS, elementOf, laidOut, nodeIdOf, registrationOf, removedAll } from './opened';
import { readRegistration } from '../format/registration';
import type { AbmNode, Behavior, Finding } from '../format/abm-shapes';
import { NODE, arranged, drawnAfter, dropOf, subtreeOf } from '../format/layout';
import {
  $,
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
} from '../../../../../core/client/portal/tool/kit';
import { type Edited, addNode, setKind, setLabel, setNotes } from '../format/edit';
import { type Arranged, arrange, dropNode } from '../format/arrange';
import { KINDS, counted, familyOf } from '../format/kinds';
import { followElements } from './follow';
import { h } from 'preact';
import { present } from '../../../../../core/platform/present';
import { kindsFor, moveAmong, moveNode, whyNotUnder } from '../format/move-node';
import { namesIn } from '../../../../../core/platform/fields';

/* What the behavior tree of an agent's model shows and does: the tree read from its file, its layout, and the
   changes of each gesture. */
export function useAbm(props: AbmShown, NotesField: NotesField): DrawnAbm {
  const { host, item, doc, picked, pick, locked, change, way, choose, together } = props;
  const text = doc?.text ?? '';
  const behavior = useMemo(() => readBehavior(text), [text]);
  /* the registration beside the file: it keeps the rows that were dragged; once it arrives the diagram is drawn again */
  const registration = registrationOf(host, item);
  useEffect(() => {
    if (!registration.arriving || !item.parent) {
      return;
    }
    const owner = item.parent;
    const stop = host.hierarchy.onArrive(() => {
      if (host.hierarchy.file(owner, registration.path, true) === undefined) {
        return;
      }
      stop();
      host.shell.redraw();
    });
    return stop;
  }, [registration.arriving, item.id]);
  const read = useMemo(() => readRegistration(registration.text), [registration.text]);
  const stored = read.layout;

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
  const { renaming, rename, renamingNow } = useRenaming(props);
  const plane = useRef<HTMLDivElement>(null);
  /* the tree as it is drawn now, and what changes it, for a line that is drawn while somebody else changes it */
  const drawnNow = useRef<{ text: string; behavior: Behavior; run: (made: (text: string) => Edited) => void } | null>(
    null,
  );
  const [band, drawBand] = useState<string | null>(null);
  const [dragging, drag] = useState<Dragging | null>(null);
  /* a drop that was let go, drawn where it lands until the files say so */
  const [settled, settle] = useState<Landing | null>(null);
  const landing = landingIn(settled, text, registration.text);
  useEffect(() => {
    if (settled && !landing) {
      settle(null);
    }
  }, [text, registration.text]);
  /* what each node is drawn as, which follows it where a move gives it another id (drawnAfter, format/layout.ts) */
  const drawn = useRef<{ text: string; behavior: Behavior; names: Map<string, string>; next: number } | null>(null);
  const drawnAs = useMemo(() => {
    const was = drawn.current;
    let next = was?.next ?? 0;
    const names = drawnAfter(
      was?.behavior,
      was?.names ?? new Map<string, string>(),
      behavior,
      () => `n${next++}`,
      settled && was?.text === settled.from.text && text === settled.text ? settled.places : undefined,
    );
    drawn.current = { text, behavior, names, next };
    return names;
  }, [behavior]);
  const [refused, refuse] = useState<string | null>(null);
  const relating = way === RELATION && !locked;
  const held = useHeldSelect(() => ({
    way: way ?? '',
    locked,
    busy: !!renamingNow.current || band !== null || dragging !== null,
    choose: to => choose?.(to),
  }));
  const selecting = selectingOf({ picked, pick, change, locked }, () => undefined, { held });
  useLayoutEffect(() => {
    const field = renaming ? plane.current?.querySelector<HTMLInputElement>('.abm-edit') : null;
    if (field && document.activeElement !== field) {
      field.focus();
      field.select();
    }
  });
  /* what this page marked, told to the others while the diagram is shared */
  const markedAll = selecting.ids.flatMap(element => nodeIdOf(element) ?? []);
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

  /* what an agent following the tree would trip over, in the Problems while it shows; picking one selects its node */
  const findings: Finding[] = doc ? findingsOf(behavior) : [];
  useEffect(() => {
    host.problems.report(
      item,
      findings.map(finding => ({
        severity: finding.severity === 'info' ? 'info' : finding.severity,
        message: finding.message,
        select: () => {
          pick(finding.node ? elementOf(finding.node) : '');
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
    if (finding.node && !findingOf.has(finding.node)) {
      findingOf.set(finding.node, finding);
    }
  }

  const no = locked ? 'The behavior model cannot be changed.' : null;
  /* An edit of the Markdown, one step of Undo, which marks the node it is about; refused, it is said in the Problems.
     Typing starts in what it added where it says so. */
  const run = (made: (text: string) => Edited, typing = false): void => {
    if (locked || !doc) {
      return;
    }
    const first = made(doc.text);
    if (first.refused !== undefined) {
      host.problems.failed(item, first.refused);
      return;
    }
    let landed = '';
    void change(
      draft => {
        const now = made(draft.text);
        if (now.refused === undefined) {
          draft.text = now.text;
          landed = now.id ? elementOf(now.id) : '';
        }
      },
      () => landed,
      typing,
    );
  };
  /* An edit of the registration, and of the Markdown where it changes too, saved as one step of Undo. */
  const saveArranged = async (made: Arranged, label: string): Promise<void> => {
    if (made.refused !== undefined) {
      host.problems.failed(item, made.refused);
      return;
    }
    if (!item.parent) {
      host.problems.failed(
        item,
        'Where the rows were dragged to is kept in a file beside the behavior model, which has no folder here.',
      );
      return;
    }
    try {
      await host.hierarchy.saveFiles(
        [
          ...(made.body === undefined
            ? []
            : [{ item, text: made.body, version: host.hierarchy.held(item)?.version ?? '' }]),
          { owner: item.parent, path: registration.path, text: made.registration, version: registration.version },
        ],
        label,
      );
      if (made.id) {
        pick(elementOf(made.id));
      }
    } catch (error) {
      settle(null);
      host.problems.failed(item, `${label} was not saved: ${error instanceof Error ? error.message : String(error)}`);
    }
  };
  const arranging = (): MenuEntry => ({
    label: 'Arrange Diagram',
    icon: 'tree',
    disabled:
      no ??
      (!behavior.nodes.length
        ? 'There is nothing to arrange until this behavior model has a node.'
        : !stored.size
          ? 'This behavior model is already arranged.'
          : null),
    action: () => void saveArranged(arrange(text, registration.text), 'Arrange diagram'),
  });
  const offered = (): MenuEntry[] => {
    const entry = together?.offer();
    return entry ? ['-', entry] : [];
  };
  /* a submenu of the eleven kinds, each adding one as made says, disabled where it cannot be added */
  /* the kinds to add, by family; where a key is given, the Do answers it, so that a key adds the commonest node */
  const kindsMenu = (made: (kind: string) => (text: string) => Edited, shortcut?: string): MenuEntry[] =>
    namesIn(FAMILIES).flatMap((family, i) => [
      ...(i ? ['-' as const] : []),
      ...KINDS.filter(one => one.family === family).map(one => ({
        label: one.menu,
        icon: one.icon,
        ...(shortcut && one.id === 'action' ? { shortcut } : {}),
        action: () => {
          run(made(one.id), true);
        },
      })),
    ]);
  /* what can be done on the diagram beside its nodes */
  const everything = (): MenuEntry[] => [
    {
      label: behavior.nodes.length ? 'Add Another Root' : 'Add Root',
      icon: 'plus',
      disabled: no,
      submenu: kindsMenu(one => now => addNode(now, undefined, undefined, one)),
    },
    '-',
    arranging(),
    ...offered(),
  ];
  /* asks for the notes of a node in a dialog */
  const editNotes = (node: AbmNode): void => {
    host.shell.dialog('Notes', h(NotesField, { value: node.notes }), 'Save', form => {
      run(now => setNotes(now, node.id, $<HTMLTextAreaElement>('#abm-notes', form).value));
    });
    requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>('.dlg #abm-notes')?.focus());
  };
  /* what can be done to a node, for its context menu; to several that are selected, Delete */
  const actions = (element: string): MenuEntry[] => {
    if (selecting.ids.length > 1 && selecting.on(element)) {
      const all = selecting.ids;
      return [
        {
          label: `Delete ${all.length} Selected`,
          shortcut: KEYS.remove,
          icon: 'trash',
          disabled: no,
          action: () => void change(draft => void (draft.text = removedAll(draft.text, all)), ''),
        },
        ...offered(),
      ];
    }
    const id = nodeIdOf(element);
    const node = id ? behavior.byId.get(id) : undefined;
    if (!node) {
      return [];
    }
    const below = subtreeOf(behavior, node.id).length - 1;
    const siblings = node.parent
      ? present(behavior.byId.get(node.parent), 'behavior.byId.get(node.parent)').children
      : behavior.roots.map(root => root.id);
    const place = siblings.indexOf(node.id);
    const takes = takesAnotherChild(node);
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
        label: 'Edit Notes',
        icon: 'note',
        disabled: no,
        action: () => {
          editNotes(node);
        },
      },
      /* linked with an item of another document (ide-links), by the id on the line of links, or by its place */
      host.links.entry(item, behavior.links.get(node.id) ?? `@${node.id}`, no),
      '-',
      {
        label: 'Add Child',
        icon: 'plus',
        disabled:
          no ??
          (takes
            ? null
            : familyOf(node.kind) === 'leaf'
              ? `"${keywordOfNode(node)}" holds no children.`
              : `"${keywordOfNode(node)}" holds exactly one child, and already has it.`),
        submenu: kindsMenu(one => now => addNode(now, node.id, undefined, one), KEYS.addChild),
      },
      {
        label: 'Kind',
        disabled: no,
        submenu: KINDS.map(one => ({
          label: one.menu,
          icon: one.icon,
          checked: node.kind === one.id,
          disabled: kindsFor(node).includes(one.id)
            ? null
            : `It cannot hold the ${counted(node.children.length, 'child', 'children')} it has.`,
          action: () => {
            run(now => setKind(now, node.id, one.id));
          },
        })),
      },
      '-',
      {
        label: 'Move Earlier',
        shortcut: KEYS.moveLeft,
        disabled: no ?? (place === 0 ? 'It is already the first of its siblings.' : null),
        action: () => {
          run(now => moveAmong(now, node.id, -1));
        },
      },
      {
        label: 'Move Later',
        shortcut: KEYS.moveRight,
        disabled: no ?? (place === siblings.length - 1 ? 'It is already the last of its siblings.' : null),
        action: () => {
          run(now => moveAmong(now, node.id, 1));
        },
      },
      {
        label: 'Move Under',
        disabled: no,
        submenu: [
          {
            label: 'Nothing: Make It a Root',
            icon: 'up',
            disabled: node.parent ? null : 'It is a root.',
            action: () => {
              run(now => moveNode(now, node.id, undefined));
            },
          },
          '-',
          ...behavior.nodes
            .filter(other => familyOf(other.kind) !== 'leaf')
            .map(other => ({
              label: `${keywordOfNode(other)}: ${other.label}`,
              depth: other.id.split('.').length - 1,
              checked: other.id === node.parent,
              disabled: other.id === node.parent ? 'It is under it.' : whyNotUnder(behavior, node, other),
              action: () => {
                run(now => moveNode(now, node.id, other.id));
              },
            })),
        ],
      },
      '-',
      arranging(),
      '-',
      {
        label: 'Delete',
        sub: below ? `With the ${counted(below, 'node', 'nodes')} beneath it` : undefined,
        shortcut: KEYS.remove,
        icon: 'trash',
        disabled: no,
        action: () => void change(draft => void (draft.text = removedAll(draft.text, [element])), ''),
      },
      ...offered(),
    ];
  };
  /* the label typed in place */
  const typedIn = (element: string, label: string): void => {
    renamingNow.current = null;
    rename(null);
    const id = nodeIdOf(element);
    const node = id ? behavior.byId.get(id) : undefined;
    if (locked || !node || label.trim() === node.label) {
      return;
    }
    run(now => setLabel(now, node.id, label));
  };
  const stopTyping = (): void => {
    renamingNow.current = null;
    rename(null);
  };
  const keys = canvasKeys({
    selecting,
    actions,
    renaming,
    ways: WAYS,
    locked,
    choose,
    more: event => {
      if (!event.key.startsWith('Arrow') || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) {
        return false;
      }
      if (selecting.ids.length > 1) {
        return false;
      }
      const id = nodeIdOf(selecting.ids[0] ?? '');
      if (id && behavior.byId.has(id)) {
        const next = walked(behavior, id, event.key);
        if (next) {
          pick(elementOf(next));
        }
        return true;
      }
      const first = behavior.roots[0];
      if (!first) {
        return false;
      }
      pick(elementOf(first.id));
      return true;
    },
  });
  const laid = useMemo(
    () =>
      dragging
        ? laidOut(behavior, stored, dragging.offsets)
        : landing
          ? laidLanding(behavior, text, landing)
          : laidOut(behavior, stored),
    [behavior, stored, dragging, landing],
  );
  drawnNow.current = { text, behavior, run };
  /* Draws a line from a node to the pointer, and once it is let go on another node moves that one, with everything
     beneath it, under the first as its last child. */
  const connect = (event: PointerEvent, id: string): void => {
    const surface = plane.current;
    const from = laid.byId.get(id);
    if (!surface || !from || locked || event.button) {
      return;
    }
    take(event);
    event.stopPropagation();
    event.preventDefault();
    surface.closest<HTMLElement>('.surf')?.focus({ preventScroll: true });
    let moved = false;
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy, now) => {
        if (!moved && still(dx, dy)) {
          return;
        }
        moved = true;
        const point = onPlane(surface, { x: now.clientX, y: now.clientY });
        drawBand(
          `M${(from.x + NODE.width / 2).toFixed(1)} ${(from.y + NODE.height).toFixed(1)}L${point.x.toFixed(1)} ${point.y.toFixed(1)}`,
        );
      },
      up: now => {
        drawBand(null);
        if (!moved) {
          pick(elementOf(id));
          return;
        }
        /* let go in the tree as it is drawn by now, which somebody else may have changed since the press */
        const drawn = drawnNow.current ?? { text, behavior, run };
        const own = nodeIdOf(followElements({ text }, { text: drawn.text }).at(elementOf(id)) ?? '');
        const parent = own ? drawn.behavior.byId.get(own) : undefined;
        const target = thingAt(surface, now.clientX, now.clientY, 'data-node');
        if (target === null || !own || !parent || target === own) {
          return;
        }
        const child = drawn.behavior.byId.get(target);
        const why = child
          ? child.parent === own
            ? 'That node is already there.'
            : whyNotUnder(drawn.behavior, child, parent)
          : null;
        if (why) {
          refuse(why);
          return;
        }
        refuse(null);
        drawn.run(now => moveNode(now, target, own));
      },
      cancel: () => {
        drawBand(null);
      },
    });
  };
  /* A node pressed and dragged carries everything beneath it, its row follows it up and down, and the siblings it
     passes step aside; let go, the row keeps its height and the node its new place among its siblings. */
  const carry = (event: PointerEvent, id: string): void => {
    const surface = plane.current;
    const start = laid.byId.get(id);
    if (!surface || !start || locked || event.button) {
      return;
    }
    const from = onPlane(surface, { x: event.clientX, y: event.clientY });
    let going: Dragging | null = null;
    const corners = arranged(behavior, stored);
    const own = present(corners.get(id), 'corners.get(id)');
    const move = (now: PointerEvent): void => {
      const at = onPlane(surface, { x: now.clientX, y: now.clientY });
      const [dx, dy] = [at.x - from.x, at.y - from.y];
      if (!going && Math.hypot(dx, dy) < 4) {
        return;
      }
      const drop = dropOf(behavior, corners, id, { x: own.x + dx, y: own.y + dy });
      if (!drop) {
        return;
      }
      /* the others step aside to where the drop would put them; where it would change nothing, they stay */
      const made = drop.nothing ? null : dropNode(text, registration.text, id, { x: own.x + dx, y: own.y + dy });
      const offsets =
        made && made.refused === undefined
          ? offsetsOf(behavior, corners, landingOf({ text, registration: registration.text }, made))
          : new Map(drop.offsets);
      for (const member of subtreeOf(behavior, id)) {
        offsets.set(member, { dx, dy });
      }
      going = { id, offsets, dx, dy };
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
      const swallow = (click: Event): void => {
        click.stopPropagation();
      };
      addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => {
        removeEventListener('click', swallow, true);
      }, 0);
      const drop = dropOf(behavior, corners, id, { x: own.x + was.dx, y: own.y + was.dy });
      if (!drop || drop.nothing) {
        return;
      }
      const made = dropNode(text, registration.text, id, { x: own.x + was.dx, y: own.y + was.dy });
      if (made.refused === undefined) {
        settle(landingOf({ text, registration: registration.text }, made));
      }
      void saveArranged(made, 'Move node');
    };
    addEventListener('pointermove', move, true);
    addEventListener('pointerup', up, true);
    addEventListener('pointercancel', end, true);
  };
  /* a press on a node: with Relation it starts a line, and otherwise selects it and carries it */
  const pressNode = (id: string) => {
    const press = selecting.press(elementOf(id));
    return (event: PointerEvent): void => {
      if (renaming === elementOf(id)) {
        return;
      }
      if (relating && !addsToSelection(event)) {
        connect(event, id);
      } else {
        press(event);
        if (!addsToSelection(event)) {
          carry(event, id);
        }
      }
    };
  };
  /* the box of what another marked, where it shows */
  const boxOf = (id: string): { x: number; y: number; width: number; height: number } | undefined => {
    const box = laid.byId.get(id);
    return box && { x: box.x, y: box.y, width: NODE.width, height: NODE.height };
  };
  const menu = (event: MouseEvent): void => {
    const on = (event.target as Element).closest('[data-el]');
    const element = on?.getAttribute('data-el') ?? undefined;
    if (element && !selecting.on(element)) {
      pick(element);
    }
    host.shell.menu(element ? actions(element) : everything(), event.clientX, event.clientY);
  };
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
  const unfollow = (event: PointerEvent): void => {
    if (shared?.following && !(event.target as Element).closest('.kx,.co-row')) {
      together?.follow(null);
    }
  };
  return {
    behavior,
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
    drawnAs: (id: string): string => drawnAs.get(id) ?? id,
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

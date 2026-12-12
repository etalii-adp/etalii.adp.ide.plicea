/* What the diagram of a mind map looks like and what a person does on it: the central topic in the middle, half of its
   branches to the right and half to the left, each in a colour of its own or the one a person gave it. A node is
   marked by a click and walked to with the arrow keys; the keys of the other ADP hosts add, rename, delete, fold and
   move it (Insert or Tab a branch under it, Enter one after it, F2 renames, Delete takes it away, Space folds or
   unfolds, Ctrl+Up and Ctrl+Down move it among its siblings), and so does its context menu. A node is dragged up or
   down among its siblings, which move aside while it is dragged. While the mind map is shared with others (spec 102),
   their pointers and the nodes they marked show on it, with the row of who takes part at the bottom, and a click on one
   of them follows where that one looks. */
import type { VNode } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { MindMapDocument, MindNode } from '../document';
import {
  addChild,
  addSibling,
  colourCss,
  COLOURS,
  foldAll,
  movedCopy,
  moveTo,
  nodeAt,
  parentOf,
  pathOf,
  placeOf,
  remove,
  toggleFold,
} from './operations';
import {
  Leads,
  LevelHead,
  Nothing,
  PointerMark,
  PresenceRow,
  SelectionFrame,
  Surface,
  curve,
  curveLeft,
  middle,
  middleOf,
  onPlane,
  showMiddle,
  still,
  take,
  widthOf,
  type DeepReadonly,
  type Doing,
  type MenuEntry,
  type Presence,
  type Shown,
} from '../../../../core/client/common/tool/kit';

/* what a mind map asks of a collaboration, for the document it shows (spec 102, contracts/tool-contract.md) */
export interface Together {
  /* the entry "Collaborate" of its context menus, where the page offers one */
  offer(): MenuEntry | null;
  presence(): Presence | null;
  watch(changed: () => void): () => void;
  report(what: Doing): void;
  follow(id: string | null): void;
}

/* how high a node is, the room between two under each other, the room between a node and its branches, and the margin
   around the diagram */
const NODE = { height: 28, gap: 8, reach: 46, margin: 28 } as const;

/* one node as it is drawn: where, how wide, in which colour, and on which side of the central topic */
interface Placed {
  path: string;
  node: DeepReadonly<MindNode>;
  x: number;
  y: number;
  width: number;
  colour: string;
  /* 1 to the right, -1 to the left, 0 for the central topic */
  side: number;
  from?: Placed;
  /* how many branches it has that do not show, as it is folded */
  hidden: number;
}

const widthFor = (node: DeepReadonly<MindNode>, root = false): number =>
  widthOf(node.text, root ? 8 : 7.3, root ? 36 : 28, 260) + (node.link ? 26 : 0);
/* how high a node is with everything under it */
const shownUnder = (node: DeepReadonly<MindNode>): readonly DeepReadonly<MindNode>[] =>
  node.folded ? [] : (node.children ?? []);
const tall = (node: DeepReadonly<MindNode>): number =>
  shownUnder(node).length ? shownUnder(node).reduce((sum, child) => sum + tall(child), 0) : NODE.height + NODE.gap;

/* places a node and what is under it: its middle at a height, its near edge at x */
function place(
  node: DeepReadonly<MindNode>,
  path: string,
  edge: number,
  middle: number,
  side: number,
  colour: string,
  from: Placed,
  into: Placed[],
): void {
  const width = widthFor(node);
  const placed: Placed = {
    path,
    node,
    x: side > 0 ? edge : edge - width,
    y: middle - NODE.height / 2,
    width,
    colour: node.colour ?? colour,
    side,
    from,
    hidden: node.folded ? (node.children?.length ?? 0) : 0,
  };
  into.push(placed);
  let top = middle - tall(node) / 2;
  shownUnder(node).forEach((child, i) => {
    const height = tall(child);
    place(
      child,
      `${path}.${i}`,
      side > 0 ? placed.x + width + NODE.reach : placed.x - NODE.reach,
      top + height / 2,
      side,
      placed.colour,
      placed,
      into,
    );
    top += height;
  });
}

/* every node of a mind map, placed */
export function laidOut(doc: DeepReadonly<MindMapDocument>): { nodes: Placed[]; width: number; height: number } {
  const branches = shownUnder(doc.root);
  const right = Math.ceil(branches.length / 2);
  const heightOf = (from: number, to: number): number =>
    branches.slice(from, to).reduce((sum, branch) => sum + tall(branch), 0);
  const height = Math.max(heightOf(0, right), heightOf(right, branches.length), NODE.height + 16);
  const rootWidth = widthFor(doc.root, true);
  const root: Placed = {
    path: 'r',
    node: doc.root,
    x: -rootWidth / 2,
    y: height / 2 - 18,
    width: rootWidth,
    colour: '',
    side: 0,
    hidden: 0,
  };
  const nodes: Placed[] = [root];
  const side = (from: number, to: number, sign: number): void => {
    let top = (height - heightOf(from, to)) / 2;
    for (let i = from; i < to; i++) {
      const tallness = tall(branches[i]);
      place(
        branches[i],
        `r.${i}`,
        (sign * rootWidth) / 2 + sign * NODE.reach,
        top + tallness / 2,
        sign,
        COLOURS[i % COLOURS.length],
        root,
        nodes,
      );
      top += tallness;
    }
  };
  side(0, right, 1);
  side(right, branches.length, -1);
  const left = Math.min(...nodes.map(node => node.x));
  for (const node of nodes) {
    node.x += NODE.margin - left;
    node.y += NODE.margin;
  }
  return {
    nodes,
    width: Math.max(...nodes.map(node => node.x + node.width)) + NODE.margin,
    height: height + NODE.margin * 2,
  };
}

/* A mind map that is larger than its room opens with its middle in the middle, as every diagram does, and from side
   to side with its central topic there. It stays where a person scrolls it to after that. */
const centred = (surface: HTMLElement | null): void => {
  const topic = surface?.querySelector('[data-el="r"]');
  if (!surface || !topic || surface.dataset.middle) return;
  middle(surface);
  const [box, room] = [topic.getBoundingClientRect(), surface.getBoundingClientRect()];
  surface.scrollLeft += (box.left + box.right) / 2 - (room.left + room.right) / 2;
};

/* the node a key walks to from a node: the one above or below it among the siblings that show on its side, the first
   of its branches that show on a side, or the node it is under */
function walk(nodes: readonly Placed[], from: Placed, key: string): Placed | undefined {
  const parent = from.path === 'r' ? null : parentOf(from.path);
  if (key === 'ArrowUp' || key === 'ArrowDown') {
    if (parent === null) return undefined;
    const row = nodes.filter(node => parentOf(node.path) === parent && node.side === from.side && node.path !== 'r');
    row.sort((one, other) => one.y - other.y);
    const at = row.indexOf(from) + (key === 'ArrowUp' ? -1 : 1);
    return row[at];
  }
  const outward = key === 'ArrowRight' ? 1 : -1;
  if (from.side === -outward) return nodes.find(node => node.path === parent);
  const under = nodes.filter(node => parentOf(node.path) === from.path && node.side === (from.side || outward));
  under.sort((one, other) => Math.abs(one.y - from.y) - Math.abs(other.y - from.y));
  return under[0];
}

export const MindMap = ({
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
}: Shown<MindMapDocument> & { together?: Together }): VNode => {
  /* drawn again whenever what the others are doing changed */
  const [, again] = useState(0);
  useEffect(() => together?.watch(() => again(times => times + 1)), [item.id]);
  const shared = together?.presence() ?? null;
  /* the node that is marked, by its id, and the document it was marked in */
  const marked = useRef<{ id?: string; doc?: object }>({});
  /* the node that is dragged among its siblings and the place it is at, for the document it was dragged on */
  const [dragging, drag] = useState<{ path: string; to: number; of: object } | null>(null);
  /* the node whose text is typed in place */
  const [renaming, rename] = useState<string | null>(null);
  /* the same as it is this moment: Enter and Escape end a rename before the page is drawn again, and the blur of the
     field that follows then names nothing, so that a name is not given twice, nor given at all after Escape */
  const renamingNow = useRef<string | null>(null);
  renamingNow.current = renaming;
  /* the marked node takes the focus once it is drawn, after a key or the menu changed what is marked */
  const focusing = useRef(false);
  const plane = useRef<HTMLDivElement>(null);
  const laid = useRef<Placed[]>([]);
  useLayoutEffect(() => {
    const field = renaming ? plane.current?.querySelector<HTMLInputElement>('.km-edit') : null;
    if (field && document.activeElement !== field) {
      field.focus();
      field.select();
      return;
    }
    if (!focusing.current || renaming) return;
    focusing.current = false;
    plane.current?.querySelector<HTMLElement>(`.kn[data-el="${picked}"]`)?.focus();
  });
  /* what this page marked, told to the others while the mind map is shared */
  const markedNow = doc?.root ? nodeAt(doc, picked)?.id : undefined;
  useEffect(() => {
    if (shared) together?.report({ selection: markedNow ? [markedNow] : [] });
  }, [!!shared, markedNow]);
  /* a node that is marked stays marked where another's change gave it another path, as a branch added above it */
  useLayoutEffect(() => {
    if (!shared || !doc?.root) return;
    const kept = marked.current;
    marked.current = { id: markedNow, doc };
    if (!kept.id || kept.doc === doc || markedNow === kept.id) return;
    const path = pathOf(doc, kept.id);
    if (path && path !== picked) {
      marked.current = { id: kept.id, doc };
      pick(path);
    }
  });
  /* following another: the place it looks at comes to the middle of this page's surface (FR-027) */
  const followed = shared?.following?.view;
  useLayoutEffect(() => {
    const surface = plane.current?.closest<HTMLElement>('.surf');
    if (followed && surface) showMiddle(surface, item.id, followed);
  }, [followed?.x, followed?.y]);
  /* where this page looks, told to the others once the surface was moved or zoomed */
  const looked = (): void => {
    if (!shared) return;
    requestAnimationFrame(() => {
      const surface = plane.current?.closest<HTMLElement>('.surf');
      const view = surface && middleOf(surface);
      if (view) together?.report({ view });
    });
  };
  useEffect(looked, [!!shared]);
  if (!doc?.root)
    return (
      <Nothing says="This mind map has no central topic yet.">
        <LevelHead up={up} />
      </Nothing>
    );
  const drawn = dragging && dragging.of === doc ? movedCopy(doc, dragging.path, dragging.to) : doc;
  const moving = dragging && dragging.of === doc ? `${parentOf(dragging.path)}.${dragging.to}` : '';
  const { nodes, width, height } = laidOut(drawn);
  laid.current = nodes;
  /* the others' marked nodes, where they show */
  const others = shared?.others ?? [];
  const boxOf = (id: string): { x: number; y: number; width: number; height: number } | undefined => {
    const one = nodes.find(placed => placed.node.id === id);
    return one && { x: one.x, y: one.y, width: one.width, height: one.side ? NODE.height : 36 };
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
    if (locked) return;
    let next = '';
    focusing.current = true;
    void change(
      doc => void (next = operation(doc)),
      () => next,
    ).then(() => {
      if (typing && next) rename(next);
    });
  };
  const typed = (path: string, text: string): void => {
    renamingNow.current = null;
    rename(null);
    focusing.current = true;
    const was = nodeAt(doc, path)?.text;
    if (locked || was === undefined || text.trim() === was) return;
    void change(doc => void (nodeAt(doc, path)!.text = text.trim() || (path === 'r' ? 'Central topic' : 'Branch')));
  };
  const node = (path: string): DeepReadonly<MindNode> | undefined => (path ? nodeAt(doc, path) : undefined);
  /* what can be done to a node, for its context menu */
  const actions = (path: string): MenuEntry[] => {
    const one = node(path);
    if (!one) return [];
    const root = path === 'r';
    const siblings = root ? 0 : (node(parentOf(path))?.children?.length ?? 0);
    const no = locked ? 'The mind map cannot be changed.' : null;
    return [
      {
        label: 'Add Branch',
        shortcut: 'Insert',
        icon: 'plus',
        disabled: no,
        action: () => run(d => addChild(d, path), true),
      },
      !root && {
        label: 'Add Sibling',
        shortcut: 'Enter',
        disabled: no,
        action: () => run(d => addSibling(d, path), true),
      },
      { label: 'Rename', shortcut: 'F2', disabled: no, action: () => rename(path) },
      !!one.children?.length && {
        label: one.folded ? 'Expand' : 'Collapse',
        shortcut: 'Space',
        disabled: no,
        action: () => run(d => toggleFold(d, path)),
      },
      !root && '-',
      !root && {
        label: 'Move Up',
        shortcut: 'Ctrl+Up',
        disabled: no || (placeOf(path) === 0 ? 'It is the first.' : null),
        action: () => run(d => moveTo(d, path, placeOf(path) - 1)),
      },
      !root && {
        label: 'Move Down',
        shortcut: 'Ctrl+Down',
        disabled: no || (placeOf(path) === siblings - 1 ? 'It is the last.' : null),
        action: () => run(d => moveTo(d, path, placeOf(path) + 1)),
      },
      !root && '-',
      !root && {
        label: 'Delete',
        shortcut: 'Del',
        icon: 'trash',
        disabled: no,
        action: () => run(d => remove(d, path)),
      },
      ...offered(),
    ];
  };
  /* what can be done to the whole map, for the context menu beside its nodes */
  const everything = (): MenuEntry[] => {
    const no = locked ? 'The mind map cannot be changed.' : null;
    return [
      { label: 'Add Branch', icon: 'plus', disabled: no, action: () => run(d => addChild(d, 'r'), true) },
      '-',
      { label: 'Expand All', disabled: no, action: () => run(d => (foldAll(d, false), picked)) },
      {
        label: 'Collapse All',
        disabled: no,
        action: () => run(d => (foldAll(d, true), nodeAt(d, picked) ? picked : '')),
      },
      ...offered(),
    ];
  };
  const key = (event: KeyboardEvent): void => {
    if (renaming || (event.target as Element).closest('input,textarea,select')) return;
    const path = node(picked) ? picked : '';
    const handled = (): void => {
      event.preventDefault();
      event.stopPropagation();
    };
    const control = event.ctrlKey || event.metaKey;
    if (!path) {
      if (event.key.startsWith('Arrow') && !control) {
        handled();
        mark('r');
      }
      return;
    }
    const root = path === 'r';
    if (event.key.startsWith('Arrow') && !control && !event.altKey) {
      handled();
      const from = laid.current.find(one => one.path === path);
      const to = from && walk(laid.current, from, event.key);
      if (to) mark(to.path);
    } else if (control && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      handled();
      if (!root) run(d => moveTo(d, path, placeOf(path) + (event.key === 'ArrowUp' ? -1 : 1)));
    } else if (event.key === 'Insert' || (event.key === 'Tab' && !event.shiftKey && !control)) {
      handled();
      run(d => addChild(d, path), true);
    } else if (event.key === 'Enter' && !control && !event.altKey) {
      handled();
      run(d => addSibling(d, path), true);
    } else if (event.key === 'F2') {
      handled();
      if (!locked) rename(path);
    } else if ((event.key === 'Delete' || event.key === 'Backspace') && !root) {
      handled();
      run(d => remove(d, path));
    } else if (event.key === ' ') {
      handled();
      if (node(path)?.children?.length) run(d => toggleFold(d, path));
    }
  };
  /* a node that is pressed and moved goes up or down among its siblings, which make room for it at once */
  const press = (event: PointerEvent, path: string): void => {
    if (event.button || path === 'r' || locked || renaming) return;
    /* the node is moved among its siblings, and the plane stays where it is */
    take(event);
    const [x, y] = [event.clientX, event.clientY];
    const parent = parentOf(path);
    let to: number | null = null;
    const move = (moved: PointerEvent): void => {
      if (to === null && still(moved.clientX - x, moved.clientY - y)) return;
      const at = plane.current && onPlane(plane.current, { x: moved.clientX, y: moved.clientY });
      if (!at) return;
      /* the sibling nearest the pointer, where they are drawn now, is the place the node goes to */
      let nearest = to ?? placeOf(path);
      let best = Infinity;
      for (const one of laid.current) {
        if (one.path === 'r' || parentOf(one.path) !== parent) continue;
        const far = Math.hypot(one.x + one.width / 2 - at.x, one.y + NODE.height / 2 - at.y);
        if (far < best) [best, nearest] = [far, placeOf(one.path)];
      }
      if (nearest !== to) {
        to = nearest;
        drag({ path, to, of: doc });
      }
    };
    const end = (): void => {
      removeEventListener('pointermove', move, true);
      removeEventListener('pointerup', end, true);
      removeEventListener('pointercancel', end, true);
      if (to === null) return;
      /* the click that letting go gives is not one on the node */
      const swallow = (click: Event): void => click.stopPropagation();
      addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => removeEventListener('click', swallow, true), 0);
      const place = to;
      if (place === placeOf(path)) {
        drag(null);
        return;
      }
      focusing.current = true;
      void change(doc => void moveTo(doc, path, place), `${parent}.${place}`).finally(() => drag(null));
    };
    addEventListener('pointermove', move, true);
    addEventListener('pointerup', end, true);
    addEventListener('pointercancel', end, true);
  };
  return (
    <div class="tool" onKeyDown={key}>
      <div
        class="tbody"
        onPointerDown={event => {
          /* a page that moves its surface itself follows no one */
          if (shared?.following && !(event.target as Element).closest('.kx,.km-fold,.co-row')) together?.follow(null);
        }}
        onPointerUp={looked}
        onWheel={looked}
        onClick={looked}
      >
        <LevelHead up={up} />
        <Surface
          of={item.id}
          opens={centred}
          menu={event => {
            if ((event.target as Element).closest('.kx,.km-fold')) return;
            host.shell.menu(everything(), event.clientX, event.clientY);
          }}
        >
          <div
            class={'dg km-mind' + (dragging ? ' km-moving' : '')}
            ref={plane}
            style={`width:${width}px;height:${height}px`}
            onPointerMove={event => {
              if (shared)
                together?.report({ pointer: onPlane(event.currentTarget, { x: event.clientX, y: event.clientY }) });
            }}
            onPointerLeave={() => {
              if (shared) together?.report({ pointer: null });
            }}
          >
            <svg>
              {nodes.map(({ from, side, x, y, width: nodeWidth, colour, path }) =>
                from ? (
                  <path
                    key={path}
                    style={`color:${colourCss(colour)}`}
                    d={
                      side > 0
                        ? curve(
                            from.side ? from.x + from.width : from.x + from.width / 2,
                            from.y + (from.side ? NODE.height : 36) / 2,
                            x,
                            y + NODE.height / 2,
                          )
                        : curveLeft(
                            from.side ? from.x : from.x + from.width / 2,
                            from.y + (from.side ? NODE.height : 36) / 2,
                            x + nodeWidth,
                            y + NODE.height / 2,
                          )
                    }
                  />
                ) : (
                  ''
                ),
              )}
            </svg>
            {nodes.map(({ path, node: one, x, y, width: nodeWidth, colour, side }) => (
              <div
                key={path}
                class={'kx' + (side ? '' : ' root') + (path === moving ? ' km-dragged' : '')}
                style={
                  `left:${x}px;top:${y}px;width:${nodeWidth}px;height:${side ? NODE.height : 36}px` +
                  (side ? `;color:${colourCss(colour)}` : '')
                }
              >
                {renaming === path ? (
                  <input
                    class="km-edit"
                    /* the text it starts with, not a value it is held to: the map is drawn again whenever another
                       person moves or changes something, and a value would put back the text being typed over */
                    defaultValue={one.text}
                    aria-label="Text"
                    onKeyDown={event => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        event.stopPropagation();
                        typed(path, event.currentTarget.value);
                      } else if (event.key === 'Escape') {
                        event.preventDefault();
                        event.stopPropagation();
                        focusing.current = true;
                        renamingNow.current = null;
                        rename(null);
                      }
                    }}
                    onBlur={event => {
                      if (renamingNow.current === path) typed(path, event.currentTarget.value);
                    }}
                  />
                ) : (
                  <button
                    class={'kn' + (picked === path ? ' on' : '')}
                    data-el={path}
                    title={one.note ?? undefined}
                    onClick={() => pick(path)}
                    onDblClick={() => !locked && rename(path)}
                    onPointerDown={event => press(event, path)}
                    onContextMenu={event => {
                      event.preventDefault();
                      pick(path);
                      host.shell.menu(actions(path), event.clientX, event.clientY);
                    }}
                  >
                    <span>{one.text}</span>
                  </button>
                )}
                <Leads host={host} to={named(one.link)} open={open} short />
              </div>
            ))}
            {nodes.map(({ path, node: one, x, y, width: nodeWidth, colour, side, hidden }) =>
              side && one.children?.length ? (
                <button
                  key={'f' + path}
                  class={'km-fold' + (hidden ? ' folded' : '')}
                  data-fold={path}
                  title={hidden ? `Expand (${hidden} hidden)` : 'Collapse'}
                  aria-label={hidden ? 'Expand' : 'Collapse'}
                  disabled={locked}
                  style={`left:${side > 0 ? x + nodeWidth + 3 : x - 19}px;top:${y + NODE.height / 2 - 8}px;color:${colourCss(colour)}`}
                  onClick={() => run(d => toggleFold(d, path))}
                >
                  {hidden ? String(hidden) : '−'}
                </button>
              ) : (
                ''
              ),
            )}
            {shared ? (
              <svg class="km-others" id="co-others">
                {others.map(who => {
                  const box = who.selection.map(boxOf).find(found => found);
                  return box ? <SelectionFrame who={who} box={box} k={1} /> : null;
                })}
                {others.map(who => (
                  <PointerMark who={who} k={1} />
                ))}
              </svg>
            ) : null}
          </div>
        </Surface>
        {shared ? <PresenceRow presence={shared} follow={id => together?.follow(id)} /> : null}
      </div>
    </div>
  );
};

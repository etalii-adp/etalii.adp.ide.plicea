/* What a dependency graph looks like and what a person does on it, as ADP's dependency graph does it (etalii.adp
   definitions/diagrams/dependency-graph.md, sections 4, 5 and 7), drawn as Plicea's mind map is: rounded nodes framed
   in their colour, here that of how far each is, and soft curves between them. A node sits where it was put: freely
   across, and on a row. A dependency is a curve out of the right side of the node that depends and into the left side
   of the node it depends on, where its arrowhead is, with its label over its middle.

   A node has an anchor on each side. A drag from the right one to another node makes the dragged node depend on that
   one; from the left one the other way round, as what depends on a node comes in at its left. Let go on the empty
   canvas, it makes a new node there as well, as one change. With the way Relation a drag from anywhere on a node draws
   as its right anchor does. It is selected in as every canvas is (common/tool/shared/select.tsx): a click selects a
   node or a dependency, Shift or Ctrl adds it, a frame drawn on the empty canvas selects the nodes it touches, and a
   drag moves what is selected, across freely and onto the row nearest to where it goes. F2 or a double click renames a
   node or relabels a dependency in place, Tab adds a node to the right of the one selected and Enter one under it, the
   arrows move what is selected (up and down a row), and Delete, the Edit menu's, takes it away with every dependency of
   a node. A right click opens the menu of a node, of a dependency, or of the canvas, which adds a node where it was
   clicked. What is wrong with the graph is listed in the Problems window, and marked on what it is about.

   While the graph is shared with others (spec 102), their pointers and what they marked show on it, with the row of
   who takes part at the bottom, and a click on one of them follows where that one looks. */
import type { VNode } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { DependencyDocument, DependencyState } from '../document';
import {
  addBelow,
  addDependency,
  addDependencyToNew,
  addNodeAt,
  addRight,
  attached,
  BOX,
  elementOfId,
  ROW,
  findingsOf,
  idOfElement,
  moveNode,
  relabel,
  removeElements,
  STATES,
  turn,
  type Finding,
} from './operations';
import { across, laidOut } from './layout';
import {
  addsToSelection,
  Arrow,
  Leads,
  LevelHead,
  Nothing,
  PointerMark,
  PresenceRow,
  RELATION,
  relationWays,
  SelectionFrame,
  Surface,
  follow,
  middleOf,
  onPlane,
  showMiddle,
  still,
  take,
  thingAt,
  useHeldSelect,
  selectingOf,
  useLive,
  wayOfKey,
  type DeepReadonly,
  type Doing,
  type MenuEntry,
  type Point,
  type Presence,
  type Shown,
} from '../../../../core/client/common/tool/kit';
import { ItemLabel } from '../../../ide/ide-links/client/public';

/* what a dependency graph asks of a collaboration, for the document it shows (spec 102, contracts/tool-contract.md) */
export interface Together {
  /* the entry "Collaborate" of its context menus, where the page offers one */
  offer(): MenuEntry | null;
  presence(): Presence | null;
  watch(changed: () => void): () => void;
  report(what: Doing): void;
  follow(id: string | null): void;
}

/* the ways to work on a dependency graph: select and move, or draw the dependencies between its nodes */
export const WAYS = relationWays(
  'Click a node or a dependency to select it, Shift-click to add to the selection, drag over the empty graph to select with a frame, and drag what is selected to move it',
  'Drag from one node to another to make the first depend on the second; let go on the empty graph to make the node it depends on there',
);

/* where the document places a point of the graph as it shows */
export const placeAt = (doc: DeepReadonly<DependencyDocument>, at: Point): Point => {
  const { moved } = laidOut(doc);
  return { x: Math.round(at.x - moved.x), y: at.y - moved.y - BOX.height / 2 };
};

/* how far an arrow key moves a node: across, and by rows */
const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/* how far a node is, where it says so in a way the tool knows, and the colour of that */
const stateOf = (state: string | undefined): DependencyState =>
  state !== undefined && Object.hasOwn(STATES, state) ? (state as DependencyState) : 'todo';
const colourOf = (state: string | undefined): string => `var(--${STATES[stateOf(state)].colour})`;

/* the arrowheads of the dependencies, filled in the colour of their line: that of how far the node that depends is */
const Heads = (): VNode => (
  <defs>
    {(Object.keys(STATES) as DependencyState[]).map(state => (
      <marker id={`km-dep-${state}`} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
        <path d="M0 0L8 4L0 8z" style={`fill:${colourOf(state)};stroke:none`} />
      </marker>
    ))}
  </defs>
);

export const Dependencies = ({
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
}: Shown<DependencyDocument> & { together?: Together }): VNode => {
  /* the document as it is drawn: while something is dragged, with it where the pointer has it */
  const [doc, live] = useLive<DependencyDocument>(kept);
  /* drawn again whenever what the others are doing changed */
  const [, again] = useState(0);
  useEffect(() => together?.watch(() => again(times => times + 1)), [item.id]);
  const shared = together?.presence() ?? null;
  /* the node or dependency whose label is typed in place */
  const [renaming, rename] = useState<string | null>(null);
  /* the same as it is this moment: Enter and Escape end a rename before the page is drawn again, and the blur of the
     field that follows then names nothing, so that a label is not given twice, nor given at all after Escape */
  const renamingNow = useRef<string | null>(null);
  renamingNow.current = renaming;
  const plane = useRef<HTMLDivElement>(null);
  /* the element that is marked, by its id, and the document it was marked in */
  const marked = useRef<{ id?: string; doc?: object }>({});
  /* the dependency that is being drawn, from a node to the pointer, as the svg draws it */
  const [band, drawBand] = useState<string | null>(null);
  /* what a drag that was let go was refused for, said on the canvas until the next one */
  const [refused, refuse] = useState<string | null>(null);
  const relating = way === RELATION && !locked;
  /* Shift held chooses Select for as long as it is, where Relation is chosen */
  const held = useHeldSelect(() => ({
    way: way ?? '',
    locked,
    busy: !!renamingNow.current || band !== null,
    choose: to => choose?.(to),
  }));
  /* what is selected, and how it is moved: a node across and onto a row, and a dependency with its nodes */
  const selecting = selectingOf(
    { picked, pick, change, locked },
    element =>
      element.startsWith('n.') ? { by: (doc, dx, dy) => moveNode(doc, Number(element.slice(2)), dx, dy) } : undefined,
    { held, live },
  );
  useLayoutEffect(() => {
    const field = renaming ? plane.current?.querySelector<HTMLInputElement>('.km-edit') : null;
    if (field && document.activeElement !== field) {
      field.focus();
      field.select();
    }
  });
  /* what this page marked, told to the others while the graph is shared */
  const markedNow = doc && selecting.ids.length === 1 ? idOfElement(doc, selecting.ids[0]) : undefined;
  const markedAll = doc ? selecting.ids.flatMap(element => idOfElement(doc, element) ?? []) : [];
  useEffect(() => {
    if (shared) together?.report({ selection: markedAll });
  }, [!!shared, markedAll.join(' ')]);
  /* what is marked stays marked where another's change gave it another place, as a node taken away before it */
  useLayoutEffect(() => {
    if (!shared || !doc) return;
    const was = marked.current;
    marked.current = { id: markedNow, doc };
    if (!was.id || was.doc === doc || markedNow === was.id) return;
    const element = elementOfId(doc, was.id);
    if (element && element !== picked) {
      marked.current = { id: was.id, doc };
      pick(element);
    }
  });
  /* following another: the place it looks at comes to the middle of this page's surface */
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
  /* what is wrong with the graph is listed in the Problems window while it shows, and picking one there selects what
     it is about */
  const findings: Finding[] = doc ? findingsOf(doc) : [];
  useEffect(() =>
    host.problems.report(
      item,
      findings.map(finding => ({ severity: 'warning', message: finding.message, select: () => pick(finding.element) })),
    ),
  );
  useEffect(() => () => host.problems.report(item, []), [item.id]);

  const no = locked ? 'The dependency graph cannot be changed.' : null;
  /* changes the document and marks what the change answers; typing starts in what it added */
  const run = (operation: (doc: DependencyDocument) => string, typing = false): void => {
    if (locked) return;
    let next = '';
    void change(
      doc => void (next = operation(doc)),
      () => next,
    ).then(() => {
      if (typing && next) rename(next);
    });
  };
  /* the entry Collaborate, where the page offers it */
  const offered = (): MenuEntry[] => {
    const entry = together?.offer();
    return entry ? ['-', entry] : [];
  };
  /* what can be done on the canvas beside the nodes, at a place of the document */
  const everything = (place: Point): MenuEntry[] => [
    {
      label: 'Add Node Here',
      icon: 'plus',
      disabled: no,
      action: () => run(d => addNodeAt(d, place), true),
    },
    ...offered(),
  ];
  if (!doc?.elements.length)
    return (
      <div
        class="km-deps-empty"
        style="display:contents"
        onContextMenu={event => {
          event.preventDefault();
          host.shell.menu(everything({ x: 0, y: 0 }), event.clientX, event.clientY);
        }}
      >
        <Nothing says="This dependency graph has no nodes yet. The Toolbox adds one, and so does a right click here.">
          <LevelHead up={up} />
        </Nothing>
      </div>
    );
  const { boxes, curves, moved, width, height } = laidOut(doc);
  /* where the document places a point of the page, as a node's left edge and the middle of its row */
  const placeOf = (x: number, y: number): Point => {
    const on = plane.current ? onPlane(plane.current, { x, y }) : { x: 0, y: 0 };
    return { x: Math.round(on.x - moved.x), y: on.y - moved.y - BOX.height / 2 };
  };
  const findingOf = new Map<string, Finding>();
  for (const finding of findings) if (!findingOf.has(finding.element)) findingOf.set(finding.element, finding);

  /* what can be done to a node or a dependency, for its context menu; to several that are selected, Delete */
  const actions = (element: string): MenuEntry[] => {
    const [what, place] = element.split('.');
    const at = Number(place);
    if (selecting.ids.length > 1 && selecting.on(element)) {
      const all = selecting.ids;
      return [
        {
          label: `Delete ${all.length} Selected`,
          shortcut: 'Del',
          icon: 'trash',
          disabled: no,
          action: () => run(d => removeElements(d, all)),
        },
        ...offered(),
      ];
    }
    if (what === 'd') {
      if (!doc.relations[at]) return [];
      return [
        { label: 'Relabel', shortcut: 'F2', disabled: no, action: () => rename(element) },
        { label: 'Turn Round', icon: 'relation', disabled: no, action: () => run(d => turn(d, at)) },
        '-',
        {
          label: 'Delete',
          shortcut: 'Del',
          icon: 'trash',
          disabled: no,
          action: () => run(d => removeElements(d, [element])),
        },
        ...offered(),
      ];
    }
    if (!doc.elements[at]) return [];
    const going = attached(doc, at).length;
    return [
      { label: 'Rename', shortcut: 'F2', disabled: no, action: () => rename(element) },
      /* linked with an item of another document (ide-links), by its id */
      host.links.entry(item, doc.elements[at].id, no),
      '-',
      { label: 'Add Node to the Right', shortcut: 'Tab', disabled: no, action: () => run(d => addRight(d, at), true) },
      { label: 'Add Node Below', shortcut: 'Enter', disabled: no, action: () => run(d => addBelow(d, at), true) },
      '-',
      {
        label: 'Delete',
        sub: going ? `With the ${going === 1 ? 'dependency' : `${going} dependencies`} attached to it` : undefined,
        shortcut: 'Del',
        icon: 'trash',
        disabled: no,
        action: () => run(d => removeElements(d, [element])),
      },
      ...offered(),
    ];
  };
  /* the label typed in place is the element's label */
  const typed = (element: string, text: string): void => {
    renamingNow.current = null;
    rename(null);
    const [what, place] = element.split('.');
    const was = what === 'n' ? doc.elements[Number(place)]?.label : doc.relations[Number(place)]?.label;
    if (locked || (what === 'n' && was === undefined) || text.trim() === (was ?? '')) return;
    void change(d => relabel(d, element, text));
  };
  /* the keys: a way by its key, Escape for what is selected, F2 renames what is selected alone, Tab and Enter add a
     node beside it, and the arrows move the nodes that are selected; Delete is the Edit menu's */
  const key = (event: KeyboardEvent): void => {
    if (renaming || (event.target as Element).closest('input,textarea,select')) return;
    const control = event.ctrlKey || event.metaKey || event.altKey;
    const to = locked ? undefined : wayOfKey(event, WAYS);
    if (to) {
      event.preventDefault();
      choose?.(to);
      return;
    }
    if (selecting.key(event)) return;
    const nodes = selecting.ids.filter(element => element.startsWith('n.') && doc.elements[Number(element.slice(2))]);
    const step = ARROWS[event.key];
    if (step && nodes.length && !control) {
      event.preventDefault();
      if (locked) return;
      const far = event.shiftKey ? 1 : 10;
      void change(d => {
        for (const element of nodes) moveNode(d, Number(element.slice(2)), step[0] * far, step[1] * ROW);
      }, picked);
      return;
    }
    if (selecting.ids.length !== 1) return;
    const [what, place] = picked.split('.');
    const at = Number(place);
    if (!(what === 'n' ? doc.elements[at] : what === 'd' ? doc.relations[at] : undefined)) return;
    if (event.key === 'F2') {
      event.preventDefault();
      if (!locked) rename(picked);
    } else if (what === 'n' && event.key === 'Tab' && !event.shiftKey && !control) {
      event.preventDefault();
      run(d => addRight(d, at), true);
    } else if (what === 'n' && event.key === 'Enter' && !control) {
      event.preventDefault();
      run(d => addBelow(d, at), true);
    }
  };
  /* the field a label is typed in, in place of a node's or over a dependency's middle */
  const field = (element: string, label: string): VNode => (
    <input
      class="km-edit"
      /* the label it starts with, not a value it is held to: the graph is drawn again whenever another person moves
         or changes something, and a value would put back the label the person is typing over */
      defaultValue={label}
      aria-label="Label"
      onPointerDown={event => event.stopPropagation()}
      onKeyDown={event => {
        if (event.key === 'Enter') {
          event.preventDefault();
          event.stopPropagation();
          typed(element, event.currentTarget.value);
        } else if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          renamingNow.current = null;
          rename(null);
        } else event.stopPropagation();
      }}
      onBlur={event => {
        if (renamingNow.current === element) typed(element, event.currentTarget.value);
      }}
    />
  );
  /* Draws a dependency from a node's side (right: it depends on what it is let go on; left: what it is let go on
     depends on it) to the pointer, and once it is let go makes it: on another node, the dependency; on the empty
     canvas, a new node there and the dependency, as one change; on the node itself, nothing. */
  const connect = (event: PointerEvent, at: number, right: boolean): void => {
    const surface = plane.current;
    if (!surface || locked || event.button) return;
    take(event);
    event.stopPropagation();
    event.preventDefault();
    /* the keys of the graph are heard from here on */
    surface.closest<HTMLElement>('.surf')?.focus({ preventScroll: true });
    const box = boxes[at];
    const anchor = { x: right ? box.x + BOX.width : box.x, y: box.y + BOX.height / 2 };
    let moved = false;
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy, now) => {
        if (!moved && still(dx, dy)) return;
        moved = true;
        const pointer = onPlane(surface, { x: now.clientX, y: now.clientY });
        drawBand((right ? across(anchor, pointer) : across(pointer, anchor)).d);
      },
      up: now => {
        drawBand(null);
        if (!moved) {
          pick(`n.${at}`);
          return;
        }
        const target = thingAt(surface, now.clientX, now.clientY, 'data-node');
        if (target === String(at)) {
          refuse('A node cannot depend on itself.');
          return;
        }
        refuse(null);
        if (target === null) {
          const point = placeOf(now.clientX, now.clientY);
          run(d => addDependencyToNew(d, at, right, point), true);
          return;
        }
        const other = Number(target);
        const [from, to] = right ? [at, other] : [other, at];
        run(d => addDependency(d, from, to) || picked);
      },
      cancel: () => drawBand(null),
    });
  };
  /* a press on a node: with Relation it starts a dependency, and otherwise selects it and moves what is selected */
  const pressNode = (at: number) => {
    const press = selecting.press(`n.${at}`);
    return (event: PointerEvent): void => {
      if (renaming === `n.${at}`) return;
      if (relating && !addsToSelection(event)) connect(event, at, true);
      else press(event);
    };
  };
  /* the box of what another marked, where it shows */
  const boxOf = (id: string): { x: number; y: number; width: number; height: number } | undefined => {
    const element = elementOfId(doc, id);
    if (element?.startsWith('n.')) {
      const box = boxes[Number(element.slice(2))];
      return { x: box.x, y: box.y, width: BOX.width, height: BOX.height };
    }
    const curve = element ? curves[Number(element.slice(2))] : null;
    return curve
      ? {
          x: Math.min(curve.start.x, curve.end.x),
          y: Math.min(curve.start.y, curve.end.y) - 6,
          width: Math.abs(curve.end.x - curve.start.x),
          height: Math.abs(curve.end.y - curve.start.y) + 12,
        }
      : undefined;
  };
  const others = shared?.others ?? [];
  return (
    <div class="tool" onKeyDown={key} onPointerEnter={() => held.over(true)} onPointerLeave={() => held.over(false)}>
      <div
        class="tbody"
        onPointerDown={event => {
          /* a page that moves its surface itself follows no one */
          if (shared?.following && !(event.target as Element).closest('.kx,.co-row')) together?.follow(null);
        }}
        onPointerUp={looked}
        onWheel={looked}
        onClick={looked}
      >
        <LevelHead up={up} />
        <Surface
          of={item.id}
          unpick={() => pick('')}
          band={locked ? undefined : (elements, adds) => selecting.band(elements, adds)}
          menu={event => {
            const on = (event.target as Element).closest('[data-el],[data-link]');
            const element = on?.getAttribute('data-el') ?? on?.getAttribute('data-link') ?? undefined;
            if (element && !selecting.on(element)) pick(element);
            host.shell.menu(
              element ? actions(element) : everything(placeOf(event.clientX, event.clientY)),
              event.clientX,
              event.clientY,
            );
          }}
        >
          <div
            class={'dg km-deps' + (relating ? ' relating' : '')}
            ref={plane}
            style={`width:${width}px;height:${height}px`}
            onPointerMove={event => {
              if (shared)
                together?.report({ pointer: onPlane(event.currentTarget, { x: event.clientX, y: event.clientY }) });
            }}
            onPointerLeave={() => {
              if (shared) together?.report({ pointer: null });
            }}
            onPointerDownCapture={() => refused && refuse(null)}
          >
            <svg>
              <Arrow />
              <Heads />
              {doc.relations.map((relation, i) => {
                const curve = curves[i];
                if (!curve) return '';
                const on = selecting.on(`d.${i}`);
                const state = stateOf(doc.elements.find(node => node.id === relation.from)?.state);
                return (
                  <path
                    key={relation.id || 'd' + i}
                    class={'km-line' + (on ? ' on' : '') + (findingOf.has(`d.${i}`) ? ' km-warning' : '')}
                    style={on ? undefined : `color:${colourOf(state)}`}
                    marker-end={on ? 'url(#ar-on)' : `url(#km-dep-${state})`}
                    d={curve.d}
                  />
                );
              })}
              {doc.relations.map((relation, i) => {
                const curve = curves[i];
                return curve && relation.label && renaming !== `d.${i}` ? (
                  <text
                    key={'t' + (relation.id || i)}
                    x={curve.middle.x.toFixed(1)}
                    y={(curve.middle.y - 6).toFixed(1)}
                    text-anchor="middle"
                  >
                    {relation.label}
                  </text>
                ) : (
                  ''
                );
              })}
              {band ? <path class="band" marker-end="url(#ar-on)" d={band} /> : ''}
              {/* what the pointer selects a dependency by: a wider line along it that does not show */}
              {doc.relations.map((relation, i) => {
                const curve = curves[i];
                return curve ? (
                  <path
                    key={'h' + (relation.id || i)}
                    class="hit"
                    data-link={`d.${i}`}
                    d={curve.d}
                    onPointerDown={selecting.press(`d.${i}`)}
                    onDblClick={() => !locked && rename(`d.${i}`)}
                  >
                    <title>{findingOf.get(`d.${i}`)?.message ?? relation.label ?? 'Depends on'}</title>
                  </path>
                ) : (
                  ''
                );
              })}
            </svg>
            {doc.elements.map((node, i) => {
              const box = boxes[i];
              const state = STATES[stateOf(node.state)];
              const finding = findingOf.get(`n.${i}`);
              return (
                <div
                  key={node.id || 'n' + i}
                  class={'kx' + (finding ? ' km-warning' : '') + (node.state === 'done' ? ' km-done' : '')}
                  title={finding?.message}
                  data-move={`n.${i}`}
                  data-node={i}
                  data-item={node.id}
                  style={`left:${box.x.toFixed(1)}px;top:${box.y.toFixed(1)}px;width:${BOX.width}px;height:${BOX.height}px;color:${colourOf(node.state)}`}
                  onPointerDown={pressNode(i)}
                >
                  {renaming === `n.${i}` ? (
                    field(`n.${i}`, node.label)
                  ) : (
                    <button
                      class={'kn' + (selecting.on(`n.${i}`) ? ' on' : '')}
                      data-el={`n.${i}`}
                      title={`${node.label}\n${state.label}${node.owner ? ` · ${node.owner}` : ''}`}
                      onDblClick={() => !locked && rename(`n.${i}`)}
                    >
                      <i class="km-state" aria-label={state.label}></i>
                      <ItemLabel host={host} item={item} linkKey={node.id} name={node.label || node.id} />
                    </button>
                  )}
                  {locked ? (
                    ''
                  ) : (
                    <>
                      <span
                        class="km-anchor l"
                        title="Drag to a node that depends on this one"
                        onPointerDown={event => connect(event, i, false)}
                      />
                      <span
                        class="km-anchor r"
                        title="Drag to a node this one depends on"
                        onPointerDown={event => connect(event, i, true)}
                      />
                    </>
                  )}
                  <Leads host={host} to={named(node.link)} open={open} short />
                </div>
              );
            })}
            {doc.relations.map((relation, i) => {
              const curve = curves[i];
              return curve && renaming === `d.${i}` ? (
                <div
                  key={'e' + (relation.id || i)}
                  class="km-dep-label"
                  style={`left:${(curve.middle.x - 70).toFixed(1)}px;top:${(curve.middle.y - 22).toFixed(1)}px`}
                >
                  {field(`d.${i}`, relation.label ?? '')}
                </div>
              ) : (
                ''
              );
            })}
            {refused ? <div class="km-refused">{refused}</div> : ''}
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

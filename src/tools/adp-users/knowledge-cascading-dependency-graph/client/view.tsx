/* What a cascading dependency graph looks like and what a person does on it. An element is a rounded box that holds,
   in its middle, the large circle of its state above its name: green, yellow or red, worked out from its inputs
   whenever the graph is another (cascade.ts). A dependency is a line from the element that is the input to the element
   that depends on it, where its arrowhead is, in the colour of the input's state, so that what is red shows where it
   cascades to.

   Pressing the circle of an element makes it critical, or no longer critical. An element has an anchor on each side:
   a drag from the right one (out) to another element makes that one depend on it, from the left one (in) the other way
   round; let go on the empty canvas, it makes a new element there as well, as one change. With the way Relation a drag
   from anywhere on an element draws as its right anchor does. It is selected in as every canvas is
   (common/tool/shared/select.tsx), and moved with the canvas's one mouse map: a click selects, Shift or Ctrl adds, a
   frame drawn on the empty canvas selects what it touches, a drag moves what is selected, and the right button moves
   the canvas and opens the context menu. F2 or a double click renames an element in place, Tab adds an element to the
   right of the one selected and Enter one under it, the arrows move what is selected, and Delete, the Edit menu's,
   takes it away with every dependency of an element. What is wrong with the graph is listed in the Problems window.

   While the graph is shared with others (spec 102), their pointers and what they marked show on it, with the row of
   who takes part at the bottom, and a click on one of them follows where that one looks. */
import type { VNode } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { CascadingDocument, CascadingState } from '../document';
import {
  addBelow,
  addDependency,
  addDependencyToNew,
  addElementAt,
  addRight,
  attached,
  BOX,
  elementOfId,
  findingsOf,
  idOfElement,
  moveElement,
  removeElements,
  rename as renameElement,
  toggleCritical,
  turn,
  type Finding,
} from './operations';
import { cascade, STATES, whySaid, type Cascaded } from './cascade';
import { across, laidOut } from './layout';
import {
  addsToSelection,
  Arrow,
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

/* what a cascading dependency graph asks of a collaboration, for the document it shows (spec 102) */
export interface Together {
  offer(): MenuEntry | null;
  presence(): Presence | null;
  watch(changed: () => void): () => void;
  report(what: Doing): void;
  follow(id: string | null): void;
}

/* the ways to work on the graph: select and move, or draw the dependencies between its elements */
export const WAYS = relationWays(
  'Click an element or a dependency to select it, Shift-click to add to the selection, drag over the empty graph to select with a frame, and drag what is selected to move it',
  'Drag from one element to another to make the second depend on the first; let go on the empty graph to make the element that depends on it there',
);

/* where the document places a point of the graph as it shows */
export const placeAt = (doc: DeepReadonly<CascadingDocument>, at: Point): Point => {
  const { moved } = laidOut(doc);
  return { x: Math.round(at.x - moved.x), y: Math.round(at.y - moved.y) };
};

/* how far an arrow key moves an element */
const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

const colourOf = (state: CascadingState): string => `var(--${STATES[state].colour})`;
const GREEN: Cascaded = { state: 'green', inputs: 0, red: 0 };

/* the arrowheads of the dependencies, filled in the colour of their line */
const Heads = (): VNode => (
  <defs>
    {(Object.keys(STATES) as CascadingState[]).map(state => (
      <marker id={`cdg-${state}`} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
        <path d="M0 0L8 4L0 8z" style={`fill:${colourOf(state)};stroke:none`} />
      </marker>
    ))}
  </defs>
);

export const Cascading = ({
  host,
  item,
  doc: kept,
  picked,
  pick,
  locked,
  change,
  up,
  way,
  choose,
  together,
}: Shown<CascadingDocument> & { together?: Together }): VNode => {
  const [doc, live] = useLive<CascadingDocument>(kept);
  const [, again] = useState(0);
  useEffect(() => together?.watch(() => again(times => times + 1)), [item.id]);
  const shared = together?.presence() ?? null;
  /* the element whose name is typed in place */
  const [renaming, rename] = useState<string | null>(null);
  const renamingNow = useRef<string | null>(null);
  renamingNow.current = renaming;
  const plane = useRef<HTMLDivElement>(null);
  const marked = useRef<{ id?: string; doc?: object }>({});
  /* the dependency that is being drawn, from an element to the pointer */
  const [band, drawBand] = useState<string | null>(null);
  const [refused, refuse] = useState<string | null>(null);
  const relating = way === RELATION && !locked;
  const held = useHeldSelect(() => ({
    way: way ?? '',
    locked,
    busy: !!renamingNow.current || band !== null,
    choose: to => choose?.(to),
  }));
  const selecting = selectingOf(
    { picked, pick, change, locked },
    element =>
      element.startsWith('e.')
        ? { by: (doc, dx, dy) => moveElement(doc, Number(element.slice(2)), dx, dy) }
        : undefined,
    { held, live },
  );
  useLayoutEffect(() => {
    const field = renaming ? plane.current?.querySelector<HTMLInputElement>('.cdg-edit') : null;
    if (field && document.activeElement !== field) {
      field.focus();
      field.select();
    }
  });
  const markedNow = doc && selecting.ids.length === 1 ? idOfElement(doc, selecting.ids[0]) : undefined;
  const markedAll = doc ? selecting.ids.flatMap(element => idOfElement(doc, element) ?? []) : [];
  useEffect(() => {
    if (shared) together?.report({ selection: markedAll });
  }, [!!shared, markedAll.join(' ')]);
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
  const followed = shared?.following?.view;
  useLayoutEffect(() => {
    const surface = plane.current?.closest<HTMLElement>('.surf');
    if (followed && surface) showMiddle(surface, item.id, followed);
  }, [followed?.x, followed?.y]);
  const looked = (): void => {
    if (!shared) return;
    requestAnimationFrame(() => {
      const surface = plane.current?.closest<HTMLElement>('.surf');
      const view = surface && middleOf(surface);
      if (view) together?.report({ view });
    });
  };
  useEffect(looked, [!!shared]);
  /* what is wrong with the graph is listed in the Problems window while it shows */
  const findings: Finding[] = doc ? findingsOf(doc) : [];
  useEffect(() =>
    host.problems.report(
      item,
      findings.map(finding => ({ severity: 'warning', message: finding.message, select: () => pick(finding.element) })),
    ),
  );
  useEffect(() => () => host.problems.report(item, []), [item.id]);

  const no = locked ? 'The cascading dependency graph cannot be changed.' : null;
  const run = (operation: (doc: CascadingDocument) => string, typing = false): void => {
    if (locked) return;
    let next = '';
    void change(
      doc => void (next = operation(doc)),
      () => next,
    ).then(() => {
      if (typing && next) rename(next);
    });
  };
  const offered = (): MenuEntry[] => {
    const entry = together?.offer();
    return entry ? ['-', entry] : [];
  };
  const everything = (place: Point): MenuEntry[] => [
    { label: 'Add Element Here', icon: 'plus', disabled: no, action: () => run(d => addElementAt(d, place), true) },
    ...offered(),
  ];
  if (!doc?.elements.length)
    return (
      <div
        class="cdg-empty"
        style="display:contents"
        onContextMenu={event => {
          event.preventDefault();
          host.shell.menu(everything({ x: BOX.width / 2, y: BOX.height / 2 }), event.clientX, event.clientY);
        }}
      >
        <Nothing says="This cascading dependency graph has no elements yet. The Toolbox adds one, and so does a right click here.">
          <LevelHead up={up} />
        </Nothing>
      </div>
    );
  const { boxes, lines, moved, width, height } = laidOut(doc);
  const states = cascade(doc);
  const stateOf = (id: string): Cascaded => states.get(id) ?? GREEN;
  const placeOf = (x: number, y: number): Point => {
    const on = plane.current ? onPlane(plane.current, { x, y }) : { x: 0, y: 0 };
    return { x: Math.round(on.x - moved.x), y: Math.round(on.y - moved.y) };
  };
  const findingOf = new Map<string, Finding>();
  for (const finding of findings) if (!findingOf.has(finding.element)) findingOf.set(finding.element, finding);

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
      if (!doc.dependencies[at]) return [];
      return [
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
    const element_ = doc.elements[at];
    if (!element_) return [];
    const going = attached(doc, at).length;
    return [
      { label: 'Rename', shortcut: 'F2', disabled: no, action: () => rename(element) },
      /* linked with an item of another document (ide-links), by its id */
      host.links.entry(item, element_.id, no),
      {
        label: element_.critical ? 'Not Critical' : 'Critical',
        icon: 'flag',
        disabled: no,
        action: () => run(d => toggleCritical(d, at)),
      },
      '-',
      {
        label: 'Add Element to the Right',
        shortcut: 'Tab',
        disabled: no,
        action: () => run(d => addRight(d, at), true),
      },
      { label: 'Add Element Below', shortcut: 'Enter', disabled: no, action: () => run(d => addBelow(d, at), true) },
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
  const typed = (element: string, text: string): void => {
    renamingNow.current = null;
    rename(null);
    const at = Number(element.slice(2));
    const was = doc.elements[at]?.name;
    if (locked || was === undefined || text.trim() === was) return;
    void change(d => renameElement(d, at, text));
  };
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
    const elements = selecting.ids.filter(one => one.startsWith('e.') && doc.elements[Number(one.slice(2))]);
    const step = ARROWS[event.key];
    if (step && elements.length && !control) {
      event.preventDefault();
      if (locked) return;
      const far = event.shiftKey ? 1 : 10;
      void change(d => {
        for (const one of elements) moveElement(d, Number(one.slice(2)), step[0] * far, step[1] * far);
      }, picked);
      return;
    }
    if (selecting.ids.length !== 1) return;
    const [what, place] = picked.split('.');
    const at = Number(place);
    if (what !== 'e' || !doc.elements[at]) return;
    if (event.key === 'F2') {
      event.preventDefault();
      if (!locked) rename(picked);
    } else if (event.key === 'Tab' && !event.shiftKey && !control) {
      event.preventDefault();
      run(d => addRight(d, at), true);
    } else if (event.key === 'Enter' && !control) {
      event.preventDefault();
      run(d => addBelow(d, at), true);
    }
  };
  const field = (element: string, name: string): VNode => (
    <input
      class="cdg-edit"
      defaultValue={name}
      aria-label="Name"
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
  /* Draws a dependency from an element's side (out: what it is let go on depends on it; in: it depends on what it is
     let go on) to the pointer, and once it is let go makes it. */
  const connect = (event: PointerEvent, at: number, out: boolean): void => {
    const surface = plane.current;
    if (!surface || locked || event.button) return;
    take(event);
    event.stopPropagation();
    event.preventDefault();
    surface.closest<HTMLElement>('.surf')?.focus({ preventScroll: true });
    const box = boxes[at];
    const anchor = { x: out ? box.x + BOX.width : box.x, y: box.y + BOX.height / 2 };
    let moved = false;
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy, now) => {
        if (!moved && still(dx, dy)) return;
        moved = true;
        const pointer = onPlane(surface, { x: now.clientX, y: now.clientY });
        drawBand((out ? across(anchor, pointer) : across(pointer, anchor)).d);
      },
      up: now => {
        drawBand(null);
        if (!moved) {
          pick(`e.${at}`);
          return;
        }
        const target = thingAt(surface, now.clientX, now.clientY, 'data-element');
        if (target === String(at)) {
          refuse('An element cannot depend on itself.');
          return;
        }
        refuse(null);
        if (target === null) {
          const point = placeOf(now.clientX, now.clientY);
          run(d => addDependencyToNew(d, at, out, point), true);
          return;
        }
        const other = Number(target);
        const [from, to] = out ? [at, other] : [other, at];
        run(d => addDependency(d, from, to) || picked);
      },
      cancel: () => drawBand(null),
    });
  };
  const pressElement = (at: number) => {
    const press = selecting.press(`e.${at}`);
    return (event: PointerEvent): void => {
      if (renaming === `e.${at}`) return;
      if (relating && !addsToSelection(event)) connect(event, at, true);
      else press(event);
    };
  };
  const boxOf = (id: string): { x: number; y: number; width: number; height: number } | undefined => {
    const element = elementOfId(doc, id);
    if (element?.startsWith('e.')) {
      const box = boxes[Number(element.slice(2))];
      return { x: box.x, y: box.y, width: BOX.width, height: BOX.height };
    }
    const line = element ? lines[Number(element.slice(2))] : null;
    return line
      ? { x: line.bounds.x, y: line.bounds.y - 6, width: line.bounds.width, height: line.bounds.height + 12 }
      : undefined;
  };
  const others = shared?.others ?? [];
  return (
    <div class="tool" onKeyDown={key} onPointerEnter={() => held.over(true)} onPointerLeave={() => held.over(false)}>
      <div
        class="tbody"
        onPointerDown={event => {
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
            class={'dg cdg' + (relating ? ' relating' : '')}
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
              {doc.dependencies.map((one, i) => {
                const line = lines[i];
                if (!line) return '';
                const on = selecting.on(`d.${i}`);
                const state = stateOf(one.from).state;
                return (
                  <path
                    key={one.id || 'd' + i}
                    class={'cdg-line' + (on ? ' on' : '') + (findingOf.has(`d.${i}`) ? ' cdg-warning' : '')}
                    style={on ? undefined : `color:${colourOf(state)}`}
                    marker-end={on ? 'url(#ar-on)' : `url(#cdg-${state})`}
                    d={line.d}
                  />
                );
              })}
              {band ? <path class="band" marker-end="url(#ar-on)" d={band} /> : ''}
              {doc.dependencies.map((one, i) => {
                const line = lines[i];
                return line ? (
                  <path
                    key={'h' + (one.id || i)}
                    class="hit"
                    data-link={`d.${i}`}
                    d={line.d}
                    onPointerDown={selecting.press(`d.${i}`)}
                  >
                    <title>{findingOf.get(`d.${i}`)?.message ?? 'Depends on'}</title>
                  </path>
                ) : (
                  ''
                );
              })}
            </svg>
            {doc.elements.map((element, i) => {
              const box = boxes[i];
              const worked = stateOf(element.id);
              const state = STATES[worked.state];
              const finding = findingOf.get(`e.${i}`);
              const why = whySaid(element, worked);
              return (
                <div
                  key={element.id || 'e' + i}
                  class={'kx' + (finding ? ' cdg-warning' : '')}
                  title={finding?.message}
                  data-move={`e.${i}`}
                  data-element={i}
                  data-item={element.id}
                  style={`left:${box.x.toFixed(1)}px;top:${box.y.toFixed(1)}px;width:${BOX.width}px;height:${BOX.height}px;color:${colourOf(worked.state)}`}
                  onPointerDown={pressElement(i)}
                >
                  <div
                    class={'kn cdg-box' + (selecting.on(`e.${i}`) ? ' on' : '')}
                    data-el={`e.${i}`}
                    title={`${element.name}\n${state.label}: ${why}`}
                    onDblClick={() => !locked && rename(`e.${i}`)}
                  >
                    <button
                      class={'cdg-state' + (element.critical ? ' critical' : '')}
                      data-state={worked.state}
                      aria-label={`${state.label}${element.critical ? ', critical' : ''}. ${locked ? '' : 'Press to make it '}${locked ? '' : element.critical ? 'not critical' : 'critical'}`}
                      title={`${state.label}: ${why}${locked ? '' : element.critical ? '\nPress to make it not critical' : '\nPress to make it critical'}`}
                      onPointerDown={event => event.stopPropagation()}
                      onDblClick={event => event.stopPropagation()}
                      onClick={event => {
                        event.stopPropagation();
                        /* the element whose circle is pressed is the one the Properties are about */
                        if (!selecting.on(`e.${i}`)) pick(`e.${i}`);
                        if (!locked) run(d => toggleCritical(d, i));
                      }}
                    />
                    {renaming === `e.${i}` ? (
                      field(`e.${i}`, element.name)
                    ) : (
                      <span class="cdg-name">
                        <ItemLabel host={host} item={item} linkKey={element.id} name={element.name || element.id} />
                      </span>
                    )}
                  </div>
                  {locked ? (
                    ''
                  ) : (
                    <>
                      <span
                        class="cdg-anchor l"
                        title="Drag to an element this one depends on"
                        onPointerDown={event => connect(event, i, false)}
                      />
                      <span
                        class="cdg-anchor r"
                        title="Drag to an element that depends on this one"
                        onPointerDown={event => connect(event, i, true)}
                      />
                    </>
                  )}
                </div>
              );
            })}
            {refused ? <div class="cdg-refused">{refused}</div> : ''}
            {shared ? (
              <svg class="cdg-others" id="co-others">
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

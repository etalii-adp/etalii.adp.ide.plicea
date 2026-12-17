/* What a causal loop diagram looks like: the variables, a bent arrow from each cause to what it changes with a plus or
   a minus at its end and two strokes across it where the change comes late, and a mark in the middle of each loop. A
   right click opens the context menu of a variable, of a loop, or of the diagram as a whole beside them; F2 or a double
   click renames a variable or a loop in place, and Delete takes it away. While the diagram is shared with others (spec
   102), their pointers and what they marked show on it, with the row of who takes part at the bottom, and a click on
   one of them follows where that one looks.

   It is selected in and drawn on as every canvas is (common/tool/shared/select.tsx, relate.tsx): with Select a click
   selects a variable, a loop or an arrow alone, Shift or Ctrl adds it or takes it out, a drag from the empty surface
   selects what its frame touches, and a drag of what is selected moves all of it. With Relation a drag from one
   variable to another draws the arrow of a cause between them, which raises what it leads to until it is said
   otherwise; an arrow that is selected alone has its two ends as handles, which lead it to another variable. */
import type { VNode } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { CausalLoopDocument } from '../document';
import {
  addLoop,
  addVariable,
  below,
  elementOfId,
  idOfElement,
  moveElement,
  removeElements,
  removeLoop,
  removeVariable,
  flipCurve,
  invertLink,
  invertSign,
  setCause,
  setEnd,
  setLoopCycle,
  unturnable,
} from './operations';
import { arrow, BOX, laidOut } from './layout';
import { cycleKey, cycleName, cyclesOf, findingsOf, idsOfCycle, loopState, type Finding } from './loops';
import {
  addsToSelection,
  Arrow,
  ArrowEnds,
  Leads,
  LevelHead,
  Nothing,
  PointerMark,
  PresenceRow,
  RELATION,
  relationWays,
  relate,
  SelectionFrame,
  Surface,
  middleOf,
  onPlane,
  showMiddle,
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
import { ItemLabel, useLinkedKeys } from '../../../ide/ide-links/client/public';

/* what a causal loop diagram asks of a collaboration, for the document it shows (spec 102, contracts/tool-contract.md) */
export interface Together {
  /* the entry "Collaborate" of its context menus, where the page offers one */
  offer(): MenuEntry | null;
  presence(): Presence | null;
  watch(changed: () => void): () => void;
  report(what: Doing): void;
  follow(id: string | null): void;
}

/* the ways to work on a causal loop diagram: select and move, or draw the arrows of the causes between its variables */
export const WAYS = relationWays(
  'Click a variable, a loop or an arrow to select it, Shift-click to add to the selection, drag over the empty diagram to select with a frame, and drag what is selected to move it',
  'Drag from one variable to another to draw the arrow of a cause between them; drag an end of a selected arrow to another variable to change it',
);

/* where the document places what is at a point of the diagram as it shows */
export const placeAt = (doc: DeepReadonly<CausalLoopDocument>, at: Point): Point => {
  const { moved } = laidOut(doc);
  return { x: Math.round(at.x - moved.x), y: Math.round(at.y - moved.y) };
};

/* What the diagram itself is selected as, when its empty surface is clicked: no variable or arrow is, and its sheet in
   the Properties holds what the diagram as a whole has — the external pressure of its originating variables and its
   scenarios. It is no element of the document: nothing moves it, and it is marked of no collaboration. */
export const CANVAS = 'canvas';

export const CausalLoops = ({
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
}: Shown<CausalLoopDocument> & { together?: Together }): VNode => {
  /* the document as it is drawn: while something is dragged, with it where the pointer has it */
  const [doc, live] = useLive<CausalLoopDocument>(kept);
  /* drawn again whenever what the others are doing changed */
  const [, again] = useState(0);
  useEffect(() => together?.watch(() => again(times => times + 1)), [item.id]);
  const shared = together?.presence() ?? null;
  /* the variable or loop whose name is typed in place */
  const [renaming, rename] = useState<string | null>(null);
  /* the same as it is this moment: Enter and Escape end a rename before the page is drawn again, and the blur of the
     field that follows then names nothing, so that a name is not given twice, nor given at all after Escape */
  const renamingNow = useRef<string | null>(null);
  renamingNow.current = renaming;
  const plane = useRef<HTMLDivElement>(null);
  /* the element that is marked, by its id, and the document it was marked in */
  const marked = useRef<{ id?: string; doc?: object }>({});
  /* the arrow that is being drawn, from a variable to the pointer, as the svg draws it */
  const [band, drawBand] = useState<string | null>(null);
  const relating = way === RELATION && !locked;
  /* the loop whose mark is held down, which shows the arrows it runs through while it is */
  const [pulling, pull] = useState<number | null>(null);
  useEffect(() => {
    if (pulling === null) return;
    const letGo = (): void => pull(null);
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
        : { by: (doc, dx, dy) => moveElement(doc, element, dx, dy) },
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
  const markedNow = doc && selecting.ids.length === 1 ? idOfElement(doc, selecting.ids[0]) : undefined;
  const markedAll = doc ? selecting.ids.flatMap(element => idOfElement(doc, element) ?? []) : [];
  useEffect(() => {
    if (shared) together?.report({ selection: markedAll });
  }, [!!shared, markedAll.join(' ')]);
  /* what is marked stays marked where another's change gave it another place, as a variable taken away before it */
  useLayoutEffect(() => {
    if (!shared || !doc) return;
    const kept = marked.current;
    marked.current = { id: markedNow, doc };
    if (!kept.id || kept.doc === doc || markedNow === kept.id) return;
    const element = elementOfId(doc, kept.id);
    if (element && element !== picked) {
      marked.current = { id: kept.id, doc };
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

  const no = locked ? 'The causal loop diagram cannot be changed.' : null;
  /* changes the document and marks what the change answers; typing starts in what it added */
  const run = (operation: (doc: CausalLoopDocument) => string, typing = false): void => {
    if (locked) return;
    let next = '';
    void change(
      doc => void (next = operation(doc)),
      () => next,
    ).then(() => {
      if (typing && next) rename(next);
    });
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
    { label: 'Add Variable', icon: 'plus', disabled: no, action: () => run(d => addVariable(d, place), true) },
    { label: 'Add Reinforcing Loop', disabled: no, action: () => run(d => addLoop(d, 'R', place), true) },
    { label: 'Add Balancing Loop', disabled: no, action: () => run(d => addLoop(d, 'B', place), true) },
  ];
  /* what can be done to the whole diagram, for the context menu beside its variables */
  const everything = (place: Point): MenuEntry[] => [...adds(place), ...offered()];
  if (!doc || !(doc.variables.length + doc.loops.length))
    return (
      <div
        class="km-loops-empty"
        style="display:contents"
        onContextMenu={event => {
          event.preventDefault();
          host.shell.menu(everything(doc ? below(doc) : { x: 0, y: 0 }), event.clientX, event.clientY);
        }}
      >
        <Nothing says="This causal loop diagram has no variables yet. The Toolbox adds one.">
          <LevelHead up={up} />
        </Nothing>
      </div>
    );
  const { boxes, arrows, moved, width, height } = laidOut(doc, linked);
  /* where the document places a point of the page */
  const placeOf = (event: MouseEvent): Point => {
    const on = plane.current ? onPlane(plane.current, { x: event.clientX, y: event.clientY }) : { x: 0, y: 0 };
    return { x: Math.round(on.x - moved.x), y: Math.round(on.y - moved.y) };
  };
  /* what one variable does to each other one, as a submenu that sets it */
  const causes = (at: number): MenuEntry[] =>
    doc.variables.flatMap((other, to) => {
      if (to === at) return [];
      const sign = doc.links.find(link => link.from === at && link.to === to)?.sign ?? null;
      return [
        {
          label: other.name,
          submenu: [
            {
              label: 'Raises it (+)',
              checked: sign === '+',
              disabled: no,
              action: () => run(d => (setCause(d, at, to, '+'), `v.${at}`)),
            },
            {
              label: 'Lowers it (−)',
              checked: sign === '-',
              disabled: no,
              action: () => run(d => (setCause(d, at, to, '-'), `v.${at}`)),
            },
            {
              label: 'Nothing',
              checked: !sign,
              disabled: no,
              action: () => run(d => (setCause(d, at, to, null), `v.${at}`)),
            },
          ],
        },
      ];
    });
  /* the cycles of the arrows, and those of them a loop can be said to be, as a submenu that says it */
  const cycles = cyclesOf(doc);
  const runsThrough = (at: number): MenuEntry[] => {
    const now = cycleKey(doc.loops[at]?.members ?? []);
    if (!cycles.length) return [{ label: 'The arrows make no loop yet', disabled: true }];
    return [
      ...cycles.map(cycle => ({
        label: cycleName(doc, cycle),
        checked: !!now && cycleKey(idsOfCycle(doc, cycle) ?? []) === now,
        disabled: no,
        action: () => run(d => setLoopCycle(d, at, cycle)),
      })),
      '-',
      { label: 'None', checked: !now, disabled: no, action: () => run(d => setLoopCycle(d, at, null)) },
    ];
  };
  /* what is wrong with the diagram, and what with each element of it */
  const findings = findingsOf(doc);
  const findingOf = new Map<string, Finding>();
  for (const finding of findings) if (!findingOf.has(finding.element)) findingOf.set(finding.element, finding);
  /* they are listed in the Problems tool window while the diagram shows, and picking one there selects what it is about */
  useEffect(() =>
    host.problems.report(
      item,
      findings.map(finding => ({
        severity: finding.severity,
        message: finding.message,
        select: () => pick(finding.element),
      })),
    ),
  );
  useEffect(() => () => host.problems.report(item, []), [item.id]);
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
          shortcut: 'Del',
          icon: 'trash',
          disabled: no,
          action: () => run(d => removeElements(d, all)),
        },
        ...offered(),
      ];
    }
    if (what === 'l') {
      const link = doc.links[at];
      if (!link) return [];
      return [
        {
          label: 'Raises it (+)',
          checked: link.sign === '+',
          disabled: no,
          action: () => run(d => ((d.links[at].sign = '+'), element)),
        },
        {
          label: 'Lowers it (−)',
          checked: link.sign === '-',
          disabled: no,
          action: () => run(d => ((d.links[at].sign = '-'), element)),
        },
        {
          label: 'Comes late',
          checked: !!link.delay,
          disabled: no,
          action: () => run(d => ((d.links[at].delay = !d.links[at].delay || undefined), element)),
        },
        {
          label: 'Flip curve',
          icon: 'line-curve',
          checked: !!link.flipped,
          disabled: no,
          action: () => run(d => flipCurve(d, at)),
        },
        {
          label: 'Invert direction',
          icon: 'relation',
          disabled: no ?? unturnable(doc, at),
          action: () => run(d => invertLink(d, at)),
        },
        {
          label: 'Invert polarity',
          disabled: no,
          action: () => run(d => invertSign(d, at)),
        },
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
    if (what === 'o') {
      const loop = doc.loops[at];
      if (!loop) return [];
      return [
        { label: 'Rename', shortcut: 'F2', disabled: no, action: () => rename(element) },
        {
          label: 'Type',
          submenu: (['R', 'B'] as const).map(type => ({
            label: type === 'R' ? 'Reinforcing' : 'Balancing',
            checked: loop.type === type,
            disabled: no,
            action: () => run(d => ((d.loops[at].type = type), element)),
          })),
        },
        { label: 'Runs through', submenu: runsThrough(at) },
        /* linked with an item of another document (ide-links): by its id, or by its place where it has none yet */
        host.links.entry(item, loop.id ?? `@o.${at}`, no),
        '-',
        { label: 'Delete', shortcut: 'Del', icon: 'trash', disabled: no, action: () => run(d => removeLoop(d, at)) },
        ...offered(),
      ];
    }
    if (!doc.variables[at]) return [];
    return [
      { label: 'Rename', shortcut: 'F2', disabled: no, action: () => rename(element) },
      doc.variables.length > 1 && { label: 'Causes', submenu: causes(at) },
      host.links.entry(item, doc.variables[at].id ?? `@v.${at}`, no),
      '-',
      { label: 'Delete', shortcut: 'Del', icon: 'trash', disabled: no, action: () => run(d => removeVariable(d, at)) },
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
    if (locked || was === undefined || name === was) return;
    void change(d => void ((what === 'o' ? d.loops : d.variables)[at].name = name));
  };
  /* the keys: a way by its key, Escape and the arrows for what is selected, and F2 renames what is selected alone;
     Delete is the Edit menu's */
  const key = (event: KeyboardEvent): void => {
    if (renaming || (event.target as Element).closest('input,textarea,select')) return;
    const to = locked ? undefined : wayOfKey(event, WAYS);
    if (to) {
      event.preventDefault();
      choose?.(to);
      return;
    }
    if (selecting.key(event)) return;
    const [what, place] = picked.split('.');
    const at = Number(place);
    if (!(what === 'v' ? doc.variables[at] : what === 'o' ? doc.loops[at] : undefined)) return;
    if (event.key === 'F2') {
      event.preventDefault();
      if (!locked) rename(picked);
    }
  };
  /* the field a name is typed in, in place of an element */
  const field = (element: string, name: string): VNode => (
    <input
      class="km-edit"
      /* the name it starts with, not a value it is held to: the diagram is drawn again whenever another person moves
         or changes something, and a value would put back the name the person is typing over */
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
        }
      }}
      onBlur={event => {
        if (renamingNow.current === element) typed(element, event.currentTarget.value);
      }}
    />
  );
  /* where a point of the page is on the diagram, as the arrows are drawn */
  const drawnAt = (x: number, y: number): Point => {
    const on = plane.current ? onPlane(plane.current, { x, y }) : { x: 0, y: 0 };
    return { x: on.x - moved.x, y: on.y - moved.y };
  };
  /* Draws an arrow from a variable (anchor) to the pointer, or from the pointer to it (towards), and once it is let go
     over another variable makes it: a new arrow, or the one that was (was) led there instead. */
  const relateFrom = (event: PointerEvent, anchor: number, towards: boolean, was?: number): void => {
    const surface = plane.current;
    if (!surface || locked) return;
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
        drawBand((towards ? arrow(pointer, boxes[anchor], [], false) : arrow(boxes[anchor], pointer, [], false)).d);
      },
      click: () => {
        if (was === undefined) pick(`v.${anchor}`);
      },
      done: target => {
        const other = Number(target);
        const [from, to] = towards ? [other, anchor] : [anchor, other];
        let at = -1;
        void change(
          d => void (at = setEnd(d, was, from, to)),
          () => (at >= 0 ? `l.${at}` : picked),
        );
      },
    });
  };
  /* a press on a variable: with Relation it starts an arrow, and otherwise selects it and moves what is selected */
  const pressVariable = (at: number) => {
    const press = selecting.press(`v.${at}`);
    return (event: PointerEvent): void => {
      if (renaming === `v.${at}`) return;
      if (relating && !addsToSelection(event)) relateFrom(event, at, false);
      else press(event);
    };
  };
  /* the arrow that is selected alone, which has its ends as handles */
  const lone = selecting.ids.length === 1 && selecting.ids[0].startsWith('l.') ? Number(selecting.ids[0].slice(2)) : -1;
  const loneLink = lone >= 0 && !locked ? doc.links[lone] : undefined;
  const loneDrawn = loneLink ? arrows[lone] : null;
  /* the box of what another marked, where it shows */
  const boxOf = (id: string): { x: number; y: number; width: number; height: number } | undefined => {
    const variable = doc.variables.findIndex(one => one.id === id);
    if (variable >= 0) {
      const box = boxes[variable];
      return { x: moved.x + box.x - box.w, y: moved.y + box.y - box.h, width: box.width, height: BOX.height };
    }
    const loop = doc.loops.find(one => one.id === id);
    return loop && { x: moved.x + loop.x - 30, y: moved.y + loop.y - 16, width: 60, height: 44 };
  };
  const others = shared?.others ?? [];
  return (
    <div class="tool" onKeyDown={key} onPointerEnter={() => held.over(true)} onPointerLeave={() => held.over(false)}>
      <div
        class="tbody"
        onPointerDown={event => {
          /* a page that moves its surface itself follows no one */
          if (shared?.following && !(event.target as Element).closest('.kx,.km-loop,.co-row')) together?.follow(null);
        }}
        onPointerUp={looked}
        onWheel={looked}
        onClick={looked}
      >
        <LevelHead up={up} />
        <Surface
          of={item.id}
          unpick={() => pick('')}
          band={
            locked
              ? undefined
              : (elements, adds) => {
                  /* a click on the empty surface selects the diagram itself, whose sheet holds its external
                     pressures and its scenarios */
                  if (!elements.length && !adds) pick(CANVAS);
                  else selecting.band(elements, adds);
                }
          }
          menu={event => {
            const on = (event.target as Element).closest('[data-el],[data-link]');
            const element = on?.getAttribute('data-el') ?? on?.getAttribute('data-link') ?? undefined;
            if (element && !selecting.on(element)) pick(element);
            host.shell.menu(element ? actions(element) : everything(placeOf(event)), event.clientX, event.clientY);
          }}
        >
          <div
            class={'dg km-loops' + (relating ? ' relating' : '')}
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
              <Arrow />
              <g transform={`translate(${moved.x.toFixed(1)} ${moved.y.toFixed(1)})`}>
                {doc.links.map((link, i) => {
                  const drawn = arrows[i];
                  if (!drawn) return '';
                  const on = selecting.on(`l.${i}`);
                  return (
                    <>
                      <path
                        key={i}
                        class={on ? 'on' : undefined}
                        marker-end={on ? 'url(#ar-on)' : 'url(#ar)'}
                        d={drawn.d}
                      />
                      {link.delay ? <path class="late" d={drawn.late} /> : ''}
                      <text
                        class={link.sign === '+' ? 'plus' : 'minus'}
                        x={drawn.sign[0].toFixed(1)}
                        y={(drawn.sign[1] + 5).toFixed(1)}
                        text-anchor="middle"
                      >
                        {link.sign === '+' ? '+' : '−'}
                      </text>
                    </>
                  );
                })}
                {band ? <path class="band" marker-end="url(#ar-on)" d={band} /> : ''}
                {pulling !== null && doc.loops[pulling]
                  ? pulledArrows.map(at =>
                      arrows[at] ? (
                        <line
                          class="km-pull"
                          x1={doc.loops[pulling].x}
                          y1={doc.loops[pulling].y}
                          x2={arrows[at]!.reach[0].toFixed(1)}
                          y2={arrows[at]!.reach[1].toFixed(1)}
                        />
                      ) : (
                        ''
                      ),
                    )
                  : ''}
                {/* what the pointer selects an arrow by: a wider line along it that does not show */}
                {doc.links.map((_, i) => {
                  const drawn = arrows[i];
                  return drawn ? (
                    <path class="hit" data-link={`l.${i}`} d={drawn.d} onPointerDown={selecting.press(`l.${i}`)} />
                  ) : (
                    ''
                  );
                })}
              </g>
            </svg>
            {doc.variables.map((variable, i) => (
              <div
                key={variable.id ?? 'v' + i}
                class={'kx' + (findingOf.has(`v.${i}`) ? ' km-' + findingOf.get(`v.${i}`)!.severity : '')}
                title={findingOf.get(`v.${i}`)?.message}
                data-move={`v.${i}`}
                data-var={i}
                data-item={variable.id}
                style={`left:${(moved.x + boxes[i].x - boxes[i].w).toFixed(1)}px;top:${(moved.y + boxes[i].y - boxes[i].h).toFixed(1)}px;width:${boxes[i].width}px;height:${BOX.height}px`}
                onPointerDown={pressVariable(i)}
              >
                {renaming === `v.${i}` ? (
                  field(`v.${i}`, variable.name)
                ) : (
                  <button
                    class={'kn' + (selecting.on(`v.${i}`) ? ' on' : '')}
                    data-el={`v.${i}`}
                    onDblClick={() => !locked && rename(`v.${i}`)}
                  >
                    <ItemLabel host={host} item={item} linkKey={variable.id} name={variable.name} />
                  </button>
                )}
                <Leads host={host} to={named(variable.link)} open={open} short />
              </div>
            ))}
            {doc.loops.map((loop, i) => (
              <button
                key={loop.id ?? 'o' + i}
                class={
                  'km-loop ' +
                  loop.type +
                  (selecting.on(`o.${i}`) ? ' on' : '') +
                  (findingOf.has(`o.${i}`) ? ' km-' + findingOf.get(`o.${i}`)!.severity : '')
                }
                data-el={`o.${i}`}
                data-move={`o.${i}`}
                data-item={loop.id}
                style={`left:${(moved.x + loop.x).toFixed(1)}px;top:${(moved.y + loop.y).toFixed(1)}px`}
                title={findingOf.get(`o.${i}`)?.message ?? (loop.type === 'R' ? 'Reinforcing loop' : 'Balancing loop')}
                onPointerDown={event => {
                  if (renaming === `o.${i}`) return;
                  if (event.button === 0) pull(i);
                  selecting.press(`o.${i}`)(event);
                }}
                onDblClick={() => !locked && rename(`o.${i}`)}
              >
                <b>{loop.type}</b>
                {renaming === `o.${i}` ? (
                  field(`o.${i}`, loop.name)
                ) : (
                  <ItemLabel host={host} item={item} linkKey={loop.id} name={loop.name} />
                )}
              </button>
            ))}
            {loneLink && loneDrawn ? (
              <div
                class="km-ends"
                onPointerDown={event => {
                  const end = (event.target as HTMLElement).closest<HTMLElement>('.cv-end')?.dataset.end;
                  if (end === 'to') relateFrom(event, loneLink.from, false, lone);
                  else if (end === 'from') relateFrom(event, loneLink.to, true, lone);
                }}
              >
                <ArrowEnds
                  ends={[
                    { x: moved.x + loneDrawn.start.x, y: moved.y + loneDrawn.start.y },
                    { x: moved.x + loneDrawn.end.x, y: moved.y + loneDrawn.end.y },
                  ]}
                />
              </div>
            ) : (
              ''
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

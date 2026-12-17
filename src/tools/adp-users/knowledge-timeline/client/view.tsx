/* What a timeline looks like and how it is worked, as ADP's timeline diagram is on every host (etalii.adp's
   timeline.md): time runs across, fitted to the timeline when it is first drawn and kept while it is changed, with a
   ruler at the bottom that says round times as often as there is room for; an element is a box from its begin to its
   end on its row, a moment a diamond with its label beside it, and a connection a curve from the end of one element
   into the begin of what it leads to, which loops forward where that begins earlier.

   It is selected in and moved as every canvas is (common/tool/shared/select.tsx): a click selects an element or a
   connection, Shift or Ctrl adds it, a frame drawn from the empty surface selects what it touches, and a drag moves
   what is selected by whole days (by whole seconds where its times carry a time of day) and whole rows, as one step
   of Undo. A selected period has a grip on each edge, which moves that edge alone and stops at the other one. A drag
   from the dot at an element's end to another element relates the two; from the dot at its begin, the other one
   leads to it; let go on the empty canvas, it adds an element there, related. Tab adds an element after the selected
   one on its row, Enter one below it, F2 or a double click renames it, Delete takes what is selected away, and the
   context menu offers the rest. The wheel zooms the whole diagram, as on every canvas; Ctrl (or Cmd) and the wheel,
   and so a pinch on a touchpad, zoom the time alone, around the time under the pointer, and the rows stay as high.
   The ruler of time is a layer of its own, steady over the document area as the bar that zooms is, so that going
   to another item or level does not zoom, pan or fade it. What is wrong is listed in the Problems, never shown as a
   notice of its own. While it is shared with others (spec 102), their pointers and what they selected show on it. */
import type { VNode } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { TimelineDocument, TimelineElement } from '../document';
import {
  NOTHING_TO_ARRANGE,
  SELF,
  addAfter,
  addBelow,
  addElement,
  addRelated,
  arrange,
  connectionAt,
  connectionKey,
  connectionsOf,
  elementAt,
  elementKey,
  findingsOf,
  idOfKey,
  keyOfId,
  moveBy,
  placeOfId,
  relate,
  removeAll,
  resize,
  shownLabel,
  whyNotEnd,
  type Finding,
} from './operations';
import { GRID, laidOut, placed, stretch, ticks, type Laid, type Placed } from './layout';
import { DAY, hasClock, readTime, textLike, timeName } from './times';
import {
  addsToSelection,
  $,
  Arrow,
  Leads,
  LevelHead,
  Nothing,
  PointerMark,
  PresenceRow,
  RELATION,
  SelectionFrame,
  Steady,
  Surface,
  follow,
  middleOf,
  onPlane,
  placeOver,
  relationWays,
  selectingOf,
  showMiddle,
  still,
  take,
  thingAt,
  useHeldSelect,
  useLive,
  useZoom,
  wayOfKey,
  type DeepReadonly,
  type Doing,
  type MenuEntry,
  type Point,
  type Presence,
  type Shown,
} from '../../../../core/client/common/tool/kit';
import { ItemLabel } from '../../../ide/ide-links/client/public';

/* what a timeline asks of a collaboration, for the document it shows (spec 102) */
export interface Together {
  offer(): MenuEntry | null;
  presence(): Presence | null;
  watch(changed: () => void): () => void;
  report(what: Doing): void;
  follow(id: string | null): void;
}

/* the ways to work on a timeline: select and move, or relate its elements */
export const WAYS = relationWays(
  'Click an element or a connection to select it, Shift-click to add to the selection, drag over the empty timeline to select with a frame, and drag what is selected to another time or row',
  'Drag from one element to another to connect them; let go on the empty timeline to add an element there, connected',
);

/* a connection from the end of one element into the begin of another: level where it leaves and arrives, and looping
   forward out of the one and back into the other where that begins before the first ends */
export function connectionPath(from: Point, to: Point): string {
  if (to.x - from.x >= 24) {
    const bend = (to.x - from.x) / 2;
    return `M${from.x} ${from.y}C${from.x + bend} ${from.y} ${to.x - bend} ${to.y} ${to.x} ${to.y}`;
  }
  const reach = Math.max(40, Math.abs(to.y - from.y) / 2);
  return `M${from.x} ${from.y}C${from.x + reach} ${from.y} ${to.x - reach} ${to.y} ${to.x} ${to.y}`;
}
/* where a connection leaves an element and where it arrives at one: the middle of its right and of its left */
const outOf = (box: Placed): Point => ({ x: box.right + (box.moment ? 2 : 0), y: box.middle });
const into = (box: Placed): Point => ({ x: box.left - (box.moment ? 2 : 0), y: box.middle });

/* The ruler at the bottom of the room: as wide as the diagram is zoomed, saying round times as often as there is room
   for each, a year more strongly. It is drawn on a layer of its own over the document area (Steady), out of what a
   tween zooms, pans and fades, and is laid each time over the place it keeps at the bottom of the surface, which goes
   across with the plane: so it stays where it is while one item or level gives way to another. Where it is laid is
   measured without what a tween does to the surface, by how much the tween scales it. */
const TimeRuler = ({ laid }: { laid: Laid }): VNode => {
  const zoom = useZoom();
  const place = useRef<HTMLDivElement>(null);
  const clip = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const shown = ticks(laid.timeAt(0), laid.timeAt(laid.width), laid.per * zoom);
  const width = laid.width * zoom;
  useLayoutEffect(() => {
    const kept = place.current;
    const surface = kept?.closest<HTMLElement>('.surf');
    if (!kept || !surface) return undefined;
    const lay = (): void => {
      const [room, ruler] = [clip.current, strip.current];
      const held = room?.parentElement;
      const at = placeOver(surface);
      if (!room || !ruler) return;
      /* without a layer over the document area the ruler is drawn in its place, which it takes */
      if (!held?.classList.contains('steady') || !at) {
        kept.style.display = 'none';
        return;
      }
      const [box, on] = [surface.getBoundingClientRect(), kept.getBoundingClientRect()];
      const scale = box.width / (surface.offsetWidth || 1) || 1;
      Object.assign(room.style, {
        left: `${at.left - parseFloat(held.style.left || '0')}px`,
        top: `${at.top - parseFloat(held.style.top || '0')}px`,
        width: `${surface.clientWidth}px`,
        height: `${surface.clientHeight}px`,
      });
      Object.assign(ruler.style, {
        left: `${(on.left - box.left) / scale}px`,
        top: `${(on.top - box.top) / scale}px`,
      });
    };
    lay();
    /* the plane is moved by its style or by scrolling the surface, and the room and the place change size */
    surface.addEventListener('scroll', lay);
    const moved = new MutationObserver(lay);
    const plane = surface.querySelector(':scope > .pl');
    if (plane) moved.observe(plane, { attributes: true, attributeFilter: ['style'] });
    const sized = new ResizeObserver(lay);
    sized.observe(surface);
    sized.observe(kept);
    return () => {
      surface.removeEventListener('scroll', lay);
      moved.disconnect();
      sized.disconnect();
    };
  });
  return (
    <>
      <div class="km-ruler km-ruler-place" ref={place} style={`width:${width}px`} aria-hidden="true" />
      <Steady>
        <div class="km-ruler-layer" ref={clip}>
          <div class="km-ruler" ref={strip} style={`width:${width}px`}>
            {shown.map(tick => (
              <span key={tick.time} class={tick.year ? 'y' : undefined} style={`left:${laid.x(tick.time) * zoom}px`}>
                {tick.year ? <b>{tick.label}</b> : tick.label}
              </span>
            ))}
          </div>
        </div>
      </Steady>
    </>
  );
};

/* what an element says of itself where the pointer rests on it */
const titleOf = (element: DeepReadonly<TimelineElement>, finding?: Finding): string =>
  finding?.message ??
  `${shownLabel(element)}: ${timeName(element.begin)}${element.end !== undefined ? ` to ${timeName(element.end)}` : ''}`;

export const Timeline = ({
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
}: Shown<TimelineDocument> & { together?: Together }): VNode => {
  /* the document as it is drawn: while something is dragged or resized, with it where the pointer has it */
  const [doc, live] = useLive<TimelineDocument>(kept);
  const [, again] = useState(0);
  useEffect(() => together?.watch(() => again(times => times + 1)), [item.id]);
  const shared = together?.presence() ?? null;
  /* the element whose label is typed in place */
  const [renaming, rename] = useState<string | null>(null);
  const renamingNow = useRef<string | null>(null);
  renamingNow.current = renaming;
  const plane = useRef<HTMLDivElement>(null);
  const marked = useRef<{ id?: string; doc?: object }>({});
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
            by: (doc, dx, dy) =>
              doc.elements[Number(element.slice(2))] &&
              moveBy(doc.elements[Number(element.slice(2))], dx / laid.per, Math.round(dy / GRID.row)),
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
  /* what this page selected, told to the others while the timeline is shared, and kept selected where another's
     change gave it another place */
  const markedNow = doc && selecting.ids.length === 1 ? idOfKey(doc, selecting.ids[0]) : undefined;
  const markedAll = doc ? selecting.ids.flatMap(key => idOfKey(doc, key) ?? []) : [];
  useEffect(() => {
    if (shared) together?.report({ selection: markedAll });
  }, [!!shared, markedAll.join(' ')]);
  useLayoutEffect(() => {
    if (!shared || !doc) return;
    const was = marked.current;
    marked.current = { id: markedNow, doc };
    if (!was.id || was.doc === doc || markedNow === was.id) return;
    const key = keyOfId(doc, was.id);
    if (key && key !== picked) {
      marked.current = { id: was.id, doc };
      pick(key);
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
  /* what is wrong, listed in the Problems while the timeline shows; picking one there selects what it is about */
  const findings = doc ? findingsOf(doc) : [];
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

  const no = locked ? 'The timeline cannot be changed.' : null;
  /* changes the document and selects what the change answers; typing starts in what it added */
  const run = (operation: (doc: TimelineDocument) => string, typing = false): void => {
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
  const arranging = (): MenuEntry => ({
    label: 'Arrange diagram',
    icon: 'layout',
    disabled: no ?? (doc?.elements.length ? null : NOTHING_TO_ARRANGE),
    action: () => run(d => (arrange(d), picked)),
  });
  /* what can be added where the menu was opened */
  const adds = (time: number, row: number): MenuEntry[] => [
    {
      label: 'Add element here',
      icon: 'plus',
      disabled: no,
      action: () => run(d => addElement(d, { begin: time, end: time + 14 * DAY, row }), true),
    },
    { label: 'Add moment here', disabled: no, action: () => run(d => addElement(d, { begin: time, row }), true) },
  ];
  if (!doc || !laid || !doc.elements.length)
    return (
      <div
        class="km-time-empty"
        style="display:contents"
        onContextMenu={event => {
          event.preventDefault();
          const now = Math.floor(Date.now() / DAY) * DAY;
          host.shell.menu([...adds(now, 0), arranging(), ...offered()], event.clientX, event.clientY);
        }}
      >
        <Nothing says="This timeline has no elements yet. The Toolbox adds one.">
          <LevelHead up={up} />
        </Nothing>
      </div>
    );
  const boxes = doc.elements.map(element => placed(laid, element));
  const connections = doc.connections ?? [];
  const findingOf = new Map<string, Finding>();
  for (const finding of findings) if (!findingOf.has(finding.element)) findingOf.set(finding.element, finding);
  /* where a point of the page is on the plane, and the time and the row there */
  const onIt = (x: number, y: number): Point => (plane.current ? onPlane(plane.current, { x, y }) : { x: 0, y: 0 });
  const placeOf = (x: number, y: number): { time: number; row: number } => {
    const at = onIt(x, y);
    return { time: laid.timeAt(at.x), row: laid.rowAt(at.y) };
  };
  /* asks for a text in a dialog, and gives it to done */
  const ask = (title: string, label: string, value: string, ok: string, done: (text: string) => void): void => {
    host.shell.dialog(
      title,
      <>
        <label for="tl-ask">{label}</label>
        <input class="in" id="tl-ask" autocomplete="off" value={value} />
      </>,
      ok,
      form => done($<HTMLInputElement>('#tl-ask', form).value.trim()),
    );
    requestAnimationFrame(() => document.querySelector<HTMLInputElement>('.dlg #tl-ask')?.select());
  };
  const giveEnd = (at: number): void =>
    ask('Give it an end', 'End', doc.elements[at].begin, 'Set', end => {
      const why = whyNotEnd(doc.elements[at], end);
      if (why) host.shell.toast(why);
      else run(d => ((d.elements[at].end = end), elementKey(at)));
    });
  const relabel = (at: number): void =>
    ask('Relabel', 'Label', connections[at]?.label ?? '', 'Set', label =>
      run(d => {
        const one = d.connections?.[at];
        if (one) {
          if (label) one.label = label;
          else delete one.label;
        }
        return connectionKey(at);
      }),
    );
  /* what can be done to an element, a connection, or several that are selected */
  const actions = (key: string): MenuEntry[] => {
    if (selecting.ids.length > 1 && selecting.on(key)) {
      const all = selecting.ids;
      return [
        {
          label: `Delete ${all.length} selected`,
          shortcut: 'Del',
          icon: 'trash',
          disabled: no,
          action: () => run(d => removeAll(d, all)),
        },
        arranging(),
        ...offered(),
      ];
    }
    const connection = connectionAt(doc, key);
    if (connection >= 0)
      return [
        { label: 'Relabel', shortcut: 'F2', disabled: no, action: () => relabel(connection) },
        '-',
        {
          label: 'Remove relation',
          shortcut: 'Del',
          icon: 'trash',
          disabled: no,
          action: () => run(d => removeAll(d, [key])),
        },
        arranging(),
        ...offered(),
      ];
    const at = elementAt(doc, key);
    if (at < 0) return [];
    const element = doc.elements[at];
    const count = connectionsOf(doc, at).length;
    return [
      { label: 'Rename', shortcut: 'F2', disabled: no, action: () => rename(key) },
      element.end === undefined
        ? { label: 'Give it an end', disabled: no, action: () => giveEnd(at) }
        : { label: 'Remove its end', disabled: no, action: () => run(d => (delete d.elements[at].end, key)) },
      /* linked with an item of another document (ide-links): by its id, or by its place where it has none yet */
      host.links.entry(item, element.id ?? `@e.${at}`, no),
      '-',
      {
        label: 'Add element after',
        shortcut: 'Tab',
        icon: 'plus',
        disabled: no,
        action: () => run(d => addAfter(d, at), true),
      },
      { label: 'Add element below', shortcut: 'Enter', disabled: no, action: () => run(d => addBelow(d, at), true) },
      '-',
      arranging(),
      {
        label: count ? `Remove, with ${count === 1 ? 'its relation' : `its ${count} relations`}` : 'Remove',
        shortcut: 'Del',
        icon: 'trash',
        disabled: no,
        action: () => run(d => removeAll(d, [key])),
      },
      ...offered(),
    ];
  };
  /* the label typed in place is the element's label */
  const typed = (key: string, text: string): void => {
    renamingNow.current = null;
    rename(null);
    const at = elementAt(doc, key);
    const was = doc.elements[at]?.label;
    const label = text.trim() || (doc.elements[at]?.end === undefined ? 'Moment' : 'Element');
    if (locked || was === undefined || label === was) return;
    void change(d => void (d.elements[at].label = label));
  };
  /* the keys: a way by its key, Escape for what is selected, F2 renames, Tab adds after and Enter below; Delete is
     the Edit menu's */
  const key = (event: KeyboardEvent): void => {
    if (renaming || (event.target as Element).closest('input,textarea,select')) return;
    const to = locked ? undefined : wayOfKey(event, WAYS);
    if (to) {
      event.preventDefault();
      choose?.(to);
      return;
    }
    if (selecting.key(event)) return;
    if (selecting.ids.length !== 1) return;
    const connection = connectionAt(doc, picked);
    if (connection >= 0 && event.key === 'F2') {
      event.preventDefault();
      if (!locked) relabel(connection);
      return;
    }
    const at = elementAt(doc, picked);
    if (at < 0 || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'F2') {
      event.preventDefault();
      if (!locked) rename(picked);
    } else if (event.key === 'Tab' && !event.shiftKey) {
      event.preventDefault();
      run(d => addAfter(d, at));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      run(d => addBelow(d, at));
    }
  };
  const field = (key: string, label: string): VNode => (
    <input
      class="km-edit"
      defaultValue={label}
      aria-label="Label"
      onPointerDown={event => event.stopPropagation()}
      onKeyDown={event => {
        if (event.key === 'Enter') {
          event.preventDefault();
          event.stopPropagation();
          typed(key, event.currentTarget.value);
        } else if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          renamingNow.current = null;
          rename(null);
        }
      }}
      onBlur={event => {
        if (renamingNow.current === key) typed(key, event.currentTarget.value);
      }}
    />
  );
  /* Draws a connection from an element to the pointer (from its begin: from the pointer to it), and once it is let go
     over another element connects the two; let go on the empty timeline, it adds an element there, connected. */
  const relateFrom = (event: PointerEvent, at: number, backwards: boolean): void => {
    const surface = plane.current;
    if (!surface || locked || event.button) return;
    event.stopPropagation();
    event.preventDefault();
    take(event);
    surface.closest<HTMLElement>('.surf')?.focus({ preventScroll: true });
    let moved = false;
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy, now) => {
        if (!moved && still(dx, dy)) return;
        moved = true;
        const pointer = onIt(now.clientX, now.clientY);
        drawBand(backwards ? connectionPath(pointer, into(boxes[at])) : connectionPath(outOf(boxes[at]), pointer));
      },
      up: now => {
        drawBand(null);
        if (!moved) {
          pick(elementKey(at));
          return;
        }
        const target = thingAt(surface, now.clientX, now.clientY, 'data-elm');
        if (target !== null) {
          const other = Number(target);
          if (other === at) host.shell.toast(SELF);
          else run(d => (backwards ? relate(d, other, at) : relate(d, at, other)));
          return;
        }
        if (thingAt(surface, now.clientX, now.clientY, 'data-link') !== null) return;
        const place = placeOf(now.clientX, now.clientY);
        run(d => addRelated(d, at, place.time, place.row, backwards), true);
      },
      cancel: () => drawBand(null),
    });
  };
  /* A press on an element: with Relation it starts a connection from its end, and otherwise selects it and moves
     what is selected. */
  const pressElement = (at: number) => {
    const press = selecting.press(elementKey(at));
    return (event: PointerEvent): void => {
      if (renaming === elementKey(at)) return;
      if (relating && !addsToSelection(event)) relateFrom(event, at, false);
      else press(event);
    };
  };
  /* A grip of a selected period is dragged: that edge follows the pointer, and stops at the other edge. */
  const grip = (at: number, edge: 'begin' | 'end') => (event: PointerEvent) => {
    if (locked || event.button || !plane.current) return;
    event.stopPropagation();
    event.preventDefault();
    take(event);
    const to = (x: number, y: number): number => placeOf(x, y).time;
    let time: number | null = null;
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy, now) => {
        if (time === null && still(dx, dy)) return;
        time = to(now.clientX, now.clientY);
        const draft = structuredClone(live.doc) as TimelineDocument | null;
        if (!draft?.elements[at]) return;
        resize(draft.elements[at], edge, time);
        live.show(draft);
      },
      up: () => {
        if (time === null) return;
        const at2 = time;
        void change(d => void (d.elements[at] && resize(d.elements[at], edge, at2)), elementKey(at));
      },
      cancel: () => live.show(null),
    });
  };
  /* while something is dragged: the time its left edge would land on and its row, above it */
  const dragging = doc !== kept;
  const hint = (element: DeepReadonly<TimelineElement>): string => {
    const begin = readTime(element.begin);
    return `${begin === undefined ? element.begin : textLike(begin, hasClock(element.begin) ? element.begin : undefined)} · row ${element.row}`;
  };
  const lone = selecting.ids.length === 1 ? elementAt(doc, selecting.ids[0]) : -1;
  const boxOf = (id: string): { x: number; y: number; width: number; height: number } | undefined => {
    const at = placeOfId(doc, id);
    if (at < 0) return undefined;
    const box = boxes[at];
    return { x: box.left - 4, y: box.middle - GRID.box / 2 - 4, width: box.right - box.left + 8, height: GRID.box + 8 };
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
          ruled
          stretch={(factor, across) => {
            if (!doc) return undefined;
            const by = stretch(item.id, doc, factor);
            if (by === 1) return undefined;
            again(times => times + 1);
            return GRID.margin + (across - GRID.margin) * by;
          }}
          band={locked ? undefined : selecting.band}
          menu={event => {
            const on = (event.target as Element).closest('[data-el],[data-link]');
            const element = on?.getAttribute('data-el') ?? on?.getAttribute('data-link') ?? undefined;
            if (element && !selecting.on(element)) pick(element);
            const place = placeOf(event.clientX, event.clientY);
            host.shell.menu(
              element
                ? actions(element)
                : [...adds(Math.floor(place.time / DAY) * DAY, place.row), '-', arranging(), ...offered()],
              event.clientX,
              event.clientY,
            );
          }}
        >
          <div
            class={'dg km-time' + (relating ? ' relating' : '')}
            ref={plane}
            style={`width:${laid.width}px;height:${laid.height}px`}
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
              {connections.map((one, i) => {
                const [from, to] = [placeOfId(doc, one.from), placeOfId(doc, one.to)];
                if (from < 0 || to < 0) return '';
                const [a, b] = [outOf(boxes[from]), into(boxes[to])];
                const on = selecting.on(connectionKey(i));
                return (
                  <>
                    <path
                      key={one.id ?? i}
                      class={on ? 'on' : undefined}
                      marker-end={on ? 'url(#ar-on)' : 'url(#ar)'}
                      d={connectionPath(a, b)}
                    />
                    {one.label ? (
                      <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 6} text-anchor="middle">
                        {one.label}
                      </text>
                    ) : (
                      ''
                    )}
                  </>
                );
              })}
              {band ? <path class="band" marker-end="url(#ar-on)" d={band} /> : ''}
              {/* what the pointer selects a connection by: a wider line along it that does not show */}
              {connections.map((one, i) => {
                const [from, to] = [placeOfId(doc, one.from), placeOfId(doc, one.to)];
                return from < 0 || to < 0 ? (
                  ''
                ) : (
                  <path
                    class="hit"
                    data-link={connectionKey(i)}
                    d={connectionPath(outOf(boxes[from]), into(boxes[to]))}
                    onPointerDown={selecting.press(connectionKey(i))}
                  />
                );
              })}
            </svg>
            {doc.elements.map((element, i) => {
              const box = boxes[i];
              const key = elementKey(i);
              const finding = findingOf.get(key);
              const on = selecting.on(key);
              return (
                <div
                  key={element.id ?? 'e' + i}
                  class={
                    'kx ' +
                    (box.moment ? 'km-moment' : 'km-span') +
                    (finding ? ' km-' + finding.severity : '') +
                    (on ? ' km-on' : '')
                  }
                  title={titleOf(element, finding)}
                  data-move={key}
                  data-elm={i}
                  data-item={element.id}
                  style={`left:${box.left}px;top:${box.middle - GRID.box / 2}px;height:${GRID.box}px;${box.moment ? '' : `width:${box.right - box.left}px`}`}
                  onPointerDown={pressElement(i)}
                >
                  {box.moment ? <i class="km-diamond"></i> : ''}
                  {renaming === key ? (
                    field(key, element.label)
                  ) : (
                    <button class={'kn' + (on ? ' on' : '')} data-el={key} onDblClick={() => !locked && rename(key)}>
                      <ItemLabel host={host} item={item} linkKey={element.id} name={shownLabel(element)} />
                    </button>
                  )}
                  <Leads host={host} to={named(element.link)} open={open} short />
                  {locked ? (
                    ''
                  ) : (
                    <>
                      <span
                        class="km-anchor km-begin"
                        title="Drag to an element that leads to this one"
                        onPointerDown={event => relateFrom(event, i, true)}
                      ></span>
                      <span
                        class="km-anchor km-end"
                        title="Drag to an element this one leads to"
                        onPointerDown={event => relateFrom(event, i, false)}
                      ></span>
                    </>
                  )}
                  {lone === i && !box.moment && !locked ? (
                    <>
                      <span
                        class="km-grip km-grip-begin"
                        title="Drag to change when it begins"
                        onPointerDown={grip(i, 'begin')}
                      ></span>
                      <span
                        class="km-grip km-grip-end"
                        title="Drag to change when it ends"
                        onPointerDown={grip(i, 'end')}
                      ></span>
                    </>
                  ) : (
                    ''
                  )}
                  {dragging && on ? <span class="km-hint">{hint(element)}</span> : ''}
                </div>
              );
            })}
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
          <TimeRuler laid={laid} />
        </Surface>
        {shared ? <PresenceRow presence={shared} follow={id => together?.follow(id)} /> : null}
      </div>
    </div>
  );
};

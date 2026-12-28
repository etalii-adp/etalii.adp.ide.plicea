/* What the canvas of a project's structure keeps: what is selected, renamed and related, and its layout. */
import {
  type Change,
  type DeepReadonly,
  type HeldSelect,
  type Item,
  type Live,
  type MenuEntry,
  type Point,
  type Presence,
  RELATION,
  type Selecting,
  type ToolHost,
  addsToSelection,
  middleOf,
  onPlane,
  relate,
  selectingOf,
  showMiddle,
  take,
  thingAt,
  useHeldSelect,
  useLive,
} from '../../../../../../core/client/portal/tool/kit';
import { type Doc, type Together, documentOf } from '../opened';
import { type Dispatch, type StateUpdater, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { type FoundTypes, typesOf, watchTypes } from '../types';
import type { Banding } from '../drawn-structure';
import { type End, addRelation, elementOf, findingsOf, missingSaid, moveElement } from '../../operations';
import { type Attached, type Box, type Curve, curveTo, endAt, laidOut } from '../layout';
import { leading, nth } from '../../../../../../core/platform/present';
import type { StructureLanguage } from '../../language';
import type { StructureDocument, StructureElement } from '../../document';
import type { RefObject } from 'preact';

/** What the other parts of the page take from here. */
export interface StructureState {
  readonly selectedNote: DeepReadonly<StructureElement> | undefined;
  readonly selecting: Selecting;
  readonly doc: DeepReadonly<Doc>;
  readonly plane: RefObject<HTMLDivElement | null>;
  readonly markdownOf: (of: string) => { item?: Item; text: string | undefined; fixed: boolean };
  readonly startOn: (id: string) => (event: PointerEvent) => void;
  readonly no: 'The canvas cannot be changed.' | null;
  readonly run: (operation: (d: Doc) => string, typing?: boolean) => void;
  readonly offered: () => MenuEntry[];
  readonly rename: Dispatch<StateUpdater<string | null>>;
  readonly renamingNow: RefObject<string | null>;
  readonly renaming: string | null;
  readonly lead: (
    event: PointerEvent,
    from: End,
    done: (to: End) => void,
    { turned, of, click }?: { turned?: boolean; of?: string; click?: () => void },
  ) => void;
  readonly live: Live<StructureDocument>;
  readonly boxes: ReadonlyMap<string, Box>;
  readonly curves: ReadonlyMap<string, Curve>;
  readonly types: FoundTypes;
  readonly shared: Presence | null;
  readonly looked: () => void;
  readonly held: HeldSelect;
  readonly relating: boolean;
  readonly band: Banding | null;
  readonly laid: {
    boxes: ReadonlyMap<string, Box>;
    curves: ReadonlyMap<string, Curve>;
    moved: Point;
    width: number;
    height: number;
  };
  readonly placeOf: (x: number, y: number) => Point;
  readonly findingOf: Map<string, string>;
  readonly connect: (event: PointerEvent, from: End) => void;
}

/* what it is handed */
interface StructureStateGiven {
  readonly kept: DeepReadonly<Doc> | null;
  readonly item: Item;
  readonly language: StructureLanguage;
  readonly host: ToolHost;
  readonly together: Together;
  readonly way: string | undefined;
  readonly locked: boolean;
  readonly choose: ((way: string) => void) | undefined;
  readonly picked: string;
  readonly pick: (element: string) => void;
  readonly change: Change<StructureDocument>;
}

/** What the canvas of a project's structure keeps: what is selected, renamed and related, and its layout. */
export function useStructureState({
  kept,
  item,
  language,
  host,
  together,
  way,
  locked,
  choose,
  picked,
  pick,
  change,
}: StructureStateGiven): StructureState {
  /* the document as it is drawn: while something is dragged, with it where the pointer has it */
  const [drawnDoc, live] = useLive<Doc>(kept);
  const doc: DeepReadonly<Doc> = drawnDoc ?? { elements: [], relations: [] };
  const [, again] = useState(0);
  const latest = useRef(item);
  latest.current = item;
  /* the types of the source come and change while the canvas shows, and the Toolbox and the Properties with them */
  useEffect(
    () =>
      watchTypes(
        language,
        host,
        () => latest.current,
        () => {
          again(times => times + 1);
          host.shell.redraw({ view: true, sheet: true });
        },
      ),
    [item.id],
  );
  useEffect(
    () =>
      together.watch(() => {
        again(times => times + 1);
      }),
    [item.id],
  );
  /* a Markdown document that a note shows comes later too */
  useEffect(
    () =>
      host.hierarchy.onArrive(() => {
        again(times => times + 1);
      }),
    [item.id],
  );
  const shared = together.presence();
  const types = typesOf(host, item);
  const plane = useRef<HTMLDivElement>(null);
  /* the figure or arrow whose label is typed in place, as it is this moment too: Enter ends it before the page is drawn
     again, and the blur of the field that follows then names nothing */
  const [renaming, rename] = useState<string | null>(null);
  const renamingNow = useRef<string | null>(null);
  renamingNow.current = renaming;
  const [band, drawBand] = useState<Banding | null>(null);
  const relating = way === RELATION && !locked;
  const held = useHeldSelect(() => ({
    way: way ?? '',
    locked,
    busy: !!renamingNow.current || band !== null,
    choose: to => choose?.(to),
  }));
  const selecting = selectingOf<Doc>(
    { picked, pick, change, locked },
    id =>
      elementOf(doc, id)
        ? {
            by: (d, dx, dy) => {
              moveElement(d, id, dx, dy);
            },
          }
        : undefined,
    { held, live, nudge: true },
  );
  useLayoutEffect(() => {
    const field = renaming ? plane.current?.querySelector<HTMLInputElement>('.ns-edit') : null;
    if (field && document.activeElement !== field) {
      field.focus();
      field.select();
    }
  });
  const no = locked ? 'The canvas cannot be changed.' : null;
  const laid = laidOut(doc);
  const { boxes, curves, moved } = laid;
  /* where the document places a point of the page */
  const placeOf = (x: number, y: number): Point => {
    const on = plane.current ? onPlane(plane.current, { x, y }) : { x: 0, y: 0 };
    return { x: Math.round(on.x - moved.x), y: Math.round(on.y - moved.y) };
  };
  /* what this page marked, told to the others while the canvas is shared: elements and arrows by their ids */
  useEffect(() => {
    if (shared) {
      together.report({ selection: [...selecting.ids] });
    }
  }, [!!shared, picked]);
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
        together.report({ view });
      }
    });
  };
  useEffect(looked, [!!shared]);
  /* what is wrong with the canvas is listed in the Problems window while it shows: in itself, and a type its source no
     longer has */
  const findings = [
    ...findingsOf(doc),
    ...(types.coming
      ? []
      : doc.elements.flatMap(one =>
          one.is === 'type' && !types.of(one.type, one.file)
            ? [{ id: one.id, message: missingSaid(one.type, one.file) }]
            : one.is === 'note' && one.of && !documentOf(host, one.of)
              ? [{ id: one.id, message: 'A note shows a Markdown document that is not in the project any more.' }]
              : [],
        )),
  ];
  const findingOf = new Map(findings.map(finding => [finding.id, finding.message]));
  const told = findings.map(finding => `${finding.id} ${finding.message}`).join('\n');
  useEffect(() => {
    host.problems.report(
      item,
      findings.map(finding => ({
        severity: 'warning',
        message: finding.message,
        select: () => {
          pick(finding.id);
        },
      })),
    );
  }, [item.id, told]);
  useEffect(
    () => () => {
      host.problems.report(item, []);
    },
    [item.id],
  );
  /* changes the document and marks what the change answers; typing starts in what it added */
  const run = (operation: (d: Doc) => string, typing = false): void => {
    if (locked) {
      return;
    }
    let next = '';
    void change(
      d => void (next = operation(d)),
      () => next,
    ).then(() => {
      if (typing && next) {
        rename(next);
      }
    });
  };
  const offered = (): MenuEntry[] => {
    const entry = together.offer();
    return entry ? ['-', entry] : [];
  };
  /* the notes, as every canvas has them; one of a Markdown document shows the text of that file, and is written there */
  const selectedNote = selecting.ids.length === 1 ? elementOf(doc, nth(selecting.ids, 0)) : undefined;
  const markdownOf = (of: string): { item?: Item; text: string | undefined; fixed: boolean } => {
    const one = documentOf(host, of);
    if (!one) {
      return { text: '', fixed: true };
    }
    const text = host.hierarchy.doc<unknown>(one);
    return {
      item: one,
      text: text === undefined ? undefined : typeof text === 'string' ? text : '',
      fixed: !!host.hierarchy.lockedWhy(one) || !!host.hierarchy.unwritable(one),
    };
  };
  /* the end of an arrow under a point of the page: an element, at the anchor that is there where one is */
  const targetAt = (x: number, y: number): string | null => {
    const room = plane.current;
    return room && (thingAt(room, x, y, 'data-anchor') ?? thingAt(room, x, y, 'data-node'));
  };
  const endOf = (said: string): End => {
    const [id, anchor] = leading(said.split(':'), 1);
    return anchor ? { id, anchor } : { id };
  };
  /* Follows the drag of an arrow from an end that stays to the pointer, and hands over the end it is let go on. */
  const lead = (
    event: PointerEvent,
    from: End,
    done: (to: End) => void,
    { turned = false, of, click }: { turned?: boolean; of?: string; click?: () => void } = {},
  ): void => {
    const room = plane.current;
    const one = elementOf(doc, from.id);
    const box = boxes.get(from.id);
    if (!room || !one || !box || locked || event.button) {
      return;
    }
    take(event);
    event.stopPropagation();
    event.preventDefault();
    room.closest<HTMLElement>('.surf')?.focus({ preventScroll: true });
    relate(event, event.currentTarget as HTMLElement, from.id, {
      targetAt,
      draw: at => {
        if (!at) {
          drawBand(null);
          held.ended();
          return;
        }
        const to = onPlane(room, at);
        const free: Box = { x: to.x, y: to.y, width: 0, height: 0 };
        const start: Attached = endAt(one, box, from.anchor, free);
        drawBand({ d: curveTo(start, to, turned), ...(of ? { of } : {}) });
      },
      done: target => {
        const to = endOf(target);
        if (to.id !== from.id) {
          done(to);
        }
      },
      ...(click ? { click } : {}),
    });
  };
  /* draws an arrow from an element, at an anchor of it where the drag started on one */
  const connect = (event: PointerEvent, from: End): void => {
    lead(
      event,
      from,
      to => {
        run(d => addRelation(d, from, to) || picked);
      },
      {
        click: () => {
          pick(from.id);
        },
      },
    );
  };
  /* a press on an element: with Relation it starts an arrow, and otherwise selects it and moves what is selected */
  function startOn(id: string): (event: PointerEvent) => void {
    return event => {
      if (renamingNow.current === id) {
        return;
      }
      if (relating && !addsToSelection(event)) {
        connect(event, { id });
      } else {
        selecting.press(id)(event);
      }
    };
  }
  return {
    selectedNote,
    selecting,
    doc,
    plane,
    markdownOf,
    startOn,
    no,
    run,
    offered,
    rename,
    renamingNow,
    renaming,
    lead,
    live,
    boxes,
    curves,
    types,
    shared,
    looked,
    held,
    relating,
    band,
    laid,
    placeOf,
    findingOf,
    connect,
  };
}

/* What the canvas of a structure does: choosing, dragging, linking and editing its elements. */
import {
  type DeepReadonly,
  type Item,
  ItemIcon,
  KEYS,
  type MenuEntry,
  type Point,
  RELATION,
  type Shown,
  type StickyView,
  addsToSelection,
  canvasKeys,
  follow,
  middleOf,
  onPlane,
  relate,
  selectingOf,
  showMiddle,
  still,
  take,
  thingAt,
  useHeldSelect,
  useLive,
  useStickyNotes,
} from '../../../../../core/client/portal/tool/kit';
import { type Doc, type Together, WAYS, documentOf, fileOf } from './opened';
import type { StructureLanguage } from '../language';
import type { Banding, DrawnStructure } from './drawn-structure';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { typesOf, watchTypes } from './types';
import {
  type End,
  addNote,
  addRelation,
  attached,
  changeNote,
  elementOf,
  findingsOf,
  missingSaid,
  moveElement,
  reconnect,
  relabel,
  relationOf,
  removeAll,
  resizeElement,
  sized,
  turn,
} from '../operations';
import { type Attached, type Box, curveTo, endAt, laidOut } from './layout';
import { h } from 'preact';
import { leading, nth } from '../../../../../core/platform/present';

/* What Structure shows and what its events do, worked out before it is drawn. */
export function useStructure({
  language,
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
}: Shown<Doc> & { together: Together; language: StructureLanguage }): DrawnStructure {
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
  const sticky = useStickyNotes<Doc>({
    selected: selectedNote?.is === 'note' ? selectedNote.id : null,
    isSelected: selecting.on,
    pick: id => {
      pick(id ?? '');
    },
    change,
    mark: id => id,
    noteOf: id => {
      const one = elementOf(doc, id);
      return one?.is === 'note' ? one : undefined;
    },
    changeNote,
    removeNote: (d, id) => {
      removeAll(d, [id]);
    },
    sized: (width, height) => sized('note', width, height),
    locked,
    no: 'The canvas cannot be changed.',
    plane,
    menu: (entries, x, y) => {
      host.shell.menu(entries, x, y);
    },
    shows: (note): Partial<StickyView> => {
      const data = { item: note.id, el: note.id, move: note.id, node: note.id };
      const one = elementOf(doc, note.id);
      if (one?.is !== 'note' || !one.of) {
        return { data };
      }
      const { item: of, text, fixed } = markdownOf(one.of);
      return {
        data,
        text: text ?? '',
        coming: text === undefined,
        fileLocked: fixed,
        head: {
          shows: of ? ItemIcon({ host, item: of }) : h('i', null),
          title: of ? `${of.name}: its text is its own file` : 'The document is not in the project any more',
          name: of?.name ?? 'Missing document',
        },
      };
    },
    write: (id, text) => {
      const one = elementOf(doc, id);
      if (one?.is !== 'note' || !one.of) {
        return false;
      }
      const { item: of, text: from } = markdownOf(one.of);
      if (of) {
        void host.shell.editSeveral(() => [{ item: of, doc: text, from }], `Edit ${of.name}`);
      }
      return true;
    },
    drags: (id, event) => {
      startOn(id)(event);
    },
  });
  /* the menu of a note is that of every element, which the surface opens */
  const notes = {
    ...sticky,
    menuOf: () => undefined,
  };

  /* what can be done on the canvas beside its elements, at a place of the document */
  const everything = (place: Point): MenuEntry[] => [
    {
      label: 'Add Note',
      icon: 'note',
      disabled: no,
      action: () => {
        run(d => addNote(d, place, { author: host.shell.me() }));
      },
    },
    ...offered(),
  ];
  /* what can be done to an element or an arrow, for its context menu; to several that are selected, Delete */
  const actions = (id: string): MenuEntry[] => {
    if (selecting.ids.length > 1 && selecting.on(id)) {
      const all = selecting.ids;
      return [
        {
          label: `Delete ${all.length} Selected`,
          shortcut: KEYS.remove,
          icon: 'trash',
          disabled: no,
          action: () => {
            run(d => {
              removeAll(d, all);
              return '';
            });
          },
        },
        ...offered(),
      ];
    }
    const arrow = relationOf(doc, id);
    const one = elementOf(doc, id);
    if (!arrow && !one) {
      return [];
    }
    const going = one ? attached(doc, id).length : 0;
    const relabels: MenuEntry = {
      label: arrow ? 'Relabel' : 'Rename',
      shortcut: KEYS.rename,
      disabled: no,
      action: () => {
        rename(id);
      },
    };
    const file = one?.is === 'type' ? fileOf(host, item, one) : undefined;
    const shows = one?.is === 'note' ? documentOf(host, one.of) : undefined;
    return [
      ...(one?.is === 'type'
        ? [
            {
              label: `Open ${language.name} File`,
              shortcut: KEYS.open,
              icon: 'code',
              disabled: file ? null : 'The project has no item of its file',
              action: () => {
                if (file) {
                  host.shell.openDoc(file);
                }
              },
            } satisfies MenuEntry,
          ]
        : one?.is === 'note'
          ? [
              /* a note's own entries but its Delete, which this menu has for every element */
              ...sticky.entries(id).slice(0, 1),
              ...(shows
                ? [
                    {
                      label: 'Open Document',
                      icon: 'doc',
                      action: () => {
                        host.shell.openDoc(shows);
                      },
                    } satisfies MenuEntry,
                  ]
                : []),
            ]
          : [relabels]),
      ...(arrow
        ? [
            {
              label: 'Turn Round',
              icon: 'relation',
              disabled: no,
              action: () => {
                run(d => {
                  turn(d, id);
                  return id;
                });
              },
            } satisfies MenuEntry,
          ]
        : [host.links.entry(item, id, no)]),
      '-',
      {
        label: 'Delete',
        sub: going ? `With the ${going === 1 ? 'relation' : `${going} relations`} attached to it` : undefined,
        shortcut: KEYS.remove,
        icon: 'trash',
        disabled: no,
        action: () => {
          run(d => {
            removeAll(d, [id]);
            return '';
          });
        },
      },
      ...offered(),
    ];
  };
  const labelTyped = (id: string, text: string): void => {
    renamingNow.current = null;
    rename(null);
    const one = elementOf(doc, id);
    const was = one?.is === 'figure' ? one.label : (relationOf(doc, id)?.label ?? '');
    if (!locked && text.trim() !== was) {
      void change(d => {
        relabel(d, id, text);
      });
    }
  };
  const keys = canvasKeys({ selecting, actions, renaming, ways: WAYS, locked, choose });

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
  /* leads an end of the selected arrow elsewhere */
  const pressEnd = (event: PointerEvent, id: string): void => {
    const arrow = relationOf(doc, id);
    const which = (event.target as Element).closest<HTMLElement>('[data-end]')?.dataset.end;
    if (!arrow || (which !== 'from' && which !== 'to')) {
      return;
    }
    const stays: End =
      which === 'from'
        ? { id: arrow.to, ...(arrow.toAnchor ? { anchor: arrow.toAnchor } : {}) }
        : { id: arrow.from, ...(arrow.fromAnchor ? { anchor: arrow.fromAnchor } : {}) };
    lead(
      event,
      stays,
      to => {
        run(d => {
          reconnect(d, id, which, to);
          return id;
        });
      },
      { turned: which === 'from', of: id },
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
  /* a drag of the corner of an element resizes it, drawn as it goes */
  const resize = (event: PointerEvent, id: string): void => {
    const room = plane.current;
    const one = elementOf(doc, id);
    if (!room || !one || locked || event.button) {
      return;
    }
    take(event);
    event.stopPropagation();
    event.preventDefault();
    const from = onPlane(room, { x: event.clientX, y: event.clientY });
    let size: { width: number; height: number } | undefined;
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy, now) => {
        if (!size && still(dx, dy)) {
          return;
        }
        const at = onPlane(room, { x: now.clientX, y: now.clientY });
        size = sized(one.is, one.width + at.x - from.x, one.height + at.y - from.y);
        if (live.doc) {
          const draft = structuredClone(live.doc) as Doc;
          resizeElement(draft, id, size.width, size.height);
          live.show(draft);
        }
      },
      up: () => {
        const to = size;
        if (!to) {
          return;
        }
        void change(d => {
          resizeElement(d, id, to.width, to.height);
        }, id).finally(() => {
          live.show(null);
        });
      },
      cancel: () => {
        live.show(null);
      },
    });
  };
  /* a double click opens the file of a type, and types in the label of a figure or an arrow */
  const open = (id: string): void => {
    const one = elementOf(doc, id);
    if (one?.is === 'type') {
      const file = fileOf(host, item, one);
      if (file) {
        host.shell.openDoc(file);
      }
    } else if (!locked) {
      rename(id);
    }
  };
  /* the box of what another marked, where it shows */
  const boxOf = (id: string): Box | undefined => {
    const box = boxes.get(id);
    if (box) {
      return box;
    }
    const curve = curves.get(id);
    return (
      curve && {
        x: Math.min(curve.start.x, curve.end.x),
        y: Math.min(curve.start.y, curve.end.y) - 6,
        width: Math.abs(curve.end.x - curve.start.x),
        height: Math.abs(curve.end.y - curve.start.y) + 12,
      }
    );
  };
  return {
    language,
    host,
    item,
    doc,
    types,
    locked,
    up,
    pick,
    plane,
    shared,
    together,
    looked,
    held,
    relating,
    band,
    selecting,
    renaming,
    renamingNow,
    rename,
    labelTyped,
    keys,
    laid,
    placeOf,
    findingOf,
    everything,
    actions,
    connect,
    pressEnd,
    startOn,
    resize,
    open,
    notes,
    boxOf,
  };
}

/* The editor of a text on a page. */
import {
  type Adding,
  type Change,
  type Sheets,
  type Shown,
  type Tool,
  choice,
  onPlane,
  perView,
  removes,
  reveal,
} from '../../../tool/parts';
import { type VNode, h } from 'preact';
import type {
  Choice,
  DeepReadonly,
  Edits,
  Falsy,
  HeldEntry,
  Item,
  PropGroup,
  PropSheet,
  ToolboxGroup,
} from '../../types';
import { followMarks, namedBy, placed, unlessGone } from './followed';
import { withNotes } from '../../../tool/kit/notes/noted-editor';
import type { NotesIn } from '../../../../../platform/notes/notes';
import { documentsOf } from './documents';
import { SELECT, idsOf, pickedOf } from '../../../tool/kit/controls/select/held-select';
import type { ToolHost } from '../../../../contract/host-shell';
import type { Followed } from '../../../../contract/contract';
import { byId, everyItem, lockedWhy, unwritable } from '../../model';
import { openedProject } from '../../storage';
import { higher, ledThere, ledTo, openNow, shownAs, unread, unreadable, waiting } from '../tool-parts';
import { state, toolChanged } from '../../state';
import { inspect, uninspect } from '../../open';
import { takesEdits } from '../../edits';
import { $maybe, draw } from '../../../dom';
import { nonEmpty, nth, present } from '../../../../../platform/present';
import { toolboxPart } from '../../window/given-parts';

/* A tool that shows a document and changes it. An element that is clicked is marked and shows in the Properties, as
   sheet says of it, with the fields that change it; an element that names another item of the project leads to that
   item. offers is what the Toolbox adds to the tool, and add puts an entry into the document and says which element
   that is. The document of an item nothing was written of yet is empty(). A tool with ways offers them in the Toolbox
   (Select, Relation) and is told which is chosen. A tool with a selection has several elements selected at once
   (select.ts), kept in picked separated by a space: it says what all of them are (all) and how they are taken away
   (remove), which the Edit menu's Select All and Delete do, and the Properties show what several selected have in
   common, and that they can be removed. A tool that names its elements by their place in the document says where they
   went when it changed (follow): what is marked and what is being named stay the elements they were, and a change is
   made of the elements the tool was drawn with, whoever changed the document since. */
export function editor<T>(given: {
  View: (shown: Shown<T>) => VNode;
  sheet: (doc: DeepReadonly<T>, element: string, sheets: Sheets<T>) => PropSheet | null;
  empty: () => T;
  /* where the elements went when the document changed, for a tool that names them by their place in it */
  follow?: Followed<T>;
  asks?: boolean;
  /* the document is the text of the file, as NATO Vector Graphics data is (KINDS' text): the tool reads and changes it
     as { text }, and a change is written as the text it made, merged with what reached the file meanwhile */
  text?: boolean;
  /* its documents keep free notes, as their member notes or in the text a document is (portal/tool/kit/notes) */
  notes?: true | NotesIn<string>;
  /* the way a document shows in that has its notes, where the tool shows it in several */
  notesIn?: string;
  onto?: string;
  /* what the Toolbox adds: the same groups for every item, or the groups of an item as they are now (as the symbols of
     the symbol set its settings say, which come once they are loaded) */
  offers?: readonly ToolboxGroup[] | ((item: Item) => readonly ToolboxGroup[]);
  /* what the field of the Toolbox that searches what it adds says it searches; no field without it */
  search?: string;
  add?: (doc: T, adding: Adding) => string;
  /* it shows where an entry of the Toolbox that is dragged over it would go (Shown.over) */
  shadows?: boolean;
  ways?: readonly ToolboxGroup[];
  selection?: {
    /* whether it is for what is selected; where it is not, the tool shows and removes that itself. Without this it is */
    takes?: (elements: readonly string[]) => boolean;
    all: (doc: DeepReadonly<T>, item: Item) => string[];
    remove: (doc: T, elements: readonly string[]) => void;
    /* the groups the Properties show for several selected at once beside their removal, as what they have in common */
    several?: (
      doc: DeepReadonly<T>,
      elements: readonly string[],
      sheets: Sheets<T>,
    ) => ReadonlyArray<PropGroup | Falsy>;
  };
}): Tool {
  const tool = given.notes
    ? withNotes<T, typeof given>(given, given.notes, item => !given.notesIn || shownAs(item) === given.notesIn)
    : given;
  /* What each view of the tool remembers (etalii.adp spec 110, FR-033): the item it shows, the element of it that was
     clicked, the sheet the Properties were given for it, the way to work that is chosen, of the tool's ways, and the
     host it was drawn with. */
  const views = perView(() => ({
    shows: '',
    /* what is picked, shown and named, and the document those are places of (Marks) */
    picked: '',
    shown: null as PropSheet | null,
    shownOf: '',
    renaming: '',
    of: null as unknown,
    way: tool.ways?.[0]?.entries[0]?.id ?? SELECT,
    host: undefined as ToolHost | undefined,
    /* the entry of the Toolbox that is held over it, for a tool that shows where it would go */
    over: null as HeldEntry | null,
  }));
  const named = (link: string | undefined): Item | undefined => (link ? byId(link) : undefined);
  const { docOf, follow, changed } = documentsOf<T>(tool);
  type Doc = DeepReadonly<T>;
  /* what a view marked is of the document as it is now */
  const followed = (view: ReturnType<typeof views>, item: Item): void => {
    followMarks<T>(view, docOf(item), follow);
  };
  /* the elements that are selected, of those the document still has */
  const selectedIn = (now: DeepReadonly<T>, item: Item, area: HTMLElement): string[] =>
    idsOf(views(area).picked).filter(element => tool.sheet(now, element, sheets(area, item)));
  /* the sheet of several elements selected at once: how many, and that they can be removed */
  const several = (elements: readonly string[], area: HTMLElement, item: Item): PropSheet => {
    const given = sheets(area, item);
    const { locked, change: changes } = given;
    const now = docOf(item);
    return {
      icon: 'cursor',
      title: `${elements.length} selected`,
      subtitle: 'Selection',
      groups: [
        ...(now && tool.selection?.several ? tool.selection.several(now, elements, given) : []),
        removes(
          `the ${elements.length} selected`,
          () => void changes((doc, named) => tool.selection?.remove(doc, named.all(elements)), ''),
          locked,
        ),
      ],
    };
  };
  /* shows the marked element in the Properties as it is now; one that is gone is no longer marked */
  const inspectPicked = (area: HTMLElement, item: Item): void => {
    const view = views(area);
    const read = (): PropSheet | null => {
      followed(view, item);
      const now = docOf(item);
      if (!view.picked || !now) {
        return null;
      }
      if (tool.selection && (tool.selection.takes?.(idsOf(view.picked)) ?? true)) {
        const elements = selectedIn(now, item, area);
        if (elements.length > 1) {
          return several(elements, area, item);
        }
        return elements.length ? tool.sheet(now, nth(elements, 0), sheets(area, item)) : null;
      }
      return tool.sheet(now, view.picked, sheets(area, item));
    };
    const was = view.shown;
    const now = read();
    /* the same element still picked after a change keeps its sheet, so that the Properties keep their rows, where
       they were scrolled to and what has the focus, rather than make them new (and jump to their top) for each value
       entered (Peter, 2026-12-15); what they show is read again all the same (again) */
    const kept = !!(now && was && view.shownOf === view.picked && state.inspected === was);
    view.shown = kept ? was : now;
    view.shownOf = view.picked;
    /* the Properties read the sheet again when they are drawn again, for as long as it is this element they show */
    if (view.shown) {
      inspect(view.shown, () => (view.shows === item.id ? read() : null), true, kept);
    } else {
      view.picked = '';
      uninspect(was);
    }
  };
  /* what changes the document an element was drawn with */
  const change =
    (area: HTMLElement, item: Item, drawn: Doc | null | undefined): Change<T> =>
    (by, pick, name) => {
      let made: Doc | null | undefined;
      let marks = typeof pick === 'string' ? pick : undefined;
      return changed(item, drawn, (doc, at) => {
        marks = marks && pickedOf(idsOf(marks).flatMap(element => at(element) ?? []));
        by(doc, namedBy(at));
        made = doc as DeepReadonly<T>;
      }).then(() => {
        const view = views(area);
        if (view.shows !== item.id) {
          return;
        }
        followed(view, item);
        const to = typeof pick === 'function' ? pick() : marks;
        if (to !== undefined) {
          view.picked = placed(to, made, docOf(item), follow);
        }
        inspectPicked(area, item);
        paint(area, item);
        if (to && view.picked) {
          reveal(area, `[data-el="${view.picked}"]`);
        }
        if (name && view.picked) {
          view.renaming = view.picked;
          paint(area, item);
        }
      }, unlessGone);
    };
  const sheets = (area: HTMLElement, item: Item): Sheets<T> => ({
    host: present(views(area).host, 'the host a view is drawn with'),
    item,
    named,
    change: change(area, item, docOf(item)),
    locked: !!lockedWhy(item) || !!unwritable(item),
  });
  const paint = (area: HTMLElement, item: Item): void => {
    const view = views(area);
    const doc = docOf(item);
    if (doc === undefined) {
      waiting(area, item);
      return;
    }
    /* a file its tool cannot read is not shown as a document nothing was written of, nor drawn from what it holds */
    if (unread(item, tool.text ? openedProject().content.doc<unknown>(item) : doc)) {
      unreadable(area, item);
      return;
    }
    followed(view, item);
    const locked = !!lockedWhy(item) || !!unwritable(item);
    if (tool.selection) {
      takesEdits(() => editsOf(area, item));
    }
    draw(
      area,
      h(tool.View, {
        key: item.id,
        host: present(view.host, 'the host a view is drawn with'),
        item,
        doc,
        shows: shownAs(item),
        way: tool.ways && !locked ? view.way : SELECT,
        choose: choose(area, item),
        picked: view.picked,
        named,
        open: openNow,
        locked: !!lockedWhy(item) || !!unwritable(item),
        change: change(area, item, doc),
        up: higher(item),
        over: view.over,
        pick: element => {
          followed(view, item);
          view.picked = placed(element, doc, docOf(item), follow);
          inspectPicked(area, item);
          paint(area, item);
        },
        renaming: () => (view.shows === item.id && view.renaming) || null,
        rename: element => {
          followed(view, item);
          view.renaming = element ? placed(element, doc, docOf(item), follow) : '';
        },
      }),
    );
  };
  /* another way to work is chosen: the Toolbox and the tool show it */
  const choose =
    (area: HTMLElement, item?: Item) =>
    (to: string): void => {
      const view = views(area);
      const offered = typeof tool.offers === 'function' ? (item ? tool.offers(item) : []) : tool.offers;
      /* a way of the tool, or an entry it offers that is drawn on what it shows (ToolboxEntry.draws) */
      const known =
        tool.ways?.some(group => group.entries.some(entry => entry.id === to)) ||
        offered?.some(group => group.entries.some(entry => entry.id === to && entry.draws));
      if (to === view.way || !known) {
        return;
      }
      view.way = to;
      toolChanged();
    };
  /* What the Edit menu does to what is selected: Select All selects every element, and Delete takes the selected ones
     away, as one command. */
  const editsOf = (area: HTMLElement, item: Item): Edits => {
    const why = nonEmpty(lockedWhy(item)) ?? nonEmpty(unwritable(item)) ?? '';
    followed(views(area), item);
    const now = docOf(item);
    const selected = now ? selectedIn(now, item, area) : [];
    const elements = (tool.selection?.takes?.(selected) ?? true) ? selected : [];
    const select = (to: readonly string[]): void => {
      followed(views(area), item);
      views(area).picked = placed(pickedOf(to), now, docOf(item), follow);
      inspectPicked(area, item);
      paint(area, item);
    };
    return {
      selectAll:
        now && tool.selection?.all(now, item).length
          ? () => {
              select(present(tool.selection, 'tool.selection').all(now, item));
            }
          : 'Nothing to select',
      remove:
        why ||
        (elements.length
          ? () => void change(area, item, now)((doc, named) => tool.selection?.remove(doc, named.all(elements)), '')
          : 'Nothing is selected'),
    };
  };
  /* what the Toolbox offers for the tool: what it adds, and its ways where it can be changed */
  const offer = (area: HTMLElement, item: Item): void => {
    if (!(tool.offers && tool.add) && !tool.ways) {
      return;
    }
    const add = tool.add;
    const view = views(area);
    const locked = !!lockedWhy(item) || !!unwritable(item);
    toolboxPart().offers(
      item,
      tool.onto ?? 'the diagram',
      (typeof tool.offers === 'function' ? tool.offers(item) : tool.offers) ?? [],
      (entry, dropped) => {
        if (!add) {
          return undefined;
        }
        const plane = $maybe('.dg', area);
        const at = dropped && plane ? onPlane(plane, dropped) : undefined;
        followed(view, item);
        const { picked } = view;
        let made = '';
        return change(
          area,
          item,
          docOf(item),
        )(
          doc => {
            made = add(doc, { entry, at, dropped, picked, item });
          },
          () => made,
        );
      },
      undefined,
      tool.ways && !locked ? { groups: tool.ways, chosen: view.way, choose: choose(area, item) } : undefined,
      tool.search,
      tool.shadows
        ? held => {
            if (view.shows === item.id && (held || view.over)) {
              view.over = held;
              paint(area, item);
            }
          }
        : undefined,
    );
  };
  return (area, item, host) => {
    const view = views(area);
    view.host = host;
    /* the same item drawn again keeps its marked element for as long as the Properties show it */
    if (view.shows !== item.id || !view.shown || state.inspected !== view.shown) {
      view.picked = '';
      view.shown = null;
    }
    if (view.shows !== item.id) {
      view.renaming = '';
      view.of = null;
      view.over = null;
    }
    view.shows = item.id;
    /* what led here names an element: it is marked once the document is there to show it in */
    const to = ledTo(item.id);
    if (to !== undefined && docOf(item) != null) {
      ledThere(item.id);
      followed(view, item);
      view.picked = to;
      inspectPicked(area, item);
    }
    offer(area, item);
    paint(area, item);
  };
}

/* The rows that say where an element leads, and change it: any item of the project but the one the element is in. */
export function leads<T>(
  link: string | undefined,
  sheets: Sheets<T>,
  set: (doc: T, link: string | undefined) => void,
): PropGroup {
  const items = everyItem().filter(other => other !== sheets.item && !!other.parent);
  return [
    'Link',
    [
      [
        'Leads to',
        choice(
          sheets.named(link)?.id ?? '',
          [['', 'Nothing'], ...items.map((other): Choice => [other.id, other.name])],
          value =>
            void sheets.change(doc => {
              set(doc, value || undefined);
            }),
          sheets.locked,
        ),
      ],
    ],
  ];
}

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
import type { Choice, DeepReadonly, Edits, Falsy, Item, PropGroup, PropSheet, ToolboxGroup } from '../../types';
import { followMarks, meantFor, placed } from './followed';
import { SELECT, idsOf, pickedOf } from '../../../tool/shared/select/held-select';
import type { ToolHost } from '../../../../contract/host-shell';
import type { Followed } from '../../../../contract/contract';
import { byId, everyItem, lockedWhy, unwritable } from '../../model';
import { openedProject } from '../../storage';
import { edit, editSeveral, higher, led, openNow, shownAs, unread, unreadable, waiting } from '../shared';
import { state, toolChanged } from '../../state';
import { inspect, uninspect } from '../../open';
import { takesEdits } from '../../edits';
import { $maybe, draw } from '../../../dom';
import { present, nonEmpty } from '../../../../../platform/present';
import { toolboxPart } from '../../given-parts';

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
export function editor<T>(tool: {
  View: (shown: Shown<T>) => VNode;
  sheet: (doc: DeepReadonly<T>, element: string, sheets: Sheets<T>) => PropSheet | null;
  empty: () => T;
  /* where the elements went when the document changed, for a tool that names them by their place in it */
  follow?: Followed<T>;
  /* the document is the text of the file, as NATO Vector Graphics data is (KINDS' text): the tool reads and changes it
     as { text }, and a change is written as the text it made, merged with what reached the file meanwhile */
  text?: boolean;
  onto?: string;
  /* what the Toolbox adds: the same groups for every item, or the groups of an item as they are now (as the symbols of
     the symbol set its settings say, which come once they are loaded) */
  offers?: readonly ToolboxGroup[] | ((item: Item) => readonly ToolboxGroup[]);
  /* what the field of the Toolbox that searches what it adds says it searches; no field without it */
  search?: string;
  add?: (doc: T, adding: Adding) => string;
  ways?: readonly ToolboxGroup[];
  selection?: {
    all: (doc: DeepReadonly<T>) => string[];
    remove: (doc: T, elements: readonly string[]) => void;
    /* the groups the Properties show for several selected at once beside their removal, as what they have in common */
    several?: (
      doc: DeepReadonly<T>,
      elements: readonly string[],
      sheets: Sheets<T>,
    ) => ReadonlyArray<PropGroup | Falsy>;
  };
}): Tool {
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
  }));
  const named = (link: string | undefined): Item | undefined => (link ? byId(link) : undefined);
  /* the document of an item as the tool reads it: a text as { text }, the same object for as long as the text is */
  const boxed = new Map<string, { text: string; box: T }>();
  const docOf = (item: Item): DeepReadonly<T> | null | undefined => {
    if (!tool.text) {
      return openedProject().content.doc<T>(item);
    }
    const text = openedProject().content.doc<unknown>(item);
    if (text === undefined || text === null) {
      return text;
    }
    const said = typeof text === 'string' ? text : '';
    let kept = boxed.get(item.id);
    if (kept?.text !== said) {
      const box: object = { text: said };
      kept = { text: said, box: box as T };
      boxed.set(item.id, kept);
    }
    return kept.box as DeepReadonly<T>;
  };
  type Doc = DeepReadonly<T>;
  /* what a view marked is of the document as it is now */
  const followed = (view: ReturnType<typeof views>, item: Item): void => {
    followMarks<T>(view, docOf(item), tool.follow);
  };
  /* Changes the document, as a change meant for the one the tool was drawn with: a text as the text the tool made of
     it, merged with what reached it since. */
  const changed = (item: Item, drawn: Doc | null | undefined, by: (doc: T) => void): Promise<unknown> => {
    const earlier = meantFor(drawn, tool.follow);
    if (!tool.text) {
      return edit(item, tool.empty(), by, item, earlier);
    }
    return editSeveral(() => {
      const now = docOf(item);
      const was = now ? (earlier(now) as { text: string } | undefined) : undefined;
      const from = was ? was.text : openedProject().content.doc<unknown>(item);
      const before = typeof from === 'string' ? from : (tool.empty() as { text: string }).text;
      const box = { text: before };
      by(box as T);
      return box.text === before ? undefined : [{ item, doc: box.text, from: before }];
    }, 'Change');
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
          () => void changes(doc => tool.selection?.remove(doc, elements), ''),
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
      if (tool.selection) {
        const elements = selectedIn(now, item, area);
        if (elements.length > 1) {
          return several(elements, area, item);
        }
        return elements.length ? tool.sheet(now, elements[0], sheets(area, item)) : null;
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
      return changed(item, drawn, doc => {
        by(doc);
        made = doc as DeepReadonly<T>;
      }).then(() => {
        const view = views(area);
        if (view.shows !== item.id) {
          return;
        }
        followed(view, item);
        const to = typeof pick === 'function' ? pick() : pick;
        if (to !== undefined) {
          view.picked = placed(to, made, docOf(item), tool.follow);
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
      });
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
        pick: element => {
          followed(view, item);
          view.picked = placed(element, doc, docOf(item), tool.follow);
          inspectPicked(area, item);
          paint(area, item);
        },
        renaming: () => (view.shows === item.id && view.renaming) || null,
        rename: element => {
          followed(view, item);
          view.renaming = element ? placed(element, doc, docOf(item), tool.follow) : '';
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
    const elements = now ? selectedIn(now, item, area) : [];
    const select = (to: readonly string[]): void => {
      followed(views(area), item);
      views(area).picked = placed(pickedOf(to), now, docOf(item), tool.follow);
      inspectPicked(area, item);
      paint(area, item);
    };
    return {
      selectAll:
        now && tool.selection?.all(now).length
          ? () => {
              select(present(tool.selection, 'tool.selection').all(now));
            }
          : 'Nothing to select',
      remove:
        why ||
        (elements.length
          ? () => void change(area, item, now)(doc => tool.selection?.remove(doc, elements), '')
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
    }
    view.shows = item.id;
    /* what led here names an element: it is marked once the document is there to show it in */
    const to = led.get(item.id);
    if (to !== undefined && docOf(item) != null) {
      led.delete(item.id);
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

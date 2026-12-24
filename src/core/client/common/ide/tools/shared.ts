/* What the tools of the document area share: how a tool draws, the curves of a diagram, how a tool shows what was added
   to it, how a tool changes a document, and the tool that shows a document with what the Properties, the Toolbox and
   the pointer change of it. */
import { h, type VNode } from 'preact';
import { sharing } from '../sharing';
import { $maybe, draw } from '../../dom';
import { KINDS } from '../kinds';
import { byId, everyItem, lockedWhy, unwritable } from '../model';
import { inspect, openDoc, uninspect } from '../open';
import { pagePortal } from '../portal';
import { state, toolChanged } from '../state';
import { mergedText } from '../../../../storage';
import { SETTINGS_FILE } from '../../../../storage/rules';
import { act, inTurn, openedProject } from '../storage';
import { takesEdits } from '../edits';
import { toolboxPart } from '../given-parts';
import { idsOf, pickedOf, SELECT } from '../../tool/shared/select';
import type { Choice, DeepReadonly, DocMode, Edits, Falsy, Item, PropGroup, PropSheet, ToolboxGroup } from '../types';
import { Unread, Waiting } from '../../tool/shared/shared.tsx';
import {
  choice,
  onPlane,
  removes,
  perView,
  reveal,
  type Adding,
  type Change,
  type Sheets,
  type Shown,
  type Tool,
} from '../../tool/parts';
import type { ToolHost } from '../../tool/contract';
import { present } from '../../../../platform/present';

/* the parts that hold nothing of the window are in src/core/client/common/tool/parts.ts, and the page has them from here too */
export {
  added,
  choice,
  curve,
  curveLeft,
  drag,
  isMonth,
  monthName,
  monthOf,
  monthText,
  onPlane,
  removes,
  reveal,
  typed,
  widthOf,
  zoomOf,
  type Adding,
  type Change,
  type KeptView,
  type Sheets,
  type Shown,
  type Tool,
} from '../../tool/parts';

/* what the page itself draws an item with in the document area (its contents, its text, a difference, a merge),
   which is no tool and is given no host */
export type PageTool = (area: HTMLElement, item: Item) => void;

/* what a tool shows while the document of its item is on its way */
export const waiting = (area: HTMLElement, item: Item): void => {
  draw(area, h(Waiting, { key: item.id }));
};
/* draws that the file of an item cannot be read by its tool, in the place of the tool */
export const unreadable = (area: HTMLElement, item: Item): void => {
  draw(area, h(Unread, { key: item.id }));
};

/* What leads a level higher from the tool of an item: the canvas of the level the item is in, as it is by then. The
   root has nothing higher. */
export const higher = (item: Item): (() => void) | undefined =>
  item.parent
    ? () => {
        const parent = byId(item.id)?.parent;
        if (parent) {
          openDoc(parent, 'canvas');
        }
      }
    : undefined;
/* the element of an item that is marked when the item shows next: what led to the item names it, as a cell that
   holds a row of another table names that row */
const led = new Map<string, string>();
/* opens an item as it is now, with an element of it marked where one is named; one that is gone meanwhile is not
   opened */
export const openNow = (item: Item, element?: string): void => {
  const now = byId(item.id);
  if (!now) {
    return;
  }
  if (element !== undefined) {
    led.set(now.id, element);
  }
  openDoc(now);
};

/* A tool changes the document of an item: change gets a copy of the document as it is now and changes it, and the copy
   is written. holder is the item that holds the document when that is not the item itself, as a model holds what its
   entity types are. The Explorer and the Properties show the item as changed afterwards. The edits have their turn one
   after the other, with what takes a change back among them, so that each starts from what the one before it left:
   where that is a real file, which is read again after it was told to have changed, the edit waits until it was. */
export function edit<T>(item: Item, empty: T, change: (doc: T) => void, holder: Item = item): Promise<unknown> {
  return inTurn(async () => {
    await openedProject().content.settled(holder);
    const doc = structuredClone(openedProject().content.doc<T>(holder) ?? empty) as T;
    change(doc);
    /* a document shared with others is changed by its collaboration, as a step of the host's (spec 102) */
    if (holder === item && (await sharing().changed(item, doc, 'Change'))) {
      toolChanged({ view: false, sheet: true });
      return;
    }
    await act(openedProject().content.write(holder, doc, holder === item ? undefined : item));
    toolChanged({ view: false, sheet: true });
  });
}

/* A tool changes the documents of several items as one command, which one Undo takes back in all of them (spec 098,
   research R9). made answers each item with its document as it is to be written, worked out when the edits before
   it are done, or nothing where there is nothing to write by then. label is what the history calls the command.
   Answers whether it was written. */
export function editSeveral(
  made: () => ReadonlyArray<{ item: Item; doc: unknown; from?: unknown }> | undefined,
  label: string,
): Promise<boolean> {
  return inTurn(async () => {
    await openedProject().content.settled();
    const asked = made();
    if (!asked) {
      return false;
    }
    /* one document that is shared with others is changed by its collaboration, as a step of the host's (spec 102) */
    if (asked.length === 1 && (await sharing().changed(asked[0].item, asked[0].doc, label, asked[0].from))) {
      toolChanged({ view: false, sheet: true });
      return true;
    }
    /* a text made from what the document no longer is: what changed it since is kept beside it (spec 107) */
    const writes = asked.map(({ item, doc, from }) => {
      const now = openedProject().content.doc(item);
      return typeof doc === 'string' && typeof from === 'string' && typeof now === 'string' && now !== from
        ? { item, doc: mergedText(from, now, doc) }
        : { item, doc };
    });
    const written = await act(openedProject().content.writeSeveral(writes, label));
    toolChanged({ view: false, sheet: true });
    return !!written;
  });
}

/* The way an item shows in, of the row of views of the document area. The row says it and tells it here, so that a
   tool is handed it without knowing the row. */
let way: (item: Item) => DocMode | undefined = () => undefined;
/* The pictures the documents show that are files of the project (spec 107), as blob: addresses, by the item and the
   address in its document: each is read once while the page is open, and none where it is refused. */
const pictures = new WeakMap<object, Map<string, Promise<string | undefined>>>();
/* The picture at an address of an item's document, as a link the page can show, read once for each project. */
export function picture(item: Item, address: string): Promise<string | undefined> {
  let ofProject = pictures.get(openedProject().content);
  if (!ofProject) {
    pictures.set(openedProject().content, (ofProject = new Map()));
  }
  const key = `${item.id}\n${address}`;
  let read = ofProject.get(key);
  if (!read) {
    ofProject.set(
      key,
      (read = openedProject()
        .content.picture(item, address)
        .then(
          ({ bytes, type }) => URL.createObjectURL(new Blob([bytes as BlobPart], { type })),
          () => undefined,
        )),
    );
  }
  return read;
}

/* Sets how an item is shown, which the tools and the IDE read through shownAs. */
export function showsBy(of: (item: Item) => DocMode | undefined): void {
  way = of;
}
export const shownAs = (item: Item): DocMode | undefined => way(item);

/* what a document that was looked at is refused for, looked at once: a document is another whenever it changed */
const refused = new WeakMap<object, boolean>();
/* True where the tool of an item cannot read its file. A real file, which has a version, is read by its tool when it
   holds a document and the tool's own folder refuses nothing of it (client/reads.ts): an empty file is none. In the
   online version a document nothing was written of yet is an empty one, and only a text that is no document is unread; but
   a document that is an .adp of its own is read by the form a real one is read by, and is looked at there too. */
export function unread(item: Item, doc: unknown): boolean {
  const real = !!openedProject().content.state(item)?.version;
  if (doc === null) {
    return real || !!openedProject().content.text(item)?.trim();
  }
  if (!real && !String(KINDS[item.kind].stored).endsWith(SETTINGS_FILE)) {
    return false;
  }
  /* a number or a text is JSON too, and no document of any tool */
  if (typeof doc !== 'object') {
    return !!pagePortal().reads[item.kind]?.(doc);
  }
  let fault = refused.get(doc);
  if (fault === undefined) {
    refused.set(doc, (fault = !!pagePortal().reads[item.kind]?.(doc)));
  }
  return fault;
}
/* A tool that shows a document and changes it. An element that is clicked is marked and shows in the Properties, as
   sheet says of it, with the fields that change it; an element that names another item of the project leads to that
   item. offers is what the Toolbox adds to the tool, and add puts an entry into the document and says which element
   that is. The document of an item nothing was written of yet is empty(). A tool with ways offers them in the Toolbox
   (Select, Relation) and is told which is chosen. A tool with a selection has several elements selected at once
   (select.ts), kept in picked separated by a space: it says what all of them are (all) and how they are taken away
   (remove), which the Edit menu's Select All and Delete do, and the Properties show what several selected have in
   common, and that they can be removed. */
export function editor<T>(tool: {
  View: (shown: Shown<T>) => VNode;
  sheet: (doc: DeepReadonly<T>, element: string, sheets: Sheets<T>) => PropSheet | null;
  empty: () => T;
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
    picked: '',
    shown: null as PropSheet | null,
    /* what was picked when shown was given: while it stays picked, the Properties keep showing the same sheet */
    shownOf: '',
    way: tool.ways?.[0]?.entries[0]?.id ?? SELECT,
    host: null as unknown as ToolHost,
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
      boxed.set(item.id, (kept = { text: said, box: { text: said } as T }));
    }
    return kept.box as DeepReadonly<T>;
  };
  /* changes the document: a text as the text the tool made of it, merged with what reached it since */
  const changed = (item: Item, by: (doc: T) => void): Promise<unknown> => {
    if (!tool.text) {
      return edit(item, tool.empty(), by);
    }
    return editSeveral(() => {
      const from = openedProject().content.doc<unknown>(item);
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
  const change =
    (area: HTMLElement, item: Item): Change<T> =>
    (by, pick) =>
      changed(item, by).then(() => {
        const view = views(area);
        if (view.shows !== item.id) {
          return;
        }
        const to = typeof pick === 'function' ? pick() : pick;
        if (to !== undefined) {
          view.picked = to;
        }
        inspectPicked(area, item);
        paint(area, item);
        if (to) {
          reveal(area, `[data-el="${to}"]`);
        }
      });
  const sheets = (area: HTMLElement, item: Item): Sheets<T> => ({
    host: views(area).host,
    item,
    named,
    change: change(area, item),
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
    const locked = !!lockedWhy(item) || !!unwritable(item);
    if (tool.selection) {
      takesEdits(() => editsOf(area, item));
    }
    draw(
      area,
      h(tool.View, {
        key: item.id,
        host: view.host,
        item,
        doc,
        shows: shownAs(item),
        way: tool.ways && !locked ? view.way : SELECT,
        choose: choose(area, item),
        picked: view.picked,
        named,
        open: openNow,
        locked: !!lockedWhy(item) || !!unwritable(item),
        change: change(area, item),
        up: higher(item),
        pick: element => {
          view.picked = element;
          inspectPicked(area, item);
          paint(area, item);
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
    const why = lockedWhy(item) || unwritable(item) || '';
    const now = docOf(item);
    const elements = now ? selectedIn(now, item, area) : [];
    const select = (to: readonly string[]): void => {
      views(area).picked = pickedOf(to);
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
          ? () => void change(area, item)(doc => tool.selection?.remove(doc, elements), '')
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
        let made = '';
        return change(area, item)(
          doc => {
            made = add(doc, { entry, at, dropped, picked: view.picked, item });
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
    view.shows = item.id;
    /* what led here names an element: it is marked once the document is there to show it in */
    const to = led.get(item.id);
    if (to !== undefined && docOf(item) != null) {
      led.delete(item.id);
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

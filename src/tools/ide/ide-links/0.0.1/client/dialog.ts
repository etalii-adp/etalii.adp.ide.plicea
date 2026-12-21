/* The two dialogs of linking (ide-links), alike in how they look and are worked:

   - Link, from the context menu of an item of a diagram: every item of every other document of the project, grouped by
     document with the names of the levels above it, each with the path of names above it in its document and a link
     where it is linked already. A person picks one; where the two are called differently, picks the name the linked
     item takes; and Link links them. The id they share is that of the one that is linked already, or else the one
     picked (the target).
   - Find Potential Duplicates, from Edit › Link: the items that are not linked, grouped by their names, where a name is
     held in two documents or more. A person ticks a few of a group, picks the name where they are called differently,
     and Link links them, the first ticked as the target.

   Both read the items as the documents are now (ContentStore.linkables), are filtered by what is typed, and link
   with one command (ContentStore.link), which Undo takes back. What is refused is said in the Problems, as everything
   that went wrong is.

   An item that is linked has the other documents that hold it under Link in its context menu, each with the levels
   above it, and opens one when it is chosen; where more than seven hold it, a third dialog alike lists them with a
   filter, and Open opens the one picked.

   Unlink, under Link of an item that is linked, lists those documents too, each ticked: Unlink takes the item out of
   its link with the documents that are ticked, which stay linked with each other, and it keeps its link with those
   that are not (ContentStore.unlinkItems). Names stay as they are. */
import { h } from 'preact';
import {
  draw,
  intoView,
  REVEAL,
  type Item,
  type ItemInDocument,
  type LinkableDocument,
  type LinkableItem,
  type MenuEntry,
  type PageReach,
} from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../ide-symbols/0.0.1/client/public';
import { LinkPicker, Mount } from './dialog.tsx';
import type { LinkGroup, LinkRow } from './dialog-shared';
import { elsewhere, LINKS_CHANGED, LISTED, pathOf, SEP, whyNotWith } from './elsewhere';
import { present } from '../../../../../core/platform/present';

let reach: PageReach | undefined;
export const reachOf = (given: PageReach): void => void (reach = given);

/* an item of a document, as the dialog knows it */
interface Found {
  readonly document: LinkableDocument;
  readonly item: LinkableItem;
}
interface Shown {
  /* linking an item, finding duplicates, opening one of the documents a linked item is in, or unlinking it from some */
  readonly mode: 'link' | 'duplicates' | 'open' | 'unlink';
  /* the item Link was opened on */
  readonly source?: { itemId: string; key: string };
  documents?: readonly LinkableDocument[];
  filtered: string;
  /* the items chosen, by their ids in the list, in the order they were chosen */
  chosen: string[];
  name: string;
  element?: HTMLElement;
  /* what Open and Unlink say of the item whose documents they list, and its id, which the document Open opens shows */
  about?: string;
  shows?: string;
}

const rowId = (document: LinkableDocument, item: LinkableItem): string => `${document.itemId}\n${item.key}`;
/* a name as names are compared to find duplicates: what case and spaces make no difference of */
const comparable = (name: string): string => name.trim().replace(/\s+/g, ' ').toLowerCase();
/* the item a row stands for */
const found = (shown: Shown, id: string): Found | undefined => {
  const [itemId, key] = id.split('\n');
  const document = shown.documents?.find(one => one.itemId === itemId);
  const item = document?.items.find(one => one.key === key);
  return document && item ? { document, item } : undefined;
};
const sourceOf = (shown: Shown): Found | undefined =>
  shown.source ? found(shown, `${shown.source.itemId}\n${shown.source.key}`) : undefined;
/* what is said under an item: where it is in its document, and what it is */
const inDocument = (item: LinkableItem): string => [...(item.what ? [item.what] : []), ...item.path].join(SEP);
/* where a document is, as the levels above it name it */
const placeOf = (document: LinkableDocument): string => [...document.path, document.name].join(SEP);
/* whether what is typed is in what an item is called and where it is */
const matches = (shown: Shown, document: LinkableDocument, item: LinkableItem): boolean => {
  const words = shown.filtered.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) {
    return true;
  }
  const said = [item.name, item.what ?? '', ...item.path, document.name, ...document.path].join(' ').toLowerCase();
  return words.every(word => said.includes(word));
};
const iconOf = (document: LinkableDocument) => {
  const kind = reach?.kinds.of[document.kind];
  return kind ? ico(kind.icon, 'c-' + kind.colour) : undefined;
};

/* the groups of Link: every other document, with its items that match */
function documentGroups(shown: Shown): LinkGroup[] {
  const source = sourceOf(shown);
  return (shown.documents ?? []).flatMap(document => {
    if (document.itemId === shown.source?.itemId) {
      return [];
    }
    const rows: LinkRow[] = document.items
      .filter(item => matches(shown, document, item))
      .map(item => {
        const id = rowId(document, item);
        const why = source
          ? whyNotWith(
              shown.documents ?? [],
              { itemId: source.document.itemId, item: source.item },
              { itemId: document.itemId, item },
            )
          : undefined;
        return {
          id,
          name: item.name,
          under: inDocument(item),
          linked: item.uses > 1,
          chosen: shown.chosen.includes(id),
          ...(why ? { why } : {}),
        };
      });
    return rows.length
      ? [{ id: document.itemId, title: document.name, beside: document.path.join(SEP), icon: iconOf(document), rows }]
      : [];
  });
}
/* the groups of Find Potential Duplicates: the items that are not linked, by their names, where two documents or more
   hold a name */
function nameGroups(shown: Shown): LinkGroup[] {
  const byName = new Map<string, Found[]>();
  for (const document of shown.documents ?? []) {
    for (const item of document.items) {
      if (item.uses <= 1 && item.name.trim()) {
        const name = comparable(item.name);
        byName.set(name, [...(byName.get(name) ?? []), { document, item }]);
      }
    }
  }
  return [...byName.entries()]
    .filter(([, all]) => new Set(all.map(one => one.document.itemId)).size > 1)
    .sort(([one], [other]) => one.localeCompare(other))
    .flatMap(([name, all]) => {
      const rows: LinkRow[] = all
        .filter(one => matches(shown, one.document, one.item))
        .map(({ document, item }) => ({
          id: rowId(document, item),
          name: item.name,
          under: [placeOf(document), ...(inDocument(item) ? [inDocument(item)] : [])].join(SEP),
          linked: false,
          chosen: shown.chosen.includes(rowId(document, item)),
        }));
      return rows.length ? [{ id: name, title: all[0].item.name, beside: `${all.length} items`, rows }] : [];
    });
}

/* the documents of Open, as one group of rows */
function placeGroups(shown: Shown): LinkGroup[] {
  const words = shown.filtered.toLowerCase().split(/\s+/).filter(Boolean);
  const rows: LinkRow[] = (shown.documents ?? [])
    .filter(document => {
      const said = [document.name, ...document.path].join(' ').toLowerCase();
      return words.every(word => said.includes(word));
    })
    .map(document => ({
      id: document.itemId,
      name: document.name,
      under: placeIn(document),
      linked: false,
      chosen: shown.chosen.includes(document.itemId),
    }));
  return rows.length ? [{ id: 'documents', title: 'Documents', beside: `${rows.length}`, rows }] : [];
}

/* the items that would be linked, the source first where there is one */
const linkedOf = (shown: Shown): Found[] => [
  ...(shown.mode === 'link' ? (sourceOf(shown) ? [present(sourceOf(shown), 'sourceOf(shown)')] : []) : []),
  ...shown.chosen.flatMap(id => found(shown, id) ?? []),
];
/* the names the linked item can take: those of the items, each once */
const namesOf = (shown: Shown): string[] => [...new Set(linkedOf(shown).map(one => one.item.name))];
/* why what is chosen cannot be linked now; nothing where it can */
function whyNot(shown: Shown): string {
  if (!shown.documents || shown.mode === 'open') {
    return '';
  }
  if (shown.mode === 'unlink') {
    return shown.chosen.length ? '' : 'Tick the documents to unlink it from.';
  }
  if (shown.mode === 'link' && !sourceOf(shown)) {
    return 'The item is not in what the project holds now. Save its document and open Link again.';
  }
  const all = linkedOf(shown);
  const documents = all.map(one => one.document.itemId);
  const twice = all.find((one, at) => documents.indexOf(one.document.itemId) !== at);
  if (twice) {
    return `Two items of ${twice.document.name} cannot be linked: they are in one document.`;
  }
  if (all.filter(one => one.item.key === '@').length > 1) {
    return 'Two documents cannot be linked with each other.';
  }
  return '';
}
const ready = (shown: Shown): boolean =>
  shown.mode === 'open'
    ? shown.chosen.length === 1
    : shown.mode === 'unlink'
      ? shown.chosen.length > 0
      : !!shown.documents && linkedOf(shown).length > 1 && !whyNot(shown);
/* whether the dialog lists documents rather than items */
const listsDocuments = (shown: Shown): boolean => shown.mode === 'open' || shown.mode === 'unlink';

function drawn(shown: Shown): void {
  const element = shown.element;
  if (!element) {
    return;
  }
  const names = listsDocuments(shown) ? [] : namesOf(shown);
  if (!names.includes(shown.name)) {
    shown.name = names[0] ?? '';
  }
  const source = sourceOf(shown);
  draw(
    element,
    h(LinkPicker, {
      about: listsDocuments(shown)
        ? (shown.about ?? '')
        : shown.mode === 'link'
          ? `Link ${source ? `"${source.item.name}"` : 'the item'} with an item of another document. Both keep the same id from then on, and a change of its name is made in both.`
          : 'Items of several documents that have the same name and are not linked yet. Tick those that are the same, and link them.',
      filtered: shown.filtered,
      placeholder: listsDocuments(shown) ? 'Filter documents' : 'Filter items',
      reading: !shown.documents,
      empty: listsDocuments(shown)
        ? 'No document is called so.'
        : shown.mode === 'link'
          ? 'No item of another document is called so.'
          : 'No two documents hold an item of the same name that is not linked.',
      groups: listsDocuments(shown)
        ? placeGroups(shown)
        : shown.mode === 'link'
          ? documentGroups(shown)
          : nameGroups(shown),
      many: shown.mode === 'duplicates' || shown.mode === 'unlink',
      names,
      name: shown.name,
      why: whyNot(shown),
      on: {
        filter: text => {
          shown.filtered = text;
          drawn(shown);
        },
        choose: id => {
          if (shown.mode === 'link' || shown.mode === 'open') {
            shown.chosen = [id];
          } else {
            shown.chosen = shown.chosen.includes(id) ? shown.chosen.filter(one => one !== id) : [...shown.chosen, id];
          }
          drawn(shown);
        },
        name: name => {
          shown.name = name;
          drawn(shown);
        },
      },
    }),
  );
  /* Link (or Open, or Unlink) is there to press only where there is something to do */
  const link = element.closest('form')?.querySelector<HTMLButtonElement>('.acts .btn.pri');
  if (link) {
    link.disabled = !ready(shown);
  }
}

/* links what is chosen, as one command */
function linked(shown: Shown): void {
  if (!reach || !ready(shown)) {
    return;
  }
  const all = linkedOf(shown);
  /* the item picked in Link is the target; of the duplicates, the first that was ticked */
  const target = shown.mode === 'link' ? 1 : 0;
  forget();
  void reach
    .act(
      reach.project().content.linkItems(
        all.map(one => ({ itemId: one.document.itemId, key: one.item.key })),
        shown.name,
        target,
      ),
    )
    .finally(changed);
}

/* unlinks the item from the documents that are ticked: it takes a new id with those that are not, as one command */
function unlinked(shown: Shown): void {
  if (!reach || !ready(shown) || !shown.source) {
    return;
  }
  const staying = (shown.documents ?? [])
    .filter(document => !shown.chosen.includes(document.itemId))
    .flatMap(document => {
      const item = document.items.find(one => one.id === shown.shows);
      return item ? [{ itemId: document.itemId, key: item.key }] : [];
    });
  forget();
  void reach.act(reach.project().content.unlinkItems([shown.source, ...staying])).finally(changed);
}

const PRESSED = { link: 'Link', duplicates: 'Link', open: 'Open', unlink: 'Unlink' } as const;
function opened(shown: Shown, title: string): void {
  const page = reach;
  if (!page) {
    return;
  }
  page.popups.dialog(
    title,
    h(Mount, {
      found: element => {
        if (shown.element === element) {
          return;
        }
        shown.element = element;
        drawn(shown);
      },
    }),
    PRESSED[shown.mode],
    () => {
      shown.mode === 'open'
        ? void openDocument(shown.chosen[0], shown.shows)
        : shown.mode === 'unlink'
          ? unlinked(shown)
          : linked(shown);
    },
  );
  if (shown.documents) {
    return;
  }
  page
    .project()
    .content.linkables()
    .then(documents => {
      shown.documents = documents;
      drawn(shown);
    })
    .catch((error: unknown) => {
      shown.documents = [];
      drawn(shown);
      page.refused(error);
    });
}

/** Link, opened on an element of the document of an item, by its key there. */
export function link(item: Item, key: string): void {
  opened({ mode: 'link', source: { itemId: item.id, key }, filtered: '', chosen: [], name: '' }, 'Link');
}
/** Find Potential Duplicates, opened from Edit › Link. */
export function duplicates(): void {
  opened({ mode: 'duplicates', filtered: '', chosen: [], name: '' }, 'Find Potential Duplicates');
}

/* The items of the project as Link reads them, kept a moment so that the menus of several elements opened one after
   the other read them once; a link forgets them. */
const KEPT_MS = 3000;
let kept: { at: number; documents: Promise<readonly LinkableDocument[]> } | undefined;
const forget = (): void => void (kept = undefined);
/* once a link was made or taken away: what was read is forgotten, and what shows which elements are linked is told */
const changed = (): void => {
  forget();
  document.dispatchEvent(new CustomEvent(LINKS_CHANGED));
};
/** The documents whose items can be linked, with their items, as a tool asks for them (HostLinks.documents). */
/* links items as one command, as Link does: whether it was done. What was read of the items before is forgotten once
   it is done, so that a menu opened after it reads the link (and not, kept, what it read while the link was made). */
export async function linkNow(items: readonly ItemInDocument[], name: string, target: number): Promise<boolean> {
  if (!reach) {
    return false;
  }
  forget();
  try {
    return !!(await reach.act(reach.project().content.linkItems(items, name, target)));
  } finally {
    changed();
  }
}
export const documents = (): Promise<readonly LinkableDocument[]> => (reach ? linkables(reach) : Promise.resolve([]));
function linkables(page: PageReach): Promise<readonly LinkableDocument[]> {
  if (!kept || Date.now() - kept.at > KEPT_MS) {
    const documents = page.project().content.linkables();
    kept = { at: Date.now(), documents };
    documents.catch(forget);
  }
  return kept.documents;
}

/* where a document is, as the levels above it name it from the top of the project, as its breadcrumbs do; the levels
   the project listed where the page does not know the item */
function placeIn(document: LinkableDocument): string {
  const item = reach?.model.byId(document.itemId);
  const crumbs = item
    ? present(reach, 'reach')
        .model.crumbsOf(item)
        .filter(one => one.id !== item.id)
    : [];
  return crumbs.length ? crumbs.map(one => one.name).join(SEP) : pathOf(document);
}

/* how long a document that is opened may take to show the item it was opened for */
const SHOWS_WITHIN_MS = 4000;
/* Opens a document of the project, by the item whose document it is, and brings the element of the item of it with the
   id into view once the document shows it: an element that another document in the document area held before is not
   it. The tool is told first (REVEAL), and one that moves its own plane shows it itself. */
async function openDocument(itemId: string | undefined, id?: string): Promise<void> {
  const item = itemId ? reach?.model.byId(itemId) : undefined;
  if (!item || !reach) {
    return;
  }
  /* the element is marked with the item's key in that document, which is its id as the file holds it: an id of an
     older shape there, where Link compares it padded (asShortGuid) */
  const key = id
    ? (await documents().catch(() => [])).find(one => one.itemId === itemId)?.items.find(one => one.id === id)?.key
    : undefined;
  const marked = key && !key.startsWith('@') ? key : id;
  const selector = marked ? `#doc [data-item="${CSS.escape(marked)}"]` : '';
  const before = new Set(selector ? document.querySelectorAll(selector) : []);
  reach.open(item);
  if (!selector) {
    return;
  }
  const started = Date.now();
  const look = (): void => {
    const shown = [...document.querySelectorAll<HTMLElement>(selector)].find(element => !before.has(element));
    if (!shown) {
      if (Date.now() - started < SHOWS_WITHIN_MS) {
        setTimeout(look, 50);
      }
      return;
    }
    /* after the frame the document is first placed in */
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (shown.isConnected && shown.dispatchEvent(new CustomEvent(REVEAL, { bubbles: true, cancelable: true }))) {
          intoView(shown);
        }
      }),
    );
  };
  look();
}

/** What shows under Link of an element that is linked: the other documents that hold it, each with the levels above
    it, or, where more than seven do, the entry that lists them with a filter; and the entry that links it further.
    Nothing where it is not linked, so that Link opens the dialog. */
export async function linkedMenu(item: Item, key: string): Promise<MenuEntry[]> {
  const page = reach;
  if (!page) {
    return [];
  }
  const found = elsewhere(await linkables(page), item.id, key);
  if (!found.documents.length) {
    return [];
  }
  const name = found.item?.name ?? '';
  return [
    { heading: 'Linked in' },
    ...listedIn(page, found),
    '-',
    {
      label: 'Link With Another Item',
      icon: 'link',
      action: () => {
        link(item, key);
      },
    },
    {
      label: 'Unlink',
      icon: 'unlink',
      action: () => {
        opened(
          {
            mode: 'unlink',
            source: { itemId: item.id, key },
            documents: found.documents,
            filtered: '',
            chosen: found.documents.map(document => document.itemId),
            name: '',
            about: `Unlink "${name}" from the documents that are ticked. They stay linked with each other, and "${name}" stays linked with those that are not ticked. Names stay as they are.`,
            shows: found.item?.id,
          },
          'Unlink',
        );
      },
    },
  ];
}

/* The other documents that hold an element, as entries that open each: each with the levels above it, or, where more
   than seven do, the entry that lists them with a filter. */
function listedIn(page: PageReach, found: ReturnType<typeof elsewhere>): MenuEntry[] {
  return found.documents.length > LISTED
    ? [
        {
          label: `Show ${found.documents.length} Documents`,
          icon: 'search',
          action: () => {
            openList(found);
          },
        },
      ]
    : found.documents.map(document => ({
        label: document.name,
        sub: placeIn(document) || undefined,
        icon: page.kinds.of[document.kind]?.icon,
        action: () => void openDocument(document.itemId, found.item?.id),
      }));
}
/* the dialog that lists the other documents that hold an element with a filter, and opens the one picked */
function openList(found: ReturnType<typeof elsewhere>): void {
  opened(
    {
      mode: 'open',
      documents: found.documents,
      filtered: '',
      chosen: [],
      name: '',
      about: `"${found.item?.name ?? ''}" is linked in these documents. Pick one and open it.`,
      shows: found.item?.id,
    },
    'Linked In',
  );
}

/** Goes to where an element is linked, from the link icon after its name (label.tsx, HostLinks.go): the one other
    document that holds it opens with the element in view; where up to seven do, a list of them opens under the icon to
    pick one from; where more do, the dialog that lists them with a filter. Nothing where no other document holds it. */
export async function go(item: Item, key: string, from: HTMLElement): Promise<void> {
  const page = reach;
  if (!page) {
    return;
  }
  const found = elsewhere(await linkables(page), item.id, key);
  if (found.documents.length === 1) {
    void openDocument(found.documents[0].itemId, found.item?.id);
  } else if (found.documents.length > LISTED) {
    openList(found);
  } else if (found.documents.length && from.isConnected) {
    page.popups.menuAt(from, [{ heading: 'Linked in' }, ...listedIn(page, found)]);
  }
}

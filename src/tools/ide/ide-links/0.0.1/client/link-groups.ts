/* The groups of rows the dialogs of linking show. */

import type { PageReach, LinkableDocument } from '../../../../../core/client/portal/tool/kit';
import { ico } from '../../../ide-symbols/0.0.1/client/public';
import { type Shown, sourceOf, matches, rowId, inDocument } from './name-groups';
import type { LinkGroup, LinkRow } from './dialog-shared';
import { whyNotWith, SEP, pathOf } from './elsewhere';
import { present } from '../../../../../core/platform/present';
let reach: PageReach | undefined;

export const reachOf = (given: PageReach): void => void (reach = given);

const iconOf = (document: LinkableDocument) => {
  const kind = reach?.kinds.of[document.kind];
  return kind ? ico(kind.icon, 'c-' + kind.colour) : undefined;
};

/* what the page reaches, where the tool was given it */
export const reached = (): PageReach | undefined => reach;

/* the groups of Link: every other document, with its items that match */
export function documentGroups(shown: Shown): LinkGroup[] {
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

/* the documents of Open, as one group of rows */
export function placeGroups(shown: Shown): LinkGroup[] {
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

/* where a document is, as the levels above it name it from the top of the project, as its breadcrumbs do; the levels
   the project listed where the page does not know the item */
export function placeIn(document: LinkableDocument): string {
  const item = reach?.model.byId(document.itemId);
  const crumbs = item
    ? present(reach, 'reach')
        .model.crumbsOf(item)
        .filter(one => one.id !== item.id)
    : [];
  return crumbs.length ? crumbs.map(one => one.name).join(SEP) : pathOf(document);
}

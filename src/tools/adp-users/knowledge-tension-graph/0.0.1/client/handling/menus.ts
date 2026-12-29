/* The context menus of what is on the wheel of a tension graph. */
import { type DeepReadonly, KEYS, type MenuEntry } from '../../../../../../core/client/portal/tool/kit';
import type { TensionDocument } from '../../document';
import {
  addParty,
  addValue,
  attached,
  idOfElement,
  nameOf,
  placeOf,
  removeElements,
  setAttempt,
  setDecided,
  setInfluence,
} from '../../format/operations';
import type { TensionDrawn, TensionShown, TensionState } from '../use-tension';

type Graph = DeepReadonly<TensionDocument>;

/* what an element does besides what every one does, as entries of its menu */
function ownActions(doc: Graph, element: string, state: TensionState, followers: ReadonlySet<string>): MenuEntry[] {
  const { no, run } = state;
  const place = placeOf(element);
  const entry = (
    label: string,
    icon: string,
    operation: (d: TensionDocument) => string,
    typing = false,
  ): Extract<MenuEntry, { label: string }> => ({
    label,
    icon,
    disabled: no,
    action: () => {
      run(operation, typing);
    },
  });
  const value = place?.what === 'v' ? doc.values[place.at] : undefined;
  if (place && value) {
    const decided = !!value.decided;
    return [
      ...(followers.has(value.id)
        ? []
        : [entry(decided ? 'Let Go' : 'Decide', decided ? 'unlock' : 'lock', d => setDecided(d, place.at, !decided))]),
      '-',
      {
        ...entry('Add Value Beside It', 'target', d => addValue(d, undefined, place.at + 1), true),
        shortcut: KEYS.addSibling,
      },
    ];
  }
  if (place?.what === 'p') {
    return ['-', { ...entry('Add Party', 'user', d => addParty(d), true), shortcut: KEYS.addSibling }];
  }
  if (place?.what === 'a') {
    return [entry('Set Again', 'history', d => setAttempt(d, place.at))];
  }
  const influence = place?.what === 'i' ? doc.influences[place.at] : undefined;
  if (place && influence) {
    return [
      entry(influence.effect < 0 ? 'More Leads to More' : 'More Leads to Less', 'relation', d =>
        setInfluence(d, place.at, { effect: -influence.effect }),
      ),
    ];
  }
  return [];
}

/** The menus of what is on the wheel. */
export function menus(
  { host, item }: Pick<TensionShown, 'host' | 'item'>,
  state: TensionState,
  { doc, followers }: TensionDrawn,
): (element: string) => MenuEntry[] {
  const { selecting, no, run, rename, offered } = state;
  const removal = (label: string, elements: readonly string[], going = 0): MenuEntry => ({
    label,
    sub: going ? `With the ${going === 1 ? 'wish or influence' : `${going} wishes and influences`} of it` : undefined,
    shortcut: KEYS.remove,
    icon: 'trash',
    disabled: no,
    action: () => {
      run(d => removeElements(d, elements));
    },
  });
  return element => {
    const place = placeOf(element);
    const id = place && idOfElement(doc, element);
    if (!place || id === undefined) {
      return [];
    }
    if (selecting.ids.length > 1 && selecting.on(element)) {
      return [removal(`Delete ${selecting.ids.length} Selected`, selecting.ids), ...offered()];
    }
    const named: MenuEntry[] =
      nameOf(doc, element) === undefined
        ? []
        : [
            {
              label: 'Rename',
              shortcut: KEYS.rename,
              disabled: no,
              action: () => {
                rename(element);
              },
            },
          ];
    /* a value and a party are linked with an item of another document (ide-links), by their ids */
    const links = place.what === 'v' || place.what === 'p' ? [host.links.entry(item, id, no)] : [];
    const own = [...named, ...links, ...ownActions(doc, element, state, followers)];
    return [
      ...own,
      ...(own.length ? (['-'] as const) : []),
      removal('Delete', [element], attached(doc, element)),
      ...offered(),
    ];
  };
}

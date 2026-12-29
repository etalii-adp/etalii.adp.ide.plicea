/* The context menus of what is on a values compass. */
import { KEYS, type MenuEntry } from '../../../../../../core/client/portal/tool/kit';
import type { CompassDocument } from '../../document';
import { addValue, attached, idOfElement, nameOfElement, placeOf, removeElements } from '../../format/operations';
import type { CompassDrawn, CompassShown, CompassState } from '../use-compass';

/** The menus of what is on the compass. */
export function menus(
  { host, item }: Pick<CompassShown, 'host' | 'item'>,
  state: CompassState,
  { doc }: CompassDrawn,
): (element: string) => MenuEntry[] {
  const { selecting, no, run, rename, offered, ask } = state;
  const removal = (label: string, elements: readonly string[], going = 0): MenuEntry => ({
    label,
    sub: going ? `With the ${going === 1 ? 'comparison' : `${going} comparisons`} of it` : undefined,
    shortcut: KEYS.remove,
    icon: 'trash',
    disabled: no,
    action: () => {
      run((d: CompassDocument) => removeElements(d, elements));
    },
  });
  const ofValue = (element: string, id: string, at: number): MenuEntry[] => [
    {
      label: 'Rename',
      shortcut: KEYS.rename,
      disabled: no,
      action: () => {
        rename(element);
      },
    },
    /* a value is linked with an item of another document (ide-links), by its id */
    host.links.entry(item, id, no),
    '-',
    {
      label: 'Add Value Beside It',
      icon: 'compass',
      shortcut: KEYS.addSibling,
      disabled: no,
      action: () => {
        run(d => addValue(d, undefined, at + 1), true);
      },
    },
  ];
  return element => {
    const place = placeOf(element);
    const id = place && idOfElement(doc, element);
    if (!place || id === undefined) {
      return [];
    }
    if (selecting.ids.length > 1 && selecting.on(element)) {
      return [removal(`Delete ${selecting.ids.length} Selected`, selecting.ids), ...offered()];
    }
    const comparison = place.what === 'c' ? doc.comparisons[place.at] : undefined;
    const own: MenuEntry[] = comparison
      ? [
          {
            label: 'Compare Again',
            icon: 'history',
            disabled: no,
            action: () => {
              ask([comparison.to, comparison.from]);
            },
          },
        ]
      : nameOfElement(doc, element) === undefined
        ? []
        : ofValue(element, id, place.at);
    return [...own, '-', removal('Delete', [element], attached(doc, element)), ...offered()];
  };
}

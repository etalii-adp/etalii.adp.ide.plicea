/* The context menus of what is on a path dependency graph. */
import { KEYS, type MenuEntry } from '../../../../../../core/client/portal/tool/kit';
import type { PathDocument } from '../../document';
import {
  addAfter,
  addBeside,
  addGravity,
  attached,
  idOfElement,
  placeOf,
  removeElements,
  setWay,
  splitWay,
  turnRound,
  wayNamed,
} from '../../format/operations';
import { DOORS } from '../../format/words';
import { namesIn } from '../../../../../../core/platform/fields';
import type { PathShown } from '../opened';
import { pickIcon } from '../sheets';
import type { PathDrawn } from '../drawn';
import type { PathState } from '../use-path';

/** The menus of what is on the graph. */
export function menus(
  { host, item, change }: PathShown,
  { selecting, no, run, rename, offered, plane }: PathState,
  { doc }: PathDrawn,
): (element: string) => MenuEntry[] {
  const entry = (
    label: string,
    icon: string,
    operation: (d: PathDocument) => string,
    more: { typing?: boolean; shortcut?: string } = {},
  ): MenuEntry => ({
    label,
    icon,
    shortcut: more.shortcut,
    disabled: no,
    action: () => {
      run(operation, more.typing);
    },
  });
  const removal = (label: string, elements: readonly string[], going = 0): MenuEntry => ({
    label,
    sub: going ? `With the ${going === 1 ? 'line' : `${going} lines`} of it` : undefined,
    shortcut: KEYS.remove,
    icon: 'trash',
    disabled: no,
    action: () => {
      run(d => removeElements(d, elements));
    },
  });
  const own = (element: string): MenuEntry[] => {
    const place = placeOf(element);
    const at = place?.at ?? -1;
    if (place?.what === 's') {
      return [
        entry('Continue the Path', 'route', d => addAfter(d, at), { typing: true, shortcut: KEYS.addChild }),
        entry('Add Alternative Beside It', 'split', d => addBeside(d, at), { typing: true, shortcut: KEYS.addSibling }),
        entry('Add Gravity', 'gravity', d => addGravity(d, at), { typing: true }),
      ];
    }
    const way = place?.what === 'w' ? doc.ways[at] : undefined;
    if (!way) {
      return [];
    }
    return [
      {
        label: 'What Happened',
        icon: DOORS[way.happened].icon,
        disabled: no,
        submenu: namesIn(DOORS).map(happened => ({
          label: titled(DOORS[happened].label),
          checked: happened === way.happened,
          action: () => {
            run(d => setWay(d, at, { happened }));
          },
        })),
      },
      entry('Add Step on It', 'plus', d => splitWay(d, at), { typing: true }),
      entry('Turn Round', 'relation', d => turnRound(d, at)),
    ];
  };
  return element => {
    const place = placeOf(element);
    const id = place && idOfElement(doc, element);
    if (!place || id === undefined) {
      return [];
    }
    if (selecting.ids.length > 1 && selecting.on(element)) {
      return [removal(`Delete ${selecting.ids.length} Selected`, selecting.ids), ...offered()];
    }
    const way = place.what === 'w' ? doc.ways[place.at] : undefined;
    const one = way ?? (place.what === 's' ? doc.steps[place.at] : doc.gravity[place.at]);
    const name = way ? wayNamed(doc, way) : (one?.name ?? '');
    return [
      {
        label: 'Rename',
        shortcut: KEYS.rename,
        disabled: no,
        action: () => {
          rename(element);
        },
      },
      /* each part is linked with an item of another document (ide-links), by its id */
      host.links.entry(item, id, no),
      {
        label: 'Change Icon',
        icon: one?.icon ?? 'star',
        disabled: no,
        action: () => {
          const box = plane.current?.querySelector(`[data-el="${element}"]`)?.getBoundingClientRect();
          pickIcon(
            { host, change },
            { element, name, icon: one?.icon },
            { x: box?.left ?? 0, y: (box?.bottom ?? 0) + 4 },
          );
        },
      },
      '-',
      ...own(element),
      '-',
      removal('Delete', [element], attached(doc, element)),
      ...offered(),
    ];
  };
}
/* a label as a line of a menu has it, in Title Case */
const titled = (label: string): string =>
  label.replace(/\b[a-z]/g, letter => letter.toUpperCase()).replace(/ (A|The) /g, small => small.toLowerCase());

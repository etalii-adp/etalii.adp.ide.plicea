/* The context menus of what is on a target audience personas diagram. */
import { KEYS, type MenuEntry } from '../../../../../../core/client/portal/tool/kit';
import type { PersonasDocument } from '../../document';
import { COLORS, COLOR, ICONS } from '../../disk/values';
import {
  addJoined,
  attached,
  idOfElement,
  join,
  nameOf,
  opinionAt,
  opinionNamed,
  placeOf,
  removeElements,
  setColor,
  sortOf,
} from '../../format/operations';
import type { PersonasDrawn } from '../drawn';
import type { PersonasShown } from '../opened';
import { colorNamed, pickIcon } from '../sheets';
import type { PersonasState } from '../use-personas';

/** The menus of what is on the diagram. */
export function menus(
  { host, item, change }: PersonasShown,
  { selecting, no, run, rename, offered, plane }: PersonasState,
  { doc }: PersonasDrawn,
): (element: string) => MenuEntry[] {
  const entry = (
    label: string,
    icon: string | undefined,
    operation: (d: PersonasDocument) => string,
    typing = false,
  ): MenuEntry => ({
    label,
    icon,
    disabled: no,
    action: () => {
      run(operation, typing);
    },
  });
  const removal = (label: string, elements: readonly string[], going = 0): MenuEntry => ({
    label,
    sub: going ? `With the ${going === 1 ? 'opinion' : `${going} opinions`} of it` : undefined,
    shortcut: KEYS.remove,
    icon: 'trash',
    disabled: no,
    action: () => {
      run(d => removeElements(d, elements));
    },
  });
  /* what an opinion can join an element with: everything of the other sort it has none with, and a new one */
  const opinions = (element: string): MenuEntry[] => {
    const sort = sortOf(element);
    const id = idOfElement(doc, element) ?? '';
    if (sort === 'opinion') {
      return [];
    }
    const [others, letter] = sort === 'persona' ? [doc.topics, 't'] : [doc.personas, 'p'];
    const free = others.flatMap((other, at) =>
      (sort === 'persona' ? opinionAt(doc, id, other.id) : opinionAt(doc, other.id, id)) < 0
        ? [entry(other.name, undefined, d => join(d, element, `${letter}.${at}`), true)]
        : [],
    );
    const fresh = entry(sort === 'persona' ? 'New Topic' : 'New Persona', 'plus', d => addJoined(d, element), true);
    return [
      {
        label: sort === 'persona' ? 'Add Opinion On' : 'Add Opinion Of',
        icon: ICONS.opinion,
        disabled: no,
        submenu: [...free, ...(free.length ? (['-'] satisfies MenuEntry[]) : []), fresh],
      },
    ];
  };
  return element => {
    const place = placeOf(element);
    const id = place && idOfElement(doc, element);
    const sort = sortOf(element);
    if (!place || !sort || id === undefined) {
      return [];
    }
    if (selecting.ids.length > 1 && selecting.on(element)) {
      return [removal(`Delete ${selecting.ids.length} Selected`, selecting.ids), ...offered()];
    }
    const [topic, opinion] = [place.what === 't' && doc.topics[place.at], place.what === 'o' && doc.opinions[place.at]];
    const name = opinion ? opinionNamed(doc, opinion) : (nameOf(doc, element) ?? '');
    const color = (topic || opinion || doc.personas[place.at])?.color ?? COLOR[sort];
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
      ...(topic
        ? ([
            {
              label: 'Change Icon',
              icon: topic.icon ?? ICONS.topic,
              disabled: no,
              action: () => {
                const box = plane.current?.querySelector(`[data-el="${element}"]`)?.getBoundingClientRect();
                pickIcon(
                  { host, change },
                  { element, name, icon: topic.icon },
                  { x: box?.left ?? 0, y: (box?.bottom ?? 0) + 4 },
                );
              },
            },
          ] satisfies MenuEntry[])
        : []),
      {
        label: 'Color',
        icon: 'palette',
        disabled: no,
        submenu: COLORS.map(one => ({
          label: colorNamed(one),
          checked: one === color,
          action: () => {
            run(d => setColor(d, element, one));
          },
        })),
      },
      '-',
      ...opinions(element),
      ...(opinion ? [] : (['-'] satisfies MenuEntry[])),
      removal('Delete', [element], attached(doc, element)),
      ...offered(),
    ];
  };
}

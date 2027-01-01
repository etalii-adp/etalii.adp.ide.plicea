/* The accepted tools of a level (etalii.adp spec 110, FR-015 to FR-019): the popup its context menu opens, where a
   person checks the kinds a person may add to it. Every change is sent at once as the whole new list, in the order of
   the catalogue, and the popup stays open and shows what the storage made of it. Items the level holds of a kind it
   no longer accepts stay: the popup says so. The kinds whose place is a rule of the system are not listed. */
import { h } from 'preact';
import { $, raise, redraw } from '../../dom';
import { place } from '../../dialogs/popups';
import { toolOf } from '../../../../platform/kind';
import { SYSTEM_TYPES } from '../../../../loader/system';
import { AcceptsPicker } from './accepts.tsx';
import { acceptsOf, inSentence, WORD } from '../kinds';
import { openedProject, act, pageStorage } from '../storage';
import type { Item, KindInfo } from '../types';
import { nonEmpty } from '../../../../platform/present';

/* the kinds a person may choose for a level, in the order of the catalogue: none of a system tool */
export const choosable = (): KindInfo[] =>
  Object.values(pageStorage().catalogue.kinds).filter(kind => !SYSTEM_TYPES.has(toolOf(kind.type ?? '')));

/* the kinds by what their tool is, the containers first */
const grouped = (kinds: readonly KindInfo[]): Array<[string, KindInfo[]]> => {
  const groups = new Map<string, KindInfo[]>();
  for (const kind of kinds) {
    const title = kind.tool ? `${nonEmpty(WORD[kind.tool]) ?? 'Other'}s` : 'Containers';
    groups.set(title, [...(groups.get(title) ?? []), kind]);
  }
  return [...groups].sort(([one], [other]) => (one === 'Containers' ? -1 : other === 'Containers' ? 1 : 0));
};

/* what a level holds of the kinds it does not accept, said as what stays */
export const stays = (level: Item, accepted: ReadonlySet<string>): string =>
  [...new Set((level.children ?? []).map(child => child.kind))]
    .filter(kind => !accepted.has(kind) && choosable().some(one => one.name === kind))
    .map(kind => {
      const count = (level.children ?? []).filter(child => child.kind === kind).length;
      return `${count} ${inSentence(kind)} stay here; new ones can no longer be added`;
    })
    .join('. ');

/* Has a level accept these kinds, in the order of the catalogue; answers whether it does now. */
const accept = async (level: Item, kinds: ReadonlySet<string>): Promise<boolean> => {
  const order = choosable().map(one => one.name);
  return !!(await act(
    openedProject().solution.setAccepts(
      level,
      order.filter(name => kinds.has(name)),
    ),
  ));
};
/* Has a level accept one kind more. */
export const acceptAlso = (level: Item, kind: string): Promise<boolean> =>
  accept(level, new Set([...acceptsOf(level), kind]));

/* Shows the list of the kinds a level accepts, at a place on the page, where a person ticks the kinds that can be
   added to it. */
export function acceptsPick(level: Item, atX: number, atY: number): void {
  let query = '';
  const accepted = (): Set<string> => new Set(acceptsOf(level));
  const shown = (): Array<[string, KindInfo[]]> => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return grouped(choosable().filter(kind => words.every(word => kind.label.toLowerCase().includes(word))));
  };
  const toggle = async (kind: string): Promise<void> => {
    const now = accepted();
    if (now.has(kind)) {
      now.delete(kind);
    } else {
      now.add(kind);
    }
    await accept(level, now);
    redraw(popup, view());
  };
  const view = () =>
    h(AcceptsPicker, {
      name: level.name,
      groups: shown(),
      accepted: accepted(),
      note: stays(level, accepted()),
      on: {
        filter: text => {
          query = text.trim();
          redraw(popup, view());
        },
        toggle: kind => void toggle(kind),
      },
    });
  const popup: HTMLElement = raise(view());
  place(popup, atX, atY);
  $('#ap-q', popup).focus();
}

/* What New offers of a level: the kinds of item it takes, in a submenu for each thing a person wants to do with a tool
   (PURPOSES, the groups of Settings > Tools), and Search, which finds one by what it is called or is for (Peter,
   2026-12-28). The containers and files the hierarchy itself is made of are of no group and stay in New itself. */
import { h } from 'preact';
import type { Item, KindInfo, KindName } from '../../types';
import type { MenuEntry } from '../../../dialogs/popups';
import { closePopup, place } from '../../../dialogs/popups';
import { $, $maybe, raise, redraw } from '../../../dom';
import { act, openedProject } from '../../storage';
import { update } from '../../state';
import { openDoc } from '../../open';
import { rename } from '../explorer';
import { KINDS, acceptsOf, notHereWhy, switchedOff } from '../../kinds';
import { acceptAlso, choosable } from '../../dialogs/accepts';
import { foundByOf, toolOf as folderOf } from '../../dialogs/layered/tool-rows';
import { groupOf, TOOL_GROUPS, toolFound } from '../../../settings/tool-words';
import { SYSTEM_TYPES } from '../../../../../loader/system';
import { toolOf } from '../../../../../platform/kind';
import { present } from '../../../../../platform/present';
import { isWholeName } from './adopt-entries';
import { SearchNew } from './search-new.tsx';

/* adds an item of a kind under a parent, opens it and starts naming it; a parent that does not accept the kind yet
   accepts it from then on */
async function add(parent: Item, kind: KindName): Promise<void> {
  if (!acceptsOf(parent).includes(kind) && !(await acceptAlso(parent, kind))) {
    return;
  }
  const made = await act(openedProject().solution.add(parent, kind));
  if (!made) {
    return;
  }
  update('expanded', set => void set.add(parent.id));
  openDoc(made.item);
  rename(made.item);
}
/* why a level takes no more of a kind kept as a file of one whole name: an item of a kind kept as that file is in it
   already, and a level holds one file of a name */
function wholeTaken(level: Item, kind: KindName): string | null {
  const stored = present(KINDS[kind], 'KINDS[kind]').stored;
  if (typeof stored !== 'string' || !isWholeName(stored)) {
    return null;
  }
  return (level.children ?? []).some(child => !child.pseudo && KINDS[child.kind]?.stored === stored)
    ? `${level.name} holds a ${stored} already: add it in a folder of its own`
    : null;
}

const refusedIn = (level: Item, kind: KindName): string | null => notHereWhy(kind) ?? wholeTaken(level, kind);

/* the row of a kind among the tools, which it is grouped and found by */
const rowOf = (kind: KindInfo) => ({ label: kind.label, foundBy: foundByOf(kind.name, folderOf(kind.type ?? '')) });

interface KindGroup {
  readonly name: string;
  readonly icon: string;
  readonly kinds: readonly KindInfo[];
}
/* the kinds a level takes: those of the system in the order of the catalogue, and the others in the groups of the
   tools, by their labels */
function offeredBy(level: Item): { system: readonly KindInfo[]; groups: readonly KindGroup[] } {
  const kinds = acceptsOf(level).map(kind => present(KINDS[kind], 'KINDS[kind]'));
  const isSystem = (kind: KindInfo): boolean => SYSTEM_TYPES.has(toolOf(kind.type ?? ''));
  const tools = kinds
    .filter(kind => !isSystem(kind))
    .map(kind => ({ kind, group: groupOf(rowOf(kind)) }))
    .sort((one, other) => one.kind.label.localeCompare(other.kind.label));
  return {
    system: kinds.filter(isSystem),
    groups: TOOL_GROUPS.map(({ id, name, icon }) => ({
      name,
      icon,
      kinds: tools.filter(one => one.group === id).map(one => one.kind),
    })).filter(group => group.kinds.length > 0),
  };
}

/* the kinds of item a level takes, as the entries of a menu, each of which adds one to it */
export function newEntries(level: Item): MenuEntry[] {
  const { system, groups } = offeredBy(level);
  if (!system.length && !groups.length) {
    return [];
  }
  const entry = (kind: KindInfo): MenuEntry => ({
    label: kind.label,
    icon: kind.icon,
    disabled: refusedIn(level, kind.name),
    action: () => void add(level, kind.name),
  });
  return [
    {
      label: 'Search',
      icon: 'search',
      action: () => {
        searchNew(level, ...besideRow(level));
      },
    },
    '-',
    ...system.map(entry),
    system.length > 0 && groups.length > 0 && '-',
    ...groups.map(group => ({ label: group.name, icon: group.icon, submenu: group.kinds.map(entry) })),
  ];
}

/* where a popup about an item opens: under its row in the Explorer, where that shows */
export function besideRow(item: Item): [x: number, y: number] {
  const rect = $maybe(`.row[data-id="${item.id}"]`)?.getBoundingClientRect();
  return rect ? [rect.left + 40, rect.bottom] : [200, 200];
}

/* what Search lists the tools under that a level does not accept yet: choosing one has the level accept it */
const NOT_YET = 'Added to Accepted Tools when chosen';
/* the kinds a level does not take and could, by their labels: every one a person may choose for it whose tool is on */
function notYetIn(level: Item): readonly KindInfo[] {
  const taken = new Set(acceptsOf(level));
  return choosable()
    .filter(kind => !taken.has(kind.name) && !switchedOff(kind.name))
    .sort((one, other) => one.label.localeCompare(other.label));
}

/* Shows the kinds of item there are at a place on the page, with a field that finds them: those the level takes first,
   in their groups, and after them those it does not take yet. The one that is chosen is added. Enter in the field adds the first that can be. */
function searchNew(level: Item, atX: number, atY: number): void {
  let query = '';
  const shown = (): Array<[string, KindInfo[]]> => {
    const { system, groups } = offeredBy(level);
    const isFound = (kind: KindInfo): boolean => !query || toolFound(query, rowOf(kind));
    return [{ name: 'Containers and files', kinds: system }, ...groups, { name: NOT_YET, kinds: notYetIn(level) }]
      .map((group): [string, KindInfo[]] => [group.name, group.kinds.filter(isFound)])
      .filter(([, kinds]) => kinds.length > 0);
  };
  const choose = (kind: KindInfo): void => {
    closePopup();
    void add(level, kind.name);
  };
  const refused = (kind: KindInfo): string | null => refusedIn(level, kind.name);
  const view = () => {
    const groups = shown();
    return h(SearchNew, {
      name: level.name,
      groups,
      note: groups.length ? '' : 'No tool is found by this',
      refused,
      choose,
      filter: text => {
        query = text.trim();
        redraw(popup, view());
      },
      enter: () => {
        const first = query && groups.flatMap(([, kinds]) => kinds).find(kind => !refused(kind));
        if (first) {
          choose(first);
        }
      },
    });
  };
  const popup: HTMLElement = raise(view());
  place(popup, atX, atY);
  $('#ap-q', popup).focus();
}

/* The outputs the Console tool window shows, each in a tab of its own, and the panes the tabs stand in, one beside the
   other (Peter, 2026-12-26: "the console can have multiple outputs next to each other"). What the Run tool window of a
   JetBrains IDE does is done here: what is run again takes its tab again, unless that is pinned, which keeps what it
   shows and lets the next run have a tab of its own; and a tab can be moved into a pane at its right.

   An output is written by a service (told) or by the page itself (written), and only its last lines are kept, in blocks,
   so that drawing it again when it grows draws its last block alone. */
import type { Item, PageReach } from '../../../../../core/client/common/tool/kit';
import { KEPT_LINES, type ConsoleLine, type ConsolePlace, type ConsoleState, type ConsoleTold } from '../public';
import { changed, page, read } from './reach';

/** Lines that are drawn together; one that is full never changes. */
export interface Block {
  readonly at: number;
  readonly lines: readonly ConsoleLine[];
}
/** What a tab shows. */
export interface Output {
  /* the tab */
  readonly tab: number;
  /* what it is of: the item's id, and what is done to it */
  readonly item: string;
  readonly key: string;
  readonly title: string;
  /* the run the service writes, once it told of it */
  readonly id?: string | undefined;
  readonly state: ConsoleState;
  readonly code?: number | undefined;
  readonly place?: ConsolePlace | undefined;
  readonly blocks: readonly Block[];
  /* the lines written in all */
  readonly written: number;
  readonly pinned: boolean;
  /* does it again, and stops it, where this page can */
  readonly again?: (() => void) | undefined;
  readonly stop?: (() => void) | undefined;
}
/** Tabs that stand in one row, and the one that shows. */
export interface Pane {
  readonly tabs: readonly number[];
  readonly on: number;
}

const BLOCK = 200;
let outputs = new Map<number, Output>();
let panes: readonly Pane[] = [];
/* the pane that was last worked in, where a new tab is added */
let working = 0;
let made = 0;
/* whether long lines are broken, for every output, kept in this browser */
const WRAPS = 'console-wraps';
/* the runs whose tab was closed while they ran on */
const left = new Set<string>();
/* the project they are of */
let of: string | undefined;

/* forgets the outputs of a project once another is open */
function ofProject(reach: PageReach): void {
  const root = reach.model.root().id;
  if (of !== root) {
    of = root;
    outputs = new Map();
    panes = [];
    working = 0;
  }
}
const set = (tab: number, change: Partial<Output>): void => {
  const one = outputs.get(tab);
  if (one) {
    outputs = new Map(outputs).set(tab, { ...one, ...change });
    changed();
  }
};
const paneOf = (tab: number): number => panes.findIndex(pane => pane.tabs.includes(tab));

/* shows a tab in its pane */
export function choose(tab: number): void {
  const at = paneOf(tab);
  if (at < 0) {
    return;
  }
  working = at;
  panes = panes.map((pane, index) => (index === at ? { ...pane, on: tab } : pane));
  changed();
}

/* the blocks with lines added, of which the first is line number `at` */
function grown(blocks: readonly Block[], at: number, lines: readonly ConsoleLine[]): readonly Block[] {
  const next = [...blocks];
  let from = 0;
  while (from < lines.length) {
    const last = next.at(-1);
    const room = last && last.at + last.lines.length === at + from ? BLOCK - last.lines.length : 0;
    if (last && room > 0) {
      const more = lines.slice(from, from + room);
      next[next.length - 1] = { at: last.at, lines: [...last.lines, ...more] };
      from += more.length;
    } else {
      const some = lines.slice(from, from + BLOCK);
      next.push({ at: at + from, lines: some });
      from += some.length;
    }
  }
  let count = next.reduce((sum, block) => sum + block.lines.length, 0);
  while (next.length > 1 && count - (next[0]?.lines.length ?? 0) >= KEPT_LINES) {
    count -= next.shift()?.lines.length ?? 0;
  }
  return next;
}

/* the tab of what is done to an item that is not pinned; a new one where there is none */
function tabFor(item: string, key: string, title: string): number {
  for (const one of outputs.values()) {
    if (one.item === item && one.key === key && !one.pinned) {
      return one.tab;
    }
  }
  const tab = ++made;
  outputs = new Map(outputs).set(tab, {
    tab,
    item,
    key,
    title,
    state: 'running',
    blocks: [],
    written: 0,
    pinned: false,
  });
  if (!panes.length) {
    panes = [{ tabs: [tab], on: tab }];
    working = 0;
  } else {
    working = Math.min(working, panes.length - 1);
    panes = panes.map((pane, at) => (at === working ? { tabs: [...pane.tabs, tab], on: tab } : pane));
  }
  return tab;
}

/** Begins an output that this page started, in its tab, and shows it (the tab alone where it is quiet): what its service tells of it is written there. */
export function begin(
  item: Pick<Item, 'id' | 'name'>,
  key: string,
  label: string,
  does: { readonly again?: (() => void) | undefined; readonly stop?: () => void; readonly quiet?: boolean } = {},
): number | undefined {
  const reach = page();
  if (!reach) {
    return undefined;
  }
  ofProject(reach);
  const tab = tabFor(item.id, key, `${item.name}: ${label}`);
  set(tab, {
    id: undefined,
    state: 'running',
    code: undefined,
    blocks: [],
    written: 0,
    again: does.again,
    stop: does.stop,
  });
  choose(tab);
  if (!does.quiet && reach.windows.offered('console')) {
    reach.windows.show('console');
  }
  return tab;
}
/** Writes lines to a tab. */
export function write(tab: number | undefined, text: string, err = false): void {
  const one = tab === undefined ? undefined : outputs.get(tab);
  if (!one) {
    return;
  }
  const lines = text
    .replace(/\r?\n$/, '')
    .split(/\r?\n/)
    .map(line => ({ text: line, err }));
  set(one.tab, { blocks: grown(one.blocks, one.written, lines), written: one.written + lines.length });
}
/** Says how the output of a tab ended. */
export function end(tab: number | undefined, state: Exclude<ConsoleState, 'running'>, code?: number): void {
  if (tab !== undefined) {
    set(tab, { state, code, stop: undefined });
  }
}

/** Writes what a service answered of what a tab waits for, where it began no output: one that did wrote it itself. */
export function answered(tab: number | undefined, said: string, state: 'refused' | 'ended'): void {
  if (tab !== undefined && outputs.get(tab)?.id === undefined) {
    write(tab, said, state === 'refused');
    end(tab, state);
  }
}

/** What a service wrote. Its run is known by its id: another one of the same takes the tab of the one before. `before`
    where it was written before this page was open. */
export function told({ about, at, lines }: ConsoleTold, before = false): void {
  const reach = page();
  if (!reach || left.has(about.id)) {
    return;
  }
  ofProject(reach);
  let one = [...outputs.values()].find(other => other.id === about.id);
  if (before && one) {
    return;
  }
  if (!one) {
    const item = reach.model.byId(about.item);
    const { on, was } = { on: panes[working]?.on, was: outputs.size };
    const tab = tabFor(about.item, about.key, [item?.name, about.label].filter(Boolean).join(': '));
    one = outputs.get(tab);
    /* what this page did not start stands in its tab and leaves the one that shows */
    if (outputs.size > was && on !== undefined) {
      panes = panes.map((pane, index) => (index === working ? { ...pane, on } : pane));
    }
    if (!one) {
      return;
    }
    one = { ...one, id: about.id, blocks: [], written: at };
  }
  /* lines that were told already are not written twice */
  const fresh = lines.slice(Math.max(one.written - at, 0));
  const from = at + lines.length - fresh.length;
  set(one.tab, {
    id: about.id,
    state: about.state,
    code: about.code,
    place: about.place,
    blocks: grown(one.blocks, from, fresh),
    written: from + fresh.length,
    stop:
      about.state === 'running'
        ? () => void reach.project().tools.call(about.item, 'consoleStop', { id: about.id }).catch(reach.refused)
        : undefined,
  });
}

/** Shows what was written of an item last, of one thing done to it where a key is given; false where nothing was. */
export function showLast(item: string, key?: string): boolean {
  const reach = page();
  const one = [...outputs.values()].filter(other => other.item === item && (!key || other.key === key)).at(-1);
  if (!reach?.windows.offered('console')) {
    return false;
  }
  if (one) {
    choose(one.tab);
  }
  reach.windows.show('console');
  return !!one;
}

/* ---- what the window does ----------------------------------------------------------------------------------------- */

/** The panes with what their tabs show. */
export const shown = (): { readonly panes: readonly Pane[]; readonly outputs: ReadonlyMap<number, Output> } => {
  read();
  return { panes, outputs };
};
/** Closes tabs. */
export function close(tabs: readonly number[]): void {
  const gone = new Set(tabs);
  outputs = new Map([...outputs].filter(([tab]) => !gone.has(tab)));
  panes = panes.flatMap((pane): Pane[] => {
    const rest = pane.tabs.filter(tab => !gone.has(tab));
    if (!rest.length) {
      return [];
    }
    const at = pane.tabs.indexOf(pane.on);
    return [{ tabs: rest, on: gone.has(pane.on) ? (rest[Math.min(at, rest.length - 1)] ?? 0) : pane.on }];
  });
  working = Math.min(working, Math.max(panes.length - 1, 0));
  changed();
}
/** Closes the tab of a run that runs on: what it writes is not shown any more. */
export function leave(tab: number): void {
  const id = outputs.get(tab)?.id;
  if (id) {
    left.add(id);
  }
  close([tab]);
}
/** Whether a tab can be moved to a pane of its own: its pane has another. */
export const splits = (tab: number): boolean => (panes[paneOf(tab)]?.tabs.length ?? 0) > 1;
/** Moves a tab into a new pane at the right of its own. */
export function split(tab: number): void {
  const at = paneOf(tab);
  if (!splits(tab)) {
    return;
  }
  panes = panes.flatMap((pane, index): Pane[] => {
    if (index !== at) {
      return [pane];
    }
    const rest = pane.tabs.filter(one => one !== tab);
    const on = pane.on === tab ? (rest[Math.max(pane.tabs.indexOf(tab) - 1, 0)] ?? 0) : pane.on;
    return [
      { tabs: rest, on },
      { tabs: [tab], on: tab },
    ];
  });
  working = at + 1;
  changed();
}
/** Joins the pane of a tab with the one at its left, or, for the first, with the one at its right. */
export function unsplit(tab: number): void {
  const at = Math.max(paneOf(tab), 1);
  const [into, from] = [panes[at - 1], panes[at]];
  if (!into || !from) {
    return;
  }
  const joined = { tabs: [...into.tabs, ...from.tabs], on: tab };
  panes = [...panes.slice(0, at - 1), joined, ...panes.slice(at + 1)];
  working = at - 1;
  changed();
}
/** Pins a tab, or lets it go. */
export function pin(tab: number): void {
  set(tab, { pinned: !outputs.get(tab)?.pinned });
}
/** Takes the lines of a tab away. */
export function clear(tab: number): void {
  set(tab, { blocks: [] });
}
/** Whether long lines are broken. */
export const wraps = (): boolean => page()?.looks.get(WRAPS) !== false;
/** Breaks long lines, or leaves them long. */
export function wrap(): void {
  page()?.looks.set(WRAPS, !wraps());
  changed();
}
/** For the tests: forgets every output. */
export function forget(): void {
  outputs = new Map();
  panes = [];
  left.clear();
  of = undefined;
}

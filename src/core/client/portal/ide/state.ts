/* What the IDE remembers while it is open: selection, tabs, expanded items, docks, filters. It starts from the window's
   state the workbench store kept, and is handed back to that store a moment after it changed. Each member is a signal
   (etalii.adp spec 109, contracts/window-state.md): a part that read it is drawn again when it changes. */
import { batch, effect, signal, type Signal } from '@preact/signals-core';
import { lastLayout, personal, type WindowState } from '../../../storage';
import { alive, byId, nearest, rootItem } from './model';
import { type Docked, layoutFrom, PLACES, type Shown } from './window/places';
import { openedProject } from './storage';
import type { DocMode, GitLog, Item, PanelId, PropSheet, Severity, View } from './types';
import { keptLayout, layoutOf, settledLayout, type Layout } from './documents/split-layout';
import { perhaps, present } from '../../../platform/present';

export interface State {
  /* the selected item, and the item the document area shows */
  selected: Item;
  document: Item;
  tabs: Item[];
  /* the groups of tabs the document area is split into (splits.ts), and the one of them that is active: its tabs and
     the item it shows are tabs and document above, and what the tree holds of it is what it held when it was left */
  editors: Layout;
  /* the ids of the items that are expanded in the Explorer */
  expanded: Set<string>;
  /* tool or canvas, per item, where it differs from what its kind gives */
  documentModes: Record<string, DocMode>;
  /* the Explorer's search text */
  search: string;
  /* the part of a tool the Properties show, in place of the selected item */
  inspected: PropSheet | null;
  /* the item being renamed in the Explorer */
  renaming: Item | null;
  /* pan and zoom per canvas level, and the levels whose view was set by hand */
  views: Record<string, View>;
  ownViews: Set<string>;
  /* the level the document area shows as a canvas or a diagram, and how to fit it; auto says the window changed, not
     the user */
  canvasLevel: Item | null;
  fitCanvas: ((auto?: boolean) => void) | null;
  /* whether moving between levels is animated */
  animated: boolean;
  /* the commit message being written; undefined before anything was typed */
  commitMessage?: string | undefined;
  /* which severities the Problems show */
  shownSeverities: Record<Severity, boolean>;
  /* the place each tool window is docked at, and which one each place shows */
  docks: Docked;
  active: Shown;
  /* the tool windows that show as a document of the document area (window-documents.ts); each keeps its place among
     the docks, which it goes back to */
  windowDocuments: PanelId[];
  /* the filters of the Git log, and the commit that is selected in it, by its hash: the newest one where none is.
     root is the linked repository whose log shows, by the id of its link, and nothing for the project's own. */
  /* the log of the Git tool window (client/contract/types.ts, GitLog) */
  git: GitLog;
  /* what the run button starts */
  runTarget: Item | null;
  /* the conversation the Agent tool window shows, by its id and empty for a new one; and whether it shows the list of
     conversations in its place */
  conversationId: string;
  showsConversations: boolean;
  /* raised when a tool says that its view (the document area) or its sheet (the Properties) changed: the part that
     shows it read this, and is drawn again (host.shell.redraw, FR-022); not kept */
  redrawn: { view: number; sheet: number; page: number };
}

/* what the log's repository is where it is every one: no id of a link is this */
export const EVERY_ROOT = '*';

const severities: readonly Severity[] = ['error', 'warning', 'info'];

/* every member of State, so that each has its signal before the project is open */
const MEMBERS = [
  'selected',
  'document',
  'tabs',
  'editors',
  'expanded',
  'documentModes',
  'search',
  'inspected',
  'renaming',
  'views',
  'ownViews',
  'canvasLevel',
  'fitCanvas',
  'animated',
  'commitMessage',
  'shownSeverities',
  'docks',
  'active',
  'windowDocuments',
  'git',
  'runTarget',
  'conversationId',
  'showsConversations',
  'redrawn',
] as const satisfies ReadonlyArray<keyof State>;
/* a member State has and MEMBERS lacks is an error here */
type Missing = Exclude<keyof State, (typeof MEMBERS)[number]>;
const complete: Missing extends never ? true : Missing = true;
void complete;

export const NOT_OPEN = "The window's state is read before the project is open.";
const cells = new Map<keyof State, Signal<unknown>>();
let bound = false;
/* the state: a read is a read of its member's signal, and a write sets it */
/* oxlint-disable-next-line typescript/consistent-type-assertions -- every member of MEMBERS is defined on it just below */
export const state = {} as State;
for (const member of MEMBERS) {
  const cell = signal<unknown>(undefined);
  cells.set(member, cell);
  Object.defineProperty(state, member, {
    enumerable: true,
    get: () => {
      if (!bound) {
        throw new Error(NOT_OPEN);
      }
      return cell.value;
    },
    set: (value: unknown) => {
      cell.value = value;
    },
  });
}
/* Changes a member that is a list, a set or a record: on a copy, which then takes the member's place, so that what
   read it is drawn again. A member is never changed in place. */
export function update<K extends keyof State>(member: K, change: (copy: State[K]) => void): void {
  const now = state[member] as unknown;
  const copy = (
    now instanceof Set ? new Set(now) : Array.isArray(now) ? [...(now as unknown[])] : { ...(now as object) }
  ) as State[K];
  change(copy);
  /* a change that changed nothing is none: what read the member is not drawn again */
  if (!same(now, copy)) {
    state[member] = copy;
  }
}
/* whether two lists, sets or records hold the same, member by member */
function same(one: unknown, other: unknown): boolean {
  if (one instanceof Set && other instanceof Set) {
    return one.size === other.size && [...one].every(member => other.has(member));
  }
  if (Array.isArray(one) && Array.isArray(other)) {
    return one.length === other.length && one.every((member, at) => member === other[at]);
  }
  if (!one || !other || typeof one !== 'object' || typeof other !== 'object') {
    return one === other;
  }
  const keys = Object.keys(one);
  return (
    keys.length === Object.keys(other).length &&
    keys.every(key => (one as Record<string, unknown>)[key] === (other as Record<string, unknown>)[key])
  );
}
/* What a module keeps for itself beside the window's state and draws from, such as a list it read from the storage:
   read() where it is drawn and changed() where it changed, so that the part that drew it is drawn again, and no
   other. */
export interface Own {
  read: () => void;
  changed: () => void;
}
/* A counter that a part reads to draw and bumps to be drawn again. */
export function own(): Own {
  const counter = signal(0);
  return {
    read: () => void counter.value,
    changed: () => void (counter.value = counter.peek() + 1),
  };
}
/* What a tool, or the page for the tool it shows, says changed in what it draws: its view, which the document area
   draws, and its sheet, which the Properties draw (host.shell.redraw, FR-022). Each is a counter those parts read. */
export function toolChanged({ view = true, sheet = false }: { view?: boolean; sheet?: boolean } = {}): void {
  if (view || sheet) {
    update('redrawn', counts => {
      if (view) {
        counts.view++;
      }
      if (sheet) {
        counts.sheet++;
      }
    });
  }
}
/* Something every part shows changed that is no member of the state and no store of the storage, as which tools are
   switched off: every part reads this counter (parts.ts). */
export function pageChanged(): void {
  update('redrawn', counts => void counts.page++);
}
/* several changes of one action, after which what follows from them runs once */
export const changes = <T>(change: () => T): T => batch(change);
/* takes the state back to before the project was open; for the tests of a page in one process */
export function unbindState(): void {
  stopKeeping?.();
  stopKeeping = null;
  bound = false;
}
let stopKeeping: (() => void) | null = null;

/* fills the state from what the workbench store kept; called once the project is open, which read the items it names
   wherever they are in the hierarchy */
export function bindState(): void {
  const saved = openedProject().workbench.state;
  const item = (id: string): Item | undefined => openedProject().solution.byId(id);
  const [dock, act] = layoutFrom(saved.docks, saved.active);
  const document = item(saved.documentId) ?? rootItem();
  const tabs = saved.tabIds.map(item).filter((item): item is Item => !!item);
  fillState({
    selected: item(saved.selectedId) ?? rootItem(),
    document,
    tabs,
    editors: layoutOf(saved.editors, item, { tabs, document }),
    expanded: new Set(saved.expandedIds),
    documentModes: Object.fromEntries(Object.entries(saved.documentModes).map(([id, mode]) => [id, mode as DocMode])),
    search: '',
    inspected: null,
    renaming: null,
    views: { ...saved.views },
    ownViews: new Set(saved.ownViews),
    canvasLevel: null,
    fitCanvas: null,
    animated: personal.get().anim ?? !matchMedia('(prefers-reduced-motion: reduce)').matches,
    commitMessage: saved.commitMessage,
    shownSeverities: Object.fromEntries(
      severities.map(severity => [severity, !saved.hiddenSeverities.includes(severity)]),
    ) as Record<Severity, boolean>,
    docks: dock,
    active: act,
    windowDocuments: (perhaps(saved.documentWindows) ?? []).filter((id): id is PanelId => id in dock),
    git: {
      root: EVERY_ROOT,
      branch: saved.git.branch || null,
      user: saved.git.user || null,
      days: saved.git.days || null,
      search: '',
      selected: '',
      selectedOf: '',
    },
    runTarget: item(saved.runTargetId) ?? null,
    conversationId: saved.agentConversationId,
    showsConversations: false,
    redrawn: { view: 0, sheet: 0, page: 0 },
  });
}
/* fills the state with what it starts from, and starts the effect that keeps it, unless a test has no storage */
export function fillState(start: State, keeps = true): void {
  bound = true;
  changes(() => Object.assign(state, start));
  if (!keeps) {
    return;
  }
  /* the one effect that hands the window's state to the storage: it runs when what it is made of changes, and not for
     the state it starts from */
  stopKeeping?.();
  let first = true;
  stopKeeping = effect(() => {
    const now = windowState();
    if (first) {
      first = false;
      return;
    }
    void now;
    keep();
  });
}

/* the state as the workbench store keeps it; a file of the File System view is kept as the item it belongs to */
const kept = (item: Item): string => nearest(item.pseudo ? present(item.parent, 'item.parent') : item).id;
/* What the window shows, kept by id: the selection, the document, the tabs and the layout of the document area. */
export function windowState(): WindowState {
  return {
    selectedId: kept(state.selected),
    documentId: kept(state.document),
    tabIds: state.tabs.filter(tab => !tab.pseudo && alive(tab)).map(tab => tab.id),
    editors: keptLayout(state.editors, { tabs: state.tabs, document: state.document }, kept),
    expandedIds: [...state.expanded].filter(id => !!openedProject().solution.byId(id)),
    documentModes: { ...state.documentModes },
    views: { ...state.views },
    ownViews: [...state.ownViews],
    docks: { ...state.docks },
    active: Object.fromEntries(PLACES.map(place => [place, state.active[place] ?? ''])),
    hiddenSeverities: severities.filter(severity => !state.shownSeverities[severity]),
    git: { branch: state.git.branch ?? '', user: state.git.user ?? '', days: state.git.days ?? 0 },
    runTargetId: state.runTarget?.id ?? '',
    commitMessage: state.commitMessage,
    agentConversationId: state.conversationId,
    documentWindows: [...state.windowDocuments],
  };
}
/* hands the state to the workbench store, which keeps it a moment later */
export function keep(): void {
  openedProject().workbench.keepSoon(windowState);
  /* and this browser remembers where the tool windows are, so the next window waits for its project in their shape */
  lastLayout.set({
    docks: { ...state.docks },
    active: Object.fromEntries(PLACES.map(place => [place, state.active[place] ?? ''])),
  });
}

/* After the hierarchy changed under the window: what is selected, open or in a tab and is no longer there gives way to
   the nearest item that is. */
export function settle(): void {
  changes(settleNow);
}
function settleNow(): void {
  state.tabs = state.tabs.filter(alive);
  state.editors = settledLayout(state.editors, alive, nearest);
  if (!alive(state.document)) {
    state.document = nearest(state.document);
    state.inspected = null;
    if (!state.tabs.includes(state.document)) {
      state.tabs = [...state.tabs, state.document];
    }
  }
  if (!alive(state.selected)) {
    state.selected = nearest(state.selected);
    state.inspected = null;
  }
  if (state.renaming && !alive(state.renaming)) {
    state.renaming = null;
  }
  if (state.runTarget && !alive(state.runTarget)) {
    state.runTarget = null;
  }
  if (state.canvasLevel && !alive(state.canvasLevel)) {
    state.canvasLevel = null;
  }
}
/* an item by the id a part of the page kept in its markup */
export const itemAt = (id: string | undefined): Item | undefined => (id ? byId(id) : undefined);

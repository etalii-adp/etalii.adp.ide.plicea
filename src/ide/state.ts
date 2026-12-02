/* What the IDE remembers while it is open: selection, tabs, expanded items, docks, filters. It starts from the window's
   state the workbench store kept, and is handed back to that store a moment after it changed. */
import { personal, type WindowState } from '../storage';
import { alive, byId, nearest, ROOT } from './model';
import { project } from './storage';
import type { DockId, DocMode, Item, PanelId, PropSheet, Severity, View } from './types';

export interface State {
  /* the selected item, and the item the document area shows */
  selected: Item;
  document: Item;
  tabs: Item[];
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
  commitMessage?: string;
  /* which severities the Problems show */
  shownSeverities: Record<Severity, boolean>;
  /* where each tool window is docked, and which one each dock shows */
  docks: Record<PanelId, DockId>;
  active: Record<DockId, PanelId | null>;
  /* the filters of the Git log, and the commit that is selected in it, by its hash: the newest one where none is.
     root is the linked repository whose log shows, by the id of its link, and nothing for the project's own. */
  /* The log: the repository whose commits show, which is every one (EVERY_ROOT), the project's own (nothing) or a
     linked one by the id of its link; what it is kept to; and the commit that is selected, by its hash and the
     repository it is of, as two repositories may have a commit by one hash. */
  git: {
    root: string;
    branch: string | null;
    user: string | null;
    days: number | null;
    search: string;
    selected: string;
    selectedOf: string;
  };
  /* what the run button starts */
  runTarget: Item | null;
  /* the conversation the Agent tool window shows, by its id and empty for a new one; and whether it shows the list of
     conversations in its place */
  conversationId: string;
  showsConversations: boolean;
}

/* the layout a new window starts with, to go back to */
/* what the log's repository is where it is every one: no id of a link is this */
export const EVERY_ROOT = '*';
const DOCKS: Record<PanelId, DockId> = {
  explorer: 'left',
  commit: 'left',
  properties: 'right',
  toolbox: 'right',
  problems: 'right',
  agent: 'right',
  git: 'bottom',
};
const ACTIVE: Record<DockId, PanelId | null> = { left: 'explorer', right: 'properties', bottom: 'git' };
export const defaultLayout = (): [State['docks'], State['active']] => [{ ...DOCKS }, { ...ACTIVE }];

const severities: readonly Severity[] = ['error', 'warning', 'info'];
const docks: readonly DockId[] = ['left', 'right', 'bottom'];

export const state = {} as State;

/* fills the state from what the workbench store kept; called once the project is open, which read the items it names
   wherever they are in the hierarchy */
export function bindState(): void {
  const saved = project.workbench.state;
  const item = (id: string): Item | undefined => project.solution.byId(id);
  const [dock, act] = defaultLayout();
  for (const id of Object.keys(dock) as PanelId[])
    if (docks.includes(saved.docks[id] as DockId)) dock[id] = saved.docks[id] as DockId;
  for (const side of docks)
    if (side in saved.active) act[side] = (saved.active[side] in dock ? saved.active[side] : null) as PanelId | null;
  Object.assign(state, {
    selected: item(saved.selectedId) ?? ROOT,
    document: item(saved.documentId) ?? ROOT,
    tabs: saved.tabIds.map(item).filter((item): item is Item => !!item),
    expanded: new Set(saved.expandedIds),
    documentModes: { ...saved.documentModes } as Record<string, DocMode>,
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
  } satisfies State);
}

/* the state as the workbench store keeps it; a file of the File System view is kept as the item it belongs to */
const kept = (item: Item): string => nearest(item.pseudo ? item.parent! : item).id;
export function windowState(): WindowState {
  return {
    selectedId: kept(state.selected),
    documentId: kept(state.document),
    tabIds: state.tabs.filter(tab => !tab.pseudo && alive(tab)).map(tab => tab.id),
    expandedIds: [...state.expanded].filter(id => !!project.solution.byId(id)),
    documentModes: { ...state.documentModes },
    views: { ...state.views },
    ownViews: [...state.ownViews],
    docks: { ...state.docks },
    active: Object.fromEntries(docks.map(dock => [dock, state.active[dock] ?? ''])),
    hiddenSeverities: severities.filter(severity => !state.shownSeverities[severity]),
    git: { branch: state.git.branch ?? '', user: state.git.user ?? '', days: state.git.days ?? 0 },
    runTargetId: state.runTarget?.id ?? '',
    commitMessage: state.commitMessage,
    agentConversationId: state.conversationId,
  };
}
/* hands the state to the workbench store, which keeps it a moment later */
export function keep(): void {
  project.workbench.keepSoon(windowState);
}

/* After the hierarchy changed under the window: what is selected, open or in a tab and is no longer there gives way to
   the nearest item that is. */
export function settle(): void {
  state.tabs = state.tabs.filter(alive);
  if (!alive(state.document)) {
    state.document = nearest(state.document);
    state.inspected = null;
    if (!state.tabs.includes(state.document)) state.tabs.push(state.document);
  }
  if (!alive(state.selected)) {
    state.selected = nearest(state.selected);
    state.inspected = null;
  }
  if (state.renaming && !alive(state.renaming)) state.renaming = null;
  if (state.runTarget && !alive(state.runTarget)) state.runTarget = null;
  if (state.canvasLevel && !alive(state.canvasLevel)) state.canvasLevel = null;
}
/* an item by the id a part of the page kept in its markup */
export const itemAt = (id: string | undefined): Item | undefined => (id ? byId(id) : undefined);

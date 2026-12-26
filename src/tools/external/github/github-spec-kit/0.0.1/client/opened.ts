import type { Root } from 'mdast';
import type { Heading } from '../../../../../base/library-markdown/0.0.1/client/public';
import type { Dispatch, StateUpdater } from 'preact/hooks';
import { type VNode, h } from 'preact';
import {
  draw,
  type Item,
  type Tool,
  type ToolHost,
  type MenuEntry,
  type Presence,
  type Doing,
  KEYS,
  type KeyScope,
} from '../../../../../../core/client/common/tool/kit';
import { type SpecKitDocument, sharedOfText, sharedText, type SharedSpecKit } from '../document';
import { ticked, type TaskFile, type Task, readTasks, promptOf } from './tasks';
import { highlight } from '../../../../../base/library-designers/0.0.1/client/public';
import {
  type Tab,
  type Stage,
  type Feature,
  rootOf,
  type Project,
  projectOf,
  headOf,
  companionOf,
  stageOf,
} from './project';
import { useMemo, useState, useEffect } from 'preact/hooks';
import { treeOf, headingsOf } from '../../../../../base/library-markdown/0.0.1/client/public';
import { present } from '../../../../../../core/platform/present';

/* the last text of each file read, by its level and path, so that a view does not go blank while the page reads a
   file again after the project changed */
const lastRead = new Map<string, Read>();

/* where a person was in an item, kept as the page keeps the look of a document */
const LOOK = (id: string): string => `spec-kit-look-${id}`;

const lookOf = (kept: unknown): Look =>
  kept && typeof kept === 'object' ? { ...NO_LOOK, ...(kept as Partial<Look>) } : NO_LOOK;

/* a file of a level as the page has it now, or as it was last read */
function readOf(host: ToolHost, owner: Item, path: string): Read | null | undefined {
  const key = owner.id + '/' + path;
  const file = host.hierarchy.file(owner, path);
  if (file) {
    if (file.notText) {
      lastRead.delete(key);
      return null;
    }
    const read = { text: file.text, version: file.version, writable: file.editable && !file.readOnly };
    lastRead.set(key, read);
    return read;
  }
  return lastRead.get(key);
}

/* ticks or unticks tasks of a tasks.md: one save over the version it was read as; a file that changed meanwhile is
   refused, read again, and said */
async function tick(host: ToolHost, owner: Item, path: string, lines: readonly number[], done: boolean): Promise<void> {
  if (!lines.length) {
    return;
  }
  const read = readOf(host, owner, path);
  if (!read) {
    host.shell.toast(`${path} is not read yet. Try again in a moment.`);
    return;
  }
  const text = ticked(read.text, lines, done);
  if (text === read.text) {
    return;
  }
  try {
    const version = await host.hierarchy.saveFile(owner, path, text, read.version);
    lastRead.set(owner.id + '/' + path, { ...read, text, version });
  } catch (error) {
    lastRead.delete(owner.id + '/' + path);
    host.hierarchy.refused(error);
  }
  host.shell.redraw();
}

const togetherOf = (host: ToolHost, item: Item): Together => ({
  offer: () => host.collaboration.offer(item),
  presence: () => host.collaboration.presence(item),
  watch: changed => host.collaboration.watch(item, changed),
  report: what => {
    host.collaboration.report(item, what);
  },
  follow: id => {
    host.collaboration.follow(item, id);
  },
});

/* A Spec Kit item as a guest's page holds it, where it is shared: its files are those the host sent, and a tick is a
   change of its document, which the host saves. */
function sharedPage(host: ToolHost, item: Item, shared: SharedSpecKit, locked: string | null) {
  const read = (path: string): Read | null =>
    typeof shared.files[path] === 'string'
      ? { text: shared.files[path], version: '', writable: !locked && !shared.unwritable.includes(path) }
      : null;
  return {
    text: shared.text,
    paths: Object.keys(shared.files),
    read,
    locked,
    tick: (path: string, lines: readonly number[], done: boolean) => {
      const was = read(path);
      if (!was) {
        return;
      }
      const text = ticked(was.text, lines, done);
      if (text === was.text) {
        return;
      }
      const doc = sharedText({ ...shared, files: { ...shared.files, [path]: text } });
      void host.shell.editSeveral(() => [{ item, doc }], done ? 'Tick tasks' : 'Untick tasks');
    },
  };
}

/* the tool, drawn with the components of its template (opened.tsx), which hands them in */
export const viewWith =
  ({ SpecKitView }: { SpecKitView: (props: { page: SpecKitPage }) => VNode }): Tool =>
  (area, item, host) => {
    const doc = host.hierarchy.doc<SpecKitDocument>(item);
    if (doc === undefined) {
      host.shell.waiting(area, item);
      return;
    }
    const shared = typeof doc === 'string' ? sharedOfText(doc) : undefined;
    const owner = item.parent;
    if (!shared && !owner) {
      return;
    }
    draw(
      area,
      h(SpecKitView, {
        key: item.id,
        page: {
          ...(shared
            ? sharedPage(host, item, shared, host.hierarchy.unwritable(item))
            : {
                text: typeof doc === 'string' ? doc : '',
                paths: present(owner, 'owner').files ?? [],
                read: (path: string) => readOf(host, present(owner, 'owner'), path),
                locked: host.hierarchy.lockedWhy(present(owner, 'owner')) ?? host.hierarchy.unwritable(item),
                tick: (path: string, lines: readonly number[], done: boolean) =>
                  void tick(host, present(owner, 'owner'), path, lines, done),
              }),
          together: togetherOf(host, item),
          menu: host.shell.menu,
          toast: message => {
            host.shell.toast(message);
          },
          failed: message => {
            host.problems.failed(item, message);
          },
          clipboard: text => navigator.clipboard.writeText(text),
          highlight: text => highlight(text),
          kept: lookOf(host.shell.looked(LOOK(item.id))),
          keep: look => {
            host.shell.look(LOOK(item.id), look);
          },
        },
      }),
    );
  };

/* a file as the page has it: its text and the version it was read as, and whether it can be written */
export interface Read {
  readonly text: string;
  readonly version: string;
  readonly writable: boolean;
}

/* where the designer is: which view, which feature and tab, and the filters a person set */
export interface Look {
  view: 'overview' | 'features' | 'tasks' | 'constitution';
  feature?: string;
  tab?: Tab;
  /* the file of a tab of several, or of the constitution's documents */
  file?: string;
  /* whether a tab shows its file as text, and the line marked in it */
  source?: boolean;
  line?: number;
  search: string;
  stage: Stage | '';
  hideDone: boolean;
  status: 'open' | 'done' | '';
  phase: string;
  story: string;
  find: string;
}

export const NO_LOOK: Look = {
  view: 'overview',
  search: '',
  stage: '',
  hideDone: false,
  status: '',
  phase: '',
  story: '',
  find: '',
};

/* what the page hands the view */
export interface SpecKitPage {
  /* the item's own text, which names the project's folder */
  text: string;
  /* the paths of the files of the item's level, from its folder */
  paths: readonly string[];
  /* a file of the level: undefined while it is on its way, null where it cannot be read */
  read: (path: string) => Read | null | undefined;
  /* why nothing can be ticked, or nothing */
  locked: string | null;
  /* ticks or unticks the tasks on the lines of a tasks.md, one save of it */
  tick: (path: string, lines: readonly number[], done: boolean) => void;
  menu: (items: MenuEntry[], x: number, y: number) => void;
  toast: (message: string) => void;
  /* what failed of what was done, listed in the Problems */
  failed: (message: string) => void;
  clipboard: (text: string) => Promise<void>;
  highlight: (text: string) => string;
  /* the look this browser kept for the item, and keeping it */
  kept: Look;
  keep: (look: Look) => void;
  /* the collaboration on the item, where the page offers one (spec 102) */
  together?: Together;
}

/* what the page offers of a collaboration on the item: the entry "Collaborate" of its context menu, what the others
   are doing, and telling them what this page does */
export interface Together {
  offer: () => MenuEntry | null;
  presence: () => Presence | null;
  watch: (changed: () => void) => () => void;
  report: (what: Doing) => void;
  follow: (id: string | null) => void;
}

export const VIEWS = [
  ['overview', 'Overview', 'chart'],
  ['features', 'Features', 'list'],
  ['tasks', 'Tasks', 'check'],
  ['constitution', 'Constitution', 'doc'],
] as const;

/* why a task of a file the storage keeps as it is cannot be ticked */
export const KEPT =
  'The files of this project are kept as they are here: tick tasks in a project on your own computer.';

/* "1 task", "2 tasks" */
export const counted = (n: number, one: string, many = one + 's'): string => `${n} ${n === 1 ? one : many}`;

export const percent = (done: number, all: number): number => (all ? Math.round((done / all) * 100) : 0);

/* what is known of a feature once its files are read: its specification's head, its tasks, its stage */
export interface Known {
  readonly feature: Feature;
  readonly title: string;
  readonly status?: string;
  readonly branch?: string;
  readonly companion?: { step: string; status: string };
  readonly tasks?: TaskFile;
  readonly stage: Stage;
  readonly done: number;
  readonly all: number;
}

/* the marks of the documents a feature has, in the order of its tabs */
export const MARKS: Readonly<Record<Tab, string>> = {
  Specification: 'S',
  Plan: 'P',
  Research: 'R',
  'Data model': 'D',
  Quickstart: 'Q',
  Contracts: 'C',
  Checklists: 'K',
  Tasks: 'T',
  Other: '',
};

/* what Bar shows and what its events do, worked out before it is drawn */
export function useBar(props: { done: number; all: number; small?: boolean }): {
  share: number;
  props: { done: number; all: number; small?: boolean };
} {
  const share = percent(props.done, props.all);
  return { share, props };
}

/* what Marks shows and what its events do, worked out before it is drawn */
export function useMarks(props: { feature: Feature }): { has: Set<Tab> } {
  const has = new Set(props.feature.documents.map(one => one.tab));
  return { has };
}

/* what Card shows and what its events do, worked out before it is drawn */
export function useCard(props: { known: Known; open: () => void }): {
  known: Known;
  props: { known: Known; open: () => void };
} {
  const { known } = props;
  return { known, props };
}

/* what Reading shows and what its events do, worked out before it is drawn */
export function useReading(props: {
  text: string;
  path: string;
  follow: (path: string | undefined, address: string) => void;
}): {
  tree: Root;
  headings: Heading[];
  props: { text: string; path: string; follow: (path: string | undefined, address: string) => void };
} {
  const tree = useMemo(() => treeOf(props.text), [props.text]);
  const headings = useMemo(() => headingsOf(tree), [tree]);
  return { tree, headings, props };
}

/* what TaskRow shows and what its events do, worked out before it is drawn */
export function useTaskRow(props: {
  task: Task;
  selected: boolean;
  locked: string | null;
  select: (event: MouseEvent) => void;
  tick: (done: boolean) => void;
  menu: (event: MouseEvent) => void;
}): {
  task: Task;
  props: {
    task: Task;
    selected: boolean;
    locked: string | null;
    select: (event: MouseEvent) => void;
    tick: (done: boolean) => void;
    menu: (event: MouseEvent) => void;
  };
} {
  const { task } = props;
  return { task, props };
}

/* what SpecKitView is drawn with (useSpecKitView) */
export interface DrawnSpecKitView {
  page: SpecKitPage;
  look: Look;
  selected: { path: string; lines: readonly number[]; anchor?: number };
  setSelected: Dispatch<StateUpdater<{ path: string; lines: readonly number[]; anchor?: number }>>;
  together: Together | undefined;
  shared: Presence | null;
  menuOfDesigner: (event: MouseEvent) => void;
  setLook: (next: Partial<Look>) => void;
  root: string;
  project: Project;
  known: Known[];
  open: (folder: string, tab?: Tab, extra?: Partial<Look>) => void;
  follow: (path: string | undefined, address: string) => void;
  copy: (feature: Feature, tasks: readonly Task[]) => void;
  totals: { done: number; all: number };
  doneFeatures: number;
  inProgress: number;
  current: Known | undefined;
  keys: KeyScope;
}

/* what SpecKitView shows and what its events do, worked out before it is drawn */
export function useSpecKitView(props: { page: SpecKitPage }): DrawnSpecKitView {
  const { page } = props;
  const [look, setLookNow] = useState<Look>(page.kept);
  const [selected, setSelected] = useState<{ path: string; lines: readonly number[]; anchor?: number }>({
    path: '',
    lines: [],
  });
  /* the others, where the item is shared: drawn again as they come and go */
  const { together } = page;
  const [, again] = useState(0);
  useEffect(
    () =>
      together?.watch(() => {
        again(times => times + 1);
      }),
    [together],
  );
  const shared = together?.presence() ?? null;
  /* the context menu of the designer outside what has one of its own: Collaborate, where the page offers it */
  const menuOfDesigner = (event: MouseEvent): void => {
    if ((event.target as Element | null)?.closest('input,textarea,select,.sk-task')) {
      return;
    }
    const entry = together?.offer();
    if (!entry) {
      return;
    }
    event.preventDefault();
    page.menu([entry], event.clientX, event.clientY);
  };
  const setLook = (next: Partial<Look>): void => {
    const now = { ...look, ...next };
    setLookNow(now);
    page.keep(now);
  };
  const root = rootOf(page.text);
  const project: Project = useMemo(() => projectOf(page.paths, root), [page.paths, root]);
  const readText = (path: string | undefined): string | undefined =>
    path ? (page.read(path)?.text ?? undefined) : undefined;
  /* what is known of every feature from the files read so far */
  const known: Known[] = project.features.map(feature => {
    const spec = readText(feature.spec);
    const head = spec === undefined ? {} : headOf(spec);
    const tasksText = readText(feature.tasks);
    const tasks = tasksText === undefined ? undefined : readTasks(tasksText);
    const companion = feature.companion ? companionOf(readText(feature.companion) ?? '') : undefined;
    const done = tasks?.tasks.filter(task => task.done).length ?? 0;
    return {
      feature,
      title: head.title ?? feature.named,
      ...(head.status ? { status: head.status } : {}),
      ...(head.branch ? { branch: head.branch } : {}),
      ...(companion ? { companion } : {}),
      ...(tasks ? { tasks } : {}),
      stage: stageOf(feature, tasks),
      done,
      all: tasks?.tasks.length ?? 0,
    };
  });
  const byFolder = new Map(known.map(one => [one.feature.folder, one]));
  const open = (folder: string, tab?: Tab, extra: Partial<Look> = {}): void => {
    setLook({
      view: 'features',
      feature: folder,
      tab: tab ?? 'Specification',
      file: undefined,
      source: false,
      line: undefined,
      ...extra,
    });
  };
  /* a link of a document: to a document of a feature its tab, to a feature its specification, to another file of the
     project its text; an address of the web opens in a window of its own */
  const follow = (path: string | undefined, address: string): void => {
    if (!path) {
      if (/^https?:\/\//i.test(address)) {
        window.open(address, '_blank', 'noopener');
      }
      return;
    }
    const owner = project.features.find(one => path === one.folder || path.startsWith(one.folder + '/'));
    if (owner) {
      const document = owner.documents.find(one => one.path === path);
      open(owner.folder, document?.tab ?? 'Specification', document ? { file: document.path } : {});
      return;
    }
    if (path === project.constitution || project.memory.includes(path)) {
      setLook({ view: 'constitution', file: path });
      return;
    }
    if (page.paths.includes(path)) {
      page.toast(`${path} is a file of the project, not of a feature: open it in the File System view.`);
    }
  };
  const copy = (feature: Feature, tasks: readonly Task[]): void => {
    if (!tasks.length) {
      return;
    }
    page.clipboard(promptOf(feature.folder, tasks)).then(
      () => {
        page.toast(tasks.length === 1 ? `Prompt for ${tasks[0].id} copied` : `Prompt for ${tasks.length} tasks copied`);
      },
      () => {
        page.failed('The clipboard could not be written. Nothing was copied.');
      },
    );
  };
  /* ---- the views ---- */

  const totals = known.reduce((sum, one) => ({ done: sum.done + one.done, all: sum.all + one.all }), {
    done: 0,
    all: 0,
  });
  const doneFeatures = known.filter(one => one.stage === 'done').length;
  const inProgress = known.filter(one => one.stage !== 'done').length;
  const current = look.feature ? byFolder.get(look.feature) : undefined;
  /* the keys (keys.ts): Copy of the tasks that are selected, Select All of the tasks of the feature that shows, and
     Escape, which selects none */
  const keys: KeyScope = {
    commands: () => {
      const one = selected.lines.length ? known.find(k => k.feature.tasks === selected.path) : undefined;
      return [
        one?.tasks && {
          label: 'Copy',
          shortcut: KEYS.copy,
          action: () => {
            copy(
              one.feature,
              present(one.tasks, 'one.tasks').tasks.filter(t => selected.lines.includes(t.line)),
            );
          },
        },
        current?.tasks &&
          look.tab === 'Tasks' && {
            label: 'Select All',
            shortcut: KEYS.selectAll,
            action: () => {
              setSelected({
                path: present(current.feature.tasks, 'current.feature.tasks'),
                lines: present(current.tasks, 'current.tasks').tasks.map(t => t.line),
              });
            },
          },
      ];
    },
    keys: event => {
      if (event.key !== 'Escape' || !selected.lines.length) {
        return false;
      }
      setSelected({ path: '', lines: [] });
      return true;
    },
  };
  return {
    page,
    look,
    selected,
    setSelected,
    together,
    shared,
    menuOfDesigner,
    setLook,
    root,
    project,
    known,
    open,
    follow,
    copy,
    totals,
    doneFeatures,
    inProgress,
    current,
    keys,
  };
}

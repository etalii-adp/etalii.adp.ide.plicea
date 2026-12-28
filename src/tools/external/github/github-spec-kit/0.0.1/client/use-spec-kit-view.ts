/* What the view of a Spec Kit folder shows of its features, tasks and texts, and what it remembers. */
import {
  type Feature,
  type Project,
  type Stage,
  type Tab,
  companionOf,
  headOf,
  projectOf,
  rootOf,
  stageOf,
} from './project';
import { type Task, type TaskFile, promptOf, readTasks } from './tasks';
import type { Root } from 'mdast';
import { type Heading, headingsOf, treeOf } from '../../../../../base/library-markdown/0.0.1/client/public';
import { type Dispatch, type StateUpdater, useEffect, useMemo, useState } from 'preact/hooks';
import type { Look, SpecKitPage, Together } from './opened';
import { KEYS, type KeyScope, type Presence } from '../../../../../../core/client/portal/tool/kit';
import { nth, present } from '../../../../../../core/platform/present';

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
        page.toast(
          tasks.length === 1 ? `Prompt for ${nth(tasks, 0).id} copied` : `Prompt for ${tasks.length} tasks copied`,
        );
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

/** What the page of a Spec Kit project shows, and what can be done on it. */
export type SpecKitShown = ReturnType<typeof useSpecKitView>;

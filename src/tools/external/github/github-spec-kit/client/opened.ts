import { type VNode, h } from 'preact';
import {
  draw,
  type Item,
  type Tool,
  type ToolHost,
  type MenuEntry,
  type Presence,
  type Doing,
} from '../../../../../core/client/common/tool/kit';
import { type SpecKitDocument, sharedOfText, sharedText, type SharedSpecKit } from '../document';
import { ticked, type TaskFile, type Task } from './tasks';
import { highlight } from '../../../../base/library-designers/client/public';
import type { Tab, Stage, Feature } from './project';
import { useMemo } from 'preact/hooks';
import { treeOf, headingsOf } from '../../../../base/library-markdown/client/public';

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
  if (!lines.length) return;
  const read = readOf(host, owner, path);
  if (!read) {
    host.shell.toast(`${path} is not read yet. Try again in a moment.`);
    return;
  }
  const text = ticked(read.text, lines, done);
  if (text === read.text) return;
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
  report: what => host.collaboration.report(item, what),
  follow: id => host.collaboration.follow(item, id),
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
      if (!was) return;
      const text = ticked(was.text, lines, done);
      if (text === was.text) return;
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
    if (!shared && !owner) return;
    draw(
      area,
      h(SpecKitView, {
        key: item.id,
        page: {
          ...(shared
            ? sharedPage(host, item, shared, host.hierarchy.unwritable(item))
            : {
                text: typeof doc === 'string' ? doc : '',
                paths: owner!.files ?? [],
                read: (path: string) => readOf(host, owner!, path),
                locked: host.hierarchy.lockedWhy(owner!) ?? host.hierarchy.unwritable(item),
                tick: (path: string, lines: readonly number[], done: boolean) =>
                  void tick(host, owner!, path, lines, done),
              }),
          together: togetherOf(host, item),
          menu: host.shell.menu,
          toast: message => host.shell.toast(message),
          failed: message => host.problems.failed(item, message),
          clipboard: text => navigator.clipboard.writeText(text),
          highlight: text => highlight(text),
          kept: lookOf(host.shell.looked(LOOK(item.id))),
          keep: look => host.shell.look(LOOK(item.id), look),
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
  offer(): MenuEntry | null;
  presence(): Presence | null;
  watch(changed: () => void): () => void;
  report(what: Doing): void;
  follow(id: string | null): void;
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
export function useBar(props: { done: number; all: number; small?: boolean }) {
  const share = percent(props.done, props.all);
  return { share, props };
}

/* what Marks shows and what its events do, worked out before it is drawn */
export function useMarks(props: { feature: Feature }) {
  const has = new Set(props.feature.documents.map(one => one.tab));
  return { has };
}

/* what Card shows and what its events do, worked out before it is drawn */
export function useCard(props: { known: Known; open: () => void }) {
  const { known } = props;
  return { known, props };
}

/* what Reading shows and what its events do, worked out before it is drawn */
export function useReading(props: {
  text: string;
  path: string;
  follow: (path: string | undefined, address: string) => void;
}) {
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
}) {
  const { task } = props;
  return { task, props };
}

/* What the GitHub Spec Kit designer looks like (etalii.adp spec 112), laid out as spec-workflow's dashboard and its
   Visual Studio Code extension were: a navigation of Overview, Features, Tasks and Constitution; the Overview's counts
   and the latest features; a card for each feature with its stage, the documents it has and a bar of its ticked
   tasks; a feature's documents in tabs, each read with a table of contents; its tasks by phase, ticked, filtered and
   handed to an agent with Copy prompt; and the constitution. It reads the files the page hands it, and writes nothing
   but a tick. */
import type { ComponentChildren, VNode } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import {
  PresenceRow,
  Steady,
  Tab as TabButton,
  TabStrip,
  type Doing,
  type MenuEntry,
  type Presence,
} from '../../../../core/client/common/tool/kit';
import { ico } from '../../../ide/ide-symbols/client/public';
import { headingsOf, Markdown, treeOf } from '../../../base/library-markdown/client/public';
import {
  companionOf,
  headOf,
  projectOf,
  resolved,
  rootOf,
  stageOf,
  STAGES,
  TABS,
  type Document,
  type Feature,
  type Project,
  type Stage,
  type Tab,
} from './project';
import { promptOf, readTasks, type Task, type TaskFile } from './tasks';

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

const VIEWS = [
  ['overview', 'Overview', 'chart'],
  ['features', 'Features', 'list'],
  ['tasks', 'Tasks', 'check'],
  ['constitution', 'Constitution', 'doc'],
] as const;

/* why a task of a file the storage keeps as it is cannot be ticked */
const KEPT = 'The files of this project are kept as they are here: tick tasks in a project on your own computer.';

/* "1 task", "2 tasks" */
const counted = (n: number, one: string, many = one + 's'): string => `${n} ${n === 1 ? one : many}`;
const percent = (done: number, all: number): number => (all ? Math.round((done / all) * 100) : 0);

/* what is known of a feature once its files are read: its specification's head, its tasks, its stage */
interface Known {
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

function Bar(props: { done: number; all: number; small?: boolean }): VNode {
  const share = percent(props.done, props.all);
  return (
    <span
      class={'sk-bar' + (props.small ? ' small' : '')}
      role="progressbar"
      aria-valuenow={share}
      aria-valuemin={0}
      aria-valuemax={100}
      title={`${props.done} of ${props.all} tasks done`}
    >
      <span style={{ width: share + '%' }} />
    </span>
  );
}

const StageChip = (props: { stage: Stage }): VNode => (
  <span class={'sk-stage sk-' + props.stage} data-stage={props.stage}>
    {STAGES[props.stage]}
  </span>
);

/* the marks of the documents a feature has, in the order of its tabs */
const MARKS: Readonly<Record<Tab, string>> = {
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
function Marks(props: { feature: Feature }): VNode {
  const has = new Set(props.feature.documents.map(one => one.tab));
  return (
    <span class="sk-marks">
      {TABS.filter(tab => MARKS[tab]).map(tab => (
        <span key={tab} class={has.has(tab) ? 'on' : ''} title={(has.has(tab) ? '' : 'No ') + tab}>
          {MARKS[tab]}
        </span>
      ))}
    </span>
  );
}

function Card(props: { known: Known; open: () => void }): VNode {
  const { known } = props;
  return (
    <button class="sk-card" data-feature={known.feature.folder} onClick={props.open}>
      <span class="sk-card-top">
        <span class="sk-num">#{known.feature.number}</span>
        <StageChip stage={known.stage} />
      </span>
      <span class="sk-card-name">{known.title}</span>
      {/* what a feature is at sits at the foot of its card, so the marks, the progress and the step line up across
          the cards of a row however long their names are */}
      <span class="sk-card-meta">
        {known.companion ? (
          <span class="sk-card-step" title="As the Spec Kit Companion recorded it">
            {[known.companion.step, known.companion.status].filter(Boolean).join(' · ')}
          </span>
        ) : (
          ''
        )}
        <span class="sk-card-foot">
          <Marks feature={known.feature} />
          {known.all ? (
            <span class="sk-card-tasks">
              <Bar done={known.done} all={known.all} small />
              <span class="sk-card-count">
                {known.done}/{known.all}
              </span>
            </span>
          ) : (
            ''
          )}
        </span>
      </span>
    </button>
  );
}

/* a document read in place: its table of contents beside it, and links that open documents of the project */
function Reading(props: {
  text: string;
  path: string;
  follow: (path: string | undefined, address: string) => void;
}): VNode {
  const tree = useMemo(() => treeOf(props.text), [props.text]);
  const headings = useMemo(() => headingsOf(tree), [tree]);
  return (
    <div class="sk-reading">
      {headings.length > 1 ? (
        <nav class="sk-toc" aria-label="Contents">
          {headings.map(one => (
            <a
              key={one.id}
              class={'d' + one.depth}
              href={'#' + one.id}
              onClick={(event: MouseEvent) => {
                event.preventDefault();
                (event.currentTarget as HTMLElement)
                  .closest('.sk-reading')
                  ?.querySelector('#' + CSS.escape(one.id))
                  ?.scrollIntoView({ block: 'start' });
              }}
            >
              {one.text}
            </a>
          ))}
        </nav>
      ) : (
        ''
      )}
      <Markdown tree={tree} follow={address => props.follow(resolved(props.path, address), address)} />
    </div>
  );
}

/* a file shown as its text, highlighted, with a line marked */
function Source(props: { text: string; line?: number; highlight: (text: string) => string }): VNode {
  return (
    <pre class="sk-source">
      {props.text.split('\n').map((line, at) => (
        <div
          key={at}
          class={at === props.line ? 'sk-line on' : 'sk-line'}
          ref={at === props.line ? one => one?.scrollIntoView({ block: 'center' }) : undefined}
          dangerouslySetInnerHTML={{ __html: props.highlight(line.replace(/\r$/, '')) || ' ' }}
        />
      ))}
    </pre>
  );
}

/* a task as a row: its box, its id and marks, its text and the files it names */
function TaskRow(props: {
  task: Task;
  selected: boolean;
  locked: string | null;
  select: (event: MouseEvent) => void;
  tick: (done: boolean) => void;
  menu: (event: MouseEvent) => void;
}): VNode {
  const { task } = props;
  return (
    <div
      class={'sk-task' + (props.selected ? ' sel' : '') + (task.done ? ' done' : '')}
      data-task={task.id}
      role="row"
      aria-selected={props.selected}
      onClick={props.select}
      onContextMenu={props.menu}
    >
      <input
        type="checkbox"
        checked={task.done}
        disabled={!!props.locked}
        title={props.locked ?? (task.done ? 'Done: untick it' : 'Open: tick it when it is done')}
        aria-label={task.done ? 'Done' : 'Open'}
        onClick={(event: MouseEvent) => {
          event.stopPropagation();
          event.preventDefault();
          props.tick(!task.done);
        }}
      />
      <span class="sk-id">{task.id}</span>
      {task.parallel ? (
        <span class="sk-badge" title="Can be done beside the other tasks of its phase">
          P
        </span>
      ) : (
        ''
      )}
      {task.story ? <span class="sk-badge story">{task.story}</span> : ''}
      <span class="sk-task-text">{withCode(task.text)}</span>
    </div>
  );
}
/* a text with its back-quoted parts shown as code */
const withCode = (text: string): ComponentChildren =>
  text
    .split(/(`[^`]+`)/)
    .map((part, at) =>
      part.startsWith('`') && part.endsWith('`') && part.length > 1 ? <code key={at}>{part.slice(1, -1)}</code> : part,
    );

export function SpecKitView(props: { page: SpecKitPage }): VNode {
  const { page } = props;
  const [look, setLookNow] = useState<Look>(page.kept);
  const [selected, setSelected] = useState<{ path: string; lines: readonly number[]; anchor?: number }>({
    path: '',
    lines: [],
  });
  /* the others, where the item is shared: drawn again as they come and go */
  const { together } = page;
  const [, again] = useState(0);
  useEffect(() => together?.watch(() => again(times => times + 1)), [together]);
  const shared = together?.presence() ?? null;
  /* the context menu of the designer outside what has one of its own: Collaborate, where the page offers it */
  const menuOfDesigner = (event: MouseEvent): void => {
    if ((event.target as Element | null)?.closest('input,textarea,select,.sk-task')) return;
    const entry = together?.offer();
    if (!entry) return;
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
  const open = (folder: string, tab?: Tab, extra: Partial<Look> = {}): void =>
    setLook({
      view: 'features',
      feature: folder,
      tab: tab ?? 'Specification',
      file: undefined,
      source: false,
      line: undefined,
      ...extra,
    });

  /* a link of a document: to a document of a feature its tab, to a feature its specification, to another file of the
     project its text; an address of the web opens in a window of its own */
  const follow = (path: string | undefined, address: string): void => {
    if (!path) {
      if (/^https?:\/\//i.test(address)) window.open(address, '_blank', 'noopener');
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
    if (page.paths.includes(path))
      page.toast(`${path} is a file of the project, not of a feature: open it in the File System view.`);
  };

  const copy = (feature: Feature, tasks: readonly Task[]): void => {
    if (!tasks.length) return;
    page.clipboard(promptOf(feature.folder, tasks)).then(
      () =>
        page.toast(tasks.length === 1 ? `Prompt for ${tasks[0].id} copied` : `Prompt for ${tasks.length} tasks copied`),
      () => page.failed('The clipboard could not be written. Nothing was copied.'),
    );
  };

  /* ---- the views ---- */

  const totals = known.reduce((sum, one) => ({ done: sum.done + one.done, all: sum.all + one.all }), {
    done: 0,
    all: 0,
  });
  const doneFeatures = known.filter(one => one.stage === 'done').length;
  const inProgress = known.filter(one => one.stage !== 'done').length;

  const overview = (): VNode => (
    <div class="sk-page">
      <div class="sk-tiles">
        <div class="sk-tile" data-tile="features">
          <b>{known.length}</b>
          <span>Features</span>
        </div>
        <div class="sk-tile" data-tile="progress">
          <b>{inProgress}</b>
          <span>In progress</span>
        </div>
        <div class="sk-tile" data-tile="done">
          <b>{doneFeatures}</b>
          <span>Done</span>
        </div>
        <div class="sk-tile" data-tile="tasks">
          <b>
            {totals.done}/{totals.all}
          </b>
          <span>Tasks done · {percent(totals.done, totals.all)}%</span>
          <Bar done={totals.done} all={totals.all} />
        </div>
      </div>
      {known.length ? (
        <>
          <h3 class="sk-sub">Latest features</h3>
          <div class="sk-cards">
            {[...known]
              .sort((a, b) => Number(b.feature.number) - Number(a.feature.number))
              .slice(0, 6)
              .map(one => (
                <Card key={one.feature.folder} known={one} open={() => open(one.feature.folder)} />
              ))}
          </div>
        </>
      ) : (
        <p class="sk-empty">
          {project.specify
            ? 'No features yet. They appear here once Spec Kit has specified one under specs/.'
            : `There is no Spec Kit project in ${root || 'this folder'}: it has no .specify/ folder. Run specify init there, or name another folder as root in this item's text.`}
        </p>
      )}
    </div>
  );

  const features = (): VNode => {
    const words = look.search.trim().toLowerCase();
    const shown = known.filter(
      one =>
        (!words || `${one.feature.number} ${one.title} ${one.feature.folder}`.toLowerCase().includes(words)) &&
        (!look.stage || one.stage === look.stage),
    );
    const going = shown.filter(one => one.stage !== 'done');
    const done = shown.filter(one => one.stage === 'done');
    const groups = (list: Known[]): VNode[] => {
      const by = new Map<string, Known[]>();
      for (const one of list) by.set(one.feature.group ?? '', [...(by.get(one.feature.group ?? '') ?? []), one]);
      return [...by].map(([group, ones]) => (
        <div key={group} class="sk-group">
          {group ? <h4 class="sk-group-name">{group}</h4> : ''}
          <div class="sk-cards">
            {ones.map(one => (
              <Card key={one.feature.folder} known={one} open={() => open(one.feature.folder)} />
            ))}
          </div>
        </div>
      ));
    };
    return (
      <div class="sk-page">
        <div class="tb sk-tools">
          <input
            class="in sk-search"
            type="search"
            placeholder="Search features"
            aria-label="Search features"
            value={look.search}
            onInput={event => setLook({ search: (event.currentTarget as HTMLInputElement).value })}
          />
          <select
            class="in"
            aria-label="Stage"
            value={look.stage}
            onChange={event => setLook({ stage: (event.currentTarget as HTMLSelectElement).value as Stage | '' })}
          >
            <option value="">Every stage</option>
            {(Object.keys(STAGES) as Stage[]).map(stage => (
              <option key={stage} value={stage}>
                {STAGES[stage]}
              </option>
            ))}
          </select>
          <label class="sk-switch">
            <input
              type="checkbox"
              checked={look.hideDone}
              onChange={event => setLook({ hideDone: (event.currentTarget as HTMLInputElement).checked })}
            />
            Hide done
          </label>
          <span class="sp" />
          <span class="sk-count" data-count>
            {shown.length === known.length
              ? counted(known.length, 'feature')
              : `${shown.length} of ${counted(known.length, 'feature')}`}
          </span>
        </div>
        {groups(going)}
        {!look.hideDone && done.length ? (
          <>
            <h3 class="sk-sub" data-done>
              Done
            </h3>
            {groups(done)}
          </>
        ) : (
          ''
        )}
      </div>
    );
  };

  /* the rows of the tasks of a feature, filtered, by phase */
  const taskList = (one: Known, path: string, grouped: boolean): VNode | null => {
    const { tasks } = one;
    if (!tasks) return null;
    /* a tasks.md this storage keeps as it is cannot be ticked, and says so on its boxes */
    const locked = page.locked ?? (page.read(path)?.writable === false ? KEPT : null);
    const words = look.find.trim().toLowerCase();
    const keeps = (task: Task): boolean =>
      (!look.status || (look.status === 'done') === task.done) &&
      (!look.story || task.story === look.story) &&
      (!grouped || !look.phase || tasks.phases[task.phase]?.title === look.phase) &&
      (!words || task.written.toLowerCase().includes(words));
    const shown = tasks.tasks.filter(keeps);
    const lines = selected.path === path ? selected.lines : [];
    const select = (task: Task, event: MouseEvent): void => {
      const order = shown.map(t => t.line);
      if (event.shiftKey && selected.path === path && selected.anchor !== undefined) {
        const [a, b] = [order.indexOf(selected.anchor), order.indexOf(task.line)].sort((x, y) => x - y);
        if (a >= 0) {
          setSelected({ path, lines: order.slice(a, b + 1), anchor: selected.anchor });
          return;
        }
      }
      if (event.ctrlKey || event.metaKey) {
        const has = lines.includes(task.line);
        setSelected({
          path,
          lines: has ? lines.filter(l => l !== task.line) : [...lines, task.line],
          anchor: task.line,
        });
        return;
      }
      setSelected({ path, lines: [task.line], anchor: task.line });
    };
    const menu = (task: Task, event: MouseEvent): void => {
      event.preventDefault();
      const on = lines.includes(task.line) ? lines : [task.line];
      if (!lines.includes(task.line)) setSelected({ path, lines: [task.line], anchor: task.line });
      const acted = tasks.tasks.filter(t => on.includes(t.line));
      page.menu(
        [
          { label: 'Copy prompt', icon: 'copy', action: () => copy(one.feature, acted) },
          {
            label: acted.length === 1 ? 'Copy id' : 'Copy ids',
            action: () => void page.clipboard(acted.map(t => t.id).join(', ')),
          },
          '-',
          {
            label: 'Mark done',
            icon: 'check',
            disabled: locked ?? acted.every(t => t.done),
            action: () =>
              page.tick(
                path,
                acted.filter(t => !t.done).map(t => t.line),
                true,
              ),
          },
          {
            label: 'Mark open',
            disabled: locked ?? acted.every(t => !t.done),
            action: () =>
              page.tick(
                path,
                acted.filter(t => t.done).map(t => t.line),
                false,
              ),
          },
          '-',
          {
            label: 'Open in tasks.md',
            icon: 'file',
            action: () => open(one.feature.folder, 'Tasks', { source: true, line: task.line }),
          },
          ...((entry: MenuEntry | null | undefined): ('-' | MenuEntry)[] => (entry ? ['-', entry] : []))(
            together?.offer(),
          ),
        ],
        event.clientX,
        event.clientY,
      );
    };
    const row = (task: Task): VNode => (
      <TaskRow
        key={task.line}
        task={task}
        selected={lines.includes(task.line)}
        locked={locked}
        select={event => select(task, event)}
        tick={done => page.tick(path, [task.line], done)}
        menu={event => menu(task, event)}
      />
    );
    const note = locked && !page.locked ? <p class="sk-empty sk-kept">{locked}</p> : '';
    if (!grouped)
      return (
        <div class="sk-tasks">
          {note}
          {shown.map(row)}
        </div>
      );
    return (
      <div class="sk-tasks">
        {note}
        {tasks.phases.map((phase, at) => {
          const all = tasks.tasks.filter(t => t.phase === at);
          const here = shown.filter(t => t.phase === at);
          if (!here.length) return null;
          return (
            <section key={at} class="sk-phase">
              <h4 class="sk-phase-head">
                <span>{phase.title || 'Tasks'}</span>
                <Bar done={all.filter(t => t.done).length} all={all.length} small />
                <span class="sk-count">
                  {all.filter(t => t.done).length}/{all.length}
                </span>
              </h4>
              {here.map(row)}
            </section>
          );
        })}
      </div>
    );
  };

  /* the filters of a list of tasks */
  const taskTools = (tasks: TaskFile | undefined, withPhase: boolean, count: string): VNode => {
    const stories = [...new Set((tasks?.tasks ?? []).map(t => t.story).filter((s): s is string => !!s))];
    return (
      <div class="tb sk-tools">
        <input
          class="in sk-search"
          type="search"
          placeholder="Search tasks"
          aria-label="Search tasks"
          value={look.find}
          onInput={event => setLook({ find: (event.currentTarget as HTMLInputElement).value })}
        />
        <select
          class="in"
          aria-label="Status"
          value={look.status}
          onChange={event => setLook({ status: (event.currentTarget as HTMLSelectElement).value as Look['status'] })}
        >
          <option value="">Open and done</option>
          <option value="open">Open</option>
          <option value="done">Done</option>
        </select>
        {withPhase && tasks ? (
          <select
            class="in"
            aria-label="Phase"
            value={look.phase}
            onChange={event => setLook({ phase: (event.currentTarget as HTMLSelectElement).value })}
          >
            <option value="">Every phase</option>
            {tasks.phases
              .filter(p => p.title)
              .map(p => (
                <option key={p.line} value={p.title}>
                  {p.title}
                </option>
              ))}
          </select>
        ) : (
          ''
        )}
        {stories.length ? (
          <select
            class="in"
            aria-label="User story"
            value={look.story}
            onChange={event => setLook({ story: (event.currentTarget as HTMLSelectElement).value })}
          >
            <option value="">Every story</option>
            {stories.map(s => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        ) : (
          ''
        )}
        <span class="sp" />
        <span class="sk-count" data-count>
          {count}
        </span>
      </div>
    );
  };

  const detail = (one: Known): VNode => {
    const { feature } = one;
    const tabs = TABS.filter(tab => feature.documents.some(d => d.tab === tab));
    const tab: Tab = tabs.includes(look.tab as Tab) ? (look.tab as Tab) : (tabs[0] ?? 'Specification');
    const files = feature.documents.filter(d => d.tab === tab);
    const file: Document | undefined = files.find(d => d.path === look.file) ?? files[0];
    const read = file ? page.read(file.path) : undefined;
    const body = (): VNode => {
      if (!file) return <p class="sk-empty">This feature has no documents yet.</p>;
      if (read === undefined) return <p class="sk-empty">Reading {file.name}</p>;
      if (read === null) return <p class="sk-empty">{file.name} cannot be read.</p>;
      if (tab === 'Tasks' && !look.source && one.tasks) {
        const shown = one.tasks.tasks.length;
        return (
          <>
            {taskTools(one.tasks, true, `${one.done} of ${counted(shown, 'task')} done`)}
            {taskList(one, file.path, true)}
          </>
        );
      }
      if (look.source || !file.markdown) return <Source text={read.text} line={look.line} highlight={page.highlight} />;
      return <Reading key={file.path} text={read.text} path={file.path} follow={follow} />;
    };
    return (
      <div class="sk-page sk-detail" data-open={feature.folder}>
        <div class="sk-head">
          <button
            class="ib"
            title="All features"
            aria-label="All features"
            onClick={() => setLook({ feature: undefined })}
          >
            {ico('left')}
          </button>
          <span class="sk-num">#{feature.number}</span>
          <h2 class="sk-title">{one.title}</h2>
          <StageChip stage={one.stage} />
          {one.all ? <Bar done={one.done} all={one.all} /> : ''}
        </div>
        <div class="sk-about">
          {one.status ? (
            <div>
              <b>Status</b> {one.status}
            </div>
          ) : (
            ''
          )}
          {one.branch ? (
            <div>
              <b>Branch</b> <code>{one.branch}</code>
            </div>
          ) : (
            ''
          )}
          {one.companion ? (
            <div>
              <b>Companion</b> {[one.companion.step, one.companion.status].filter(Boolean).join(' · ')}
            </div>
          ) : (
            ''
          )}
          <div>
            <b>Folder</b> <code>{feature.folder}/</code>
          </div>
        </div>
        <div class="sk-docbar">
          <TabStrip label="Documents of the feature" inline>
            {tabs.map(name => (
              <TabButton
                key={name}
                on={name === tab}
                choose={() => setLook({ tab: name, file: undefined, source: false, line: undefined })}
              >
                {name}
                {name === 'Tasks' && one.all ? (
                  <span class="sk-count">
                    {' '}
                    {one.done}/{one.all}
                  </span>
                ) : (
                  ''
                )}
              </TabButton>
            ))}
          </TabStrip>
          <span class="sp" />
          {file ? (
            <button
              class={'ib' + (look.source ? ' on' : '')}
              title={look.source ? 'Show it as it reads' : 'Show its text'}
              aria-pressed={!!look.source}
              onClick={() => setLook({ source: !look.source, line: undefined })}
            >
              {ico('code')}
            </button>
          ) : (
            ''
          )}
        </div>
        {files.length > 1 ? (
          <TabStrip label="Files" class="sk-files">
            {files.map(d => (
              <TabButton key={d.path} on={d === file} choose={() => setLook({ file: d.path, line: undefined })}>
                {d.name}
              </TabButton>
            ))}
          </TabStrip>
        ) : (
          ''
        )}
        <div class="sk-body">{body()}</div>
      </div>
    );
  };

  const allTasks = (): VNode => {
    const going = known.filter(one => one.tasks && one.stage !== 'done');
    const open = going.reduce((sum, one) => sum + (one.all - one.done), 0);
    return (
      <div class="sk-page">
        {taskTools(undefined, false, `${counted(open, 'open task')} in ${counted(going.length, 'feature')}`)}
        {going.length ? (
          going.map(one => (
            <section key={one.feature.folder} class="sk-phase">
              <h4 class="sk-phase-head">
                <button
                  class="sk-link"
                  onClick={() => setLook({ view: 'features', feature: one.feature.folder, tab: 'Tasks' })}
                >
                  #{one.feature.number} {one.title}
                </button>
                <Bar done={one.done} all={one.all} small />
                <span class="sk-count">
                  {one.done}/{one.all}
                </span>
              </h4>
              {taskList(one, one.feature.tasks!, false)}
            </section>
          ))
        ) : (
          <p class="sk-empty">No feature has open tasks.</p>
        )}
      </div>
    );
  };

  const constitution = (): VNode => {
    const docs = [project.constitution, ...project.memory].filter((p): p is string => !!p);
    if (!docs.length) return <p class="sk-empty sk-page">This project has no constitution yet.</p>;
    const path = docs.includes(look.file ?? '') ? look.file! : docs[0];
    const read = page.read(path);
    const under = (root ? root + '/' : '') + '.specify/memory/';
    return (
      <div class="sk-page sk-constitution">
        {docs.length > 1 ? (
          <TabStrip label="Documents" class="sk-files">
            {docs.map(one => (
              <TabButton key={one} on={one === path} choose={() => setLook({ file: one })}>
                {one === project.constitution ? 'Constitution' : one.slice(under.length).replace(/\.md$/, '')}
              </TabButton>
            ))}
          </TabStrip>
        ) : (
          ''
        )}
        <div class="sk-body">
          {read === undefined ? (
            <p class="sk-empty">Reading</p>
          ) : read === null ? (
            <p class="sk-empty">{path} cannot be read.</p>
          ) : (
            <Reading key={path} text={read.text} path={path} follow={follow} />
          )}
        </div>
      </div>
    );
  };

  const current = look.feature ? byFolder.get(look.feature) : undefined;
  const shown =
    look.view === 'features' && current
      ? detail(current)
      : look.view === 'features'
        ? features()
        : look.view === 'tasks'
          ? allTasks()
          : look.view === 'constitution'
            ? constitution()
            : overview();

  const keys = (event: KeyboardEvent): void => {
    if ((event.target as HTMLElement).closest('input, select, textarea')) return;
    if (event.key === 'Escape') setSelected({ path: '', lines: [] });
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'c' && selected.lines.length) {
      const one = known.find(k => k.feature.tasks === selected.path);
      if (one?.tasks) {
        event.preventDefault();
        copy(
          one.feature,
          one.tasks.tasks.filter(t => selected.lines.includes(t.line)),
        );
      }
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a' && current?.tasks && look.tab === 'Tasks') {
      event.preventDefault();
      setSelected({ path: current.feature.tasks!, lines: current.tasks.tasks.map(t => t.line) });
    }
  };

  return (
    <div class="tool sk" tabIndex={-1} onKeyDown={keys} onContextMenu={menuOfDesigner}>
      {/* the bar of the views stays where it is while the document area tweens, over the document as the controls of a
         canvas are */}
      <div class="sk-bar-room">
        <Steady>
          <div class="tb sk-nav">
            <TabStrip label="Views" inline>
              {VIEWS.map(([view, label, icon]) => (
                <TabButton
                  key={view}
                  data-view={view}
                  on={look.view === view}
                  choose={() =>
                    setLook({ view, feature: view === 'features' ? undefined : look.feature, file: undefined })
                  }
                >
                  {ico(icon)}
                  {label}
                </TabButton>
              ))}
            </TabStrip>
            <span class="sp" />
            {page.locked ? (
              <span class="sk-locked" title={page.locked}>
                {ico('lock')}
                Read only
              </span>
            ) : (
              ''
            )}
          </div>
        </Steady>
      </div>
      <div class="scroll">{shown}</div>
      {shared ? <PresenceRow presence={shared} follow={id => together?.follow(id)} /> : null}
    </div>
  );
}

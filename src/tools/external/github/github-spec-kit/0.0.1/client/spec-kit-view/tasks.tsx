/* What a list of tasks looks like, with its filters. */
import { KEPT, type Look } from '../opened';
import type { VNode } from 'preact';
import type { Known, SpecKitShown } from '../use-spec-kit-view';
import { Bar, TaskRow } from '../task-row.tsx';
import type { Task, TaskFile } from '../../format/tasks';
import { Dropdown, type MenuEntry } from '../../../../../../../core/client/portal/tool/kit';
import { leading } from '../../../../../../../core/platform/present';

/** The rows of the tasks of a feature, filtered, by phase. */
export function TaskList({
  view,
  one,
  path,
  grouped = false,
}: {
  view: SpecKitShown;
  one: Known;
  path: string;
  grouped?: boolean;
}): VNode | null {
  const { page, look, selected, setSelected, together, open, copy } = view;
  const { tasks } = one;
  if (!tasks) {
    return null;
  }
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
      const [a, b] = leading(
        [order.indexOf(selected.anchor), order.indexOf(task.line)].sort((x, y) => x - y),
        2,
      );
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
    if (!lines.includes(task.line)) {
      setSelected({ path, lines: [task.line], anchor: task.line });
    }
    const acted = tasks.tasks.filter(t => on.includes(t.line));
    page.menu(
      [
        {
          label: 'Copy prompt',
          icon: 'copy',
          action: () => {
            copy(one.feature, acted);
          },
        },
        {
          label: acted.length === 1 ? 'Copy id' : 'Copy ids',
          action: () => void page.clipboard(acted.map(t => t.id).join(', ')),
        },
        '-',
        {
          label: 'Mark done',
          icon: 'check',
          disabled: locked ?? acted.every(t => t.done),
          action: () => {
            page.tick(
              path,
              acted.filter(t => !t.done).map(t => t.line),
              true,
            );
          },
        },
        {
          label: 'Mark open',
          disabled: locked ?? acted.every(t => !t.done),
          action: () => {
            page.tick(
              path,
              acted.filter(t => t.done).map(t => t.line),
              false,
            );
          },
        },
        '-',
        {
          label: 'Open in tasks.md',
          icon: 'file',
          action: () => {
            open(one.feature.folder, 'Tasks', { source: true, line: task.line });
          },
        },
        ...((entry: MenuEntry | null | undefined): Array<'-' | MenuEntry> => (entry ? ['-', entry] : []))(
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
      select={event => {
        select(task, event);
      }}
      tick={done => {
        page.tick(path, [task.line], done);
      }}
      menu={event => {
        menu(task, event);
      }}
    />
  );
  const note = locked && !page.locked ? <p class="sk-empty sk-kept">{locked}</p> : '';
  if (!grouped) {
    return (
      <div class="sk-tasks">
        {note}
        {shown.map(row)}
      </div>
    );
  }
  return (
    <div class="sk-tasks">
      {note}
      {tasks.phases.map((phase, at) => {
        const all = tasks.tasks.filter(t => t.phase === at);
        const here = shown.filter(t => t.phase === at);
        if (!here.length) {
          return null;
        }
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
}

/** The filters of a list of tasks. */
export function TaskTools({
  view,
  tasks,
  withPhase = false,
  count,
}: {
  view: SpecKitShown;
  tasks?: TaskFile | undefined;
  withPhase?: boolean;
  count: string;
}): VNode {
  const { look, setLook } = view;
  const stories = [...new Set((tasks?.tasks ?? []).map(t => t.story).filter((s): s is string => !!s))];
  return (
    <div class="tb sk-tools">
      <input
        class="in sk-search"
        type="search"
        placeholder="Search tasks"
        aria-label="Search tasks"
        value={look.find}
        onInput={event => {
          setLook({ find: event.currentTarget.value });
        }}
      />
      <Dropdown
        aria-label="Status"
        value={look.status}
        onChange={event => {
          setLook({ status: event.currentTarget.value as Look['status'] });
        }}
      >
        <option value="">Open and done</option>
        <option value="open">Open</option>
        <option value="done">Done</option>
      </Dropdown>
      {withPhase && tasks ? (
        <Dropdown
          aria-label="Phase"
          value={look.phase}
          onChange={event => {
            setLook({ phase: event.currentTarget.value });
          }}
        >
          <option value="">Every phase</option>
          {tasks.phases
            .filter(p => p.title)
            .map(p => (
              <option key={p.line} value={p.title}>
                {p.title}
              </option>
            ))}
        </Dropdown>
      ) : (
        ''
      )}
      {stories.length ? (
        <Dropdown
          aria-label="User story"
          value={look.story}
          onChange={event => {
            setLook({ story: event.currentTarget.value });
          }}
        >
          <option value="">Every story</option>
          {stories.map(s => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </Dropdown>
      ) : (
        ''
      )}
      <span class="sp" />
      <span class="sk-count" data-count>
        {count}
      </span>
    </div>
  );
}

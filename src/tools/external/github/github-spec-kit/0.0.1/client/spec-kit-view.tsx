/* What the view of a Spec Kit folder looks like. */
import { KEPT, type Look, type SpecKitPage, VIEWS, counted } from './opened';
import type { VNode } from 'preact';
import { type Known, percent, useSpecKitView } from './use-spec-kit-view';
import { Bar, Card, Reading, Source, StageChip, TaskRow } from './task-row.tsx';
import { type Document, STAGES, type Stage, TABS, type Tab } from './project';
import type { Task, TaskFile } from './tasks';
import {
  type MenuEntry,
  PresenceRow,
  Steady,
  Tab as TabButton,
  TabStrip,
  keyScope,
} from '../../../../../../core/client/common/tool/kit';
import { ico } from '../../../../../ide/ide-symbols/0.0.1/client/public';
import { present } from '../../../../../../core/platform/present';

/* What the Spec Kit tool shows of a project's specifications: the list of features and the one that is selected. */
export function SpecKitView(props: { page: SpecKitPage }): VNode {
  const {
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
  } = useSpecKitView(props);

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
                <Card
                  key={one.feature.folder}
                  known={one}
                  open={() => {
                    open(one.feature.folder);
                  }}
                />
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
      for (const one of list) {
        by.set(one.feature.group ?? '', [...(by.get(one.feature.group ?? '') ?? []), one]);
      }
      return [...by].map(([group, ones]) => (
        <div key={group} class="sk-group">
          {group ? <h4 class="sk-group-name">{group}</h4> : ''}
          <div class="sk-cards">
            {ones.map(one => (
              <Card
                key={one.feature.folder}
                known={one}
                open={() => {
                  open(one.feature.folder);
                }}
              />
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
            onInput={event => {
              setLook({ search: (event.currentTarget as HTMLInputElement).value });
            }}
          />
          <select
            class="in"
            aria-label="Stage"
            value={look.stage}
            onChange={event => {
              setLook({ stage: (event.currentTarget as HTMLSelectElement).value as Stage | '' });
            }}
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
              onChange={event => {
                setLook({ hideDone: (event.currentTarget as HTMLInputElement).checked });
              }}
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
          onInput={event => {
            setLook({ find: (event.currentTarget as HTMLInputElement).value });
          }}
        />
        <select
          class="in"
          aria-label="Status"
          value={look.status}
          onChange={event => {
            setLook({ status: (event.currentTarget as HTMLSelectElement).value as Look['status'] });
          }}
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
            onChange={event => {
              setLook({ phase: (event.currentTarget as HTMLSelectElement).value });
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
          </select>
        ) : (
          ''
        )}
        {stories.length ? (
          <select
            class="in"
            aria-label="User story"
            value={look.story}
            onChange={event => {
              setLook({ story: (event.currentTarget as HTMLSelectElement).value });
            }}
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
      if (!file) {
        return <p class="sk-empty">This feature has no documents yet.</p>;
      }
      if (read === undefined) {
        return <p class="sk-empty">Reading {file.name}</p>;
      }
      if (read === null) {
        return <p class="sk-empty">{file.name} cannot be read.</p>;
      }
      if (tab === 'Tasks' && !look.source && one.tasks) {
        const shown = one.tasks.tasks.length;
        return (
          <>
            {taskTools(one.tasks, true, `${one.done} of ${counted(shown, 'task')} done`)}
            {taskList(one, file.path, true)}
          </>
        );
      }
      if (look.source || !file.markdown) {
        return <Source text={read.text} line={look.line} highlight={page.highlight} />;
      }
      return <Reading key={file.path} text={read.text} path={file.path} follow={follow} />;
    };
    return (
      <div class="sk-page sk-detail" data-open={feature.folder}>
        <div class="sk-head">
          <button
            class="ib"
            title="All features"
            aria-label="All features"
            onClick={() => {
              setLook({ feature: undefined });
            }}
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
                choose={() => {
                  setLook({ tab: name, file: undefined, source: false, line: undefined });
                }}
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
              onClick={() => {
                setLook({ source: !look.source, line: undefined });
              }}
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
              <TabButton
                key={d.path}
                on={d === file}
                choose={() => {
                  setLook({ file: d.path, line: undefined });
                }}
              >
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
                  onClick={() => {
                    setLook({ view: 'features', feature: one.feature.folder, tab: 'Tasks' });
                  }}
                >
                  #{one.feature.number} {one.title}
                </button>
                <Bar done={one.done} all={one.all} small />
                <span class="sk-count">
                  {one.done}/{one.all}
                </span>
              </h4>
              {taskList(one, present(one.feature.tasks, 'one.feature.tasks'), false)}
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
    if (!docs.length) {
      return <p class="sk-empty sk-page">This project has no constitution yet.</p>;
    }
    const path = docs.includes(look.file ?? '') ? present(look.file, 'look.file') : docs[0];
    const read = page.read(path);
    const under = (root ? root + '/' : '') + '.specify/memory/';
    return (
      <div class="sk-page sk-constitution">
        {docs.length > 1 ? (
          <TabStrip label="Documents" class="sk-files">
            {docs.map(one => (
              <TabButton
                key={one}
                on={one === path}
                choose={() => {
                  setLook({ file: one });
                }}
              >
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

  return (
    <div class="tool sk" tabIndex={-1} ref={keyScope(keys)} onContextMenu={menuOfDesigner}>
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
                  choose={() => {
                    setLook({ view, feature: view === 'features' ? undefined : look.feature, file: undefined });
                  }}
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

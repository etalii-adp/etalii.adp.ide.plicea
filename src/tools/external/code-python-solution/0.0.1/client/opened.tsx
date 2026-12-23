/* What a Python solution's designer looks like: the bar of actions at the top, the tabs of its pages under it (Members,
   Dependencies, Output), and the page that is chosen as tables and forms. Everything this draws is worked out in
   opened.ts (usePythonSolution); the bar, the dependencies and the output are library-python's, which the Python Project
   shows too. */
import type { VNode } from 'preact';
import { Tab, TabStrip } from '../../../../../core/client/common/tool/kit';
import { DependenciesPage, OutputPane, RunBar } from '../../../../libraries/library-python/0.0.1/client/public';
import {
  PAGES,
  usePythonSolution,
  useTyped,
  viewWith,
  type PythonSolutionShown,
  type PythonSolutionView,
} from './opened';

const Members = ({ s }: { s: PythonSolutionView }): VNode => {
  const typed = useTyped();
  return (
    <>
      <h3>Members</h3>
      {s.members.length ? (
        <table class="grid python-grid">
          <thead>
            <tr>
              <th>Folder</th>
              <th>Projects</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {s.members.map(row => (
              <tr key={row.path}>
                <td>{row.path}</td>
                <td class="python-projects">
                  {row.projects.length
                    ? row.projects.map(one => (
                        <button
                          key={one.path}
                          type="button"
                          class="lnk"
                          title={one.path}
                          disabled={!one.item}
                          onClick={() => {
                            if (one.item) {
                              s.open(one.item);
                            }
                          }}
                        >
                          {one.name}
                          {one.read.fields?.version ? ` ${one.read.fields.version}` : ''}
                        </button>
                      ))
                    : 'No project of the hierarchy'}
                </td>
                <td>
                  <button
                    type="button"
                    class="btn"
                    disabled={s.m.locked}
                    onClick={() => {
                      s.removeMember(row.path);
                    }}
                  >
                    Remove
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p class="python-none">
          No members yet: add a project of the hierarchy, or a folder such as packages/*, below.
        </p>
      )}
      <form
        class="python-add"
        onSubmit={event => {
          event.preventDefault();
          s.addMember(typed.chosen);
          typed.choose('');
        }}
      >
        <select
          class="in"
          aria-label="Project to add"
          value={typed.chosen}
          disabled={s.m.locked || !s.addable.length}
          onChange={event => {
            typed.choose(event.currentTarget.value);
          }}
        >
          <option value="">{s.addable.length ? 'Choose a project' : 'Every project of the hierarchy is in it'}</option>
          {s.addable.map(one => (
            <option key={one.item.id} value={one.folder}>
              {one.item.name} ({one.folder})
            </option>
          ))}
        </select>
        <button type="submit" class="btn" disabled={s.m.locked || !typed.chosen}>
          Add Project
        </button>
      </form>
      <form
        class="python-add"
        onSubmit={event => {
          event.preventDefault();
          s.addMember(typed.path);
          typed.setPath('');
        }}
      >
        <input
          class="in"
          aria-label="Folder of the new member"
          placeholder="As packages/* or tools/import"
          value={typed.path}
          disabled={s.m.locked}
          onInput={event => {
            typed.setPath(event.currentTarget.value);
          }}
        />
        <button type="submit" class="btn" disabled={s.m.locked || !typed.path.trim()}>
          Add Folder
        </button>
      </form>
    </>
  );
};

export const PythonSolution = (props: PythonSolutionShown): VNode => {
  const s = usePythonSolution(props);
  const { d, m } = s;
  if (!m.read) {
    return <div class="tool python"></div>;
  }
  return (
    <div class="tool python">
      <RunBar d={d} />
      <TabStrip label="Solution">
        {PAGES.map(page => (
          <Tab
            key={page}
            on={d.page === page}
            choose={() => {
              d.choosePage(page);
            }}
          >
            {page}
          </Tab>
        ))}
      </TabStrip>
      {d.page === 'Output' ? (
        <OutputPane lines={d.runs.output} clear={d.runs.clear} />
      ) : (
        <div class="scroll">
          <div class="form">
            {m.unreadable ? (
              <p class="python-none">{m.unreadable} Open it as text to put it right.</p>
            ) : d.page === 'Members' ? (
              <Members s={s} />
            ) : (
              <DependenciesPage m={m} />
            )}
          </div>
        </div>
      )}
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ PythonSolution });

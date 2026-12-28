/* What a Python solution's designer looks like: the bar of actions at the top, the tabs of its pages under it (Members,
   Dependencies), and the page that is chosen as tables and forms. Everything this draws is worked out in
   opened.ts (usePythonSolution); the bar, the dependencies and the output are library-python's, which the Python Project
   shows too. */
import { Dropdown } from '../../../../../core/client/portal/tool/kit';
import type { VNode } from 'preact';
import {
  AddButton,
  CodeDesigner,
  Note,
  RemoveButton,
  Listing,
} from '../../../../libraries/library-code-designer/0.0.1/client/public';
import { DependenciesPage, RunBar } from '../../../../libraries/library-python/0.0.1/client/public';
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
      <Listing columns={['name', 'value', 'act']}>
        {s.members.length ? (
          <table class="grid cd-grid">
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
                  <td class="cd-links">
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
                    <RemoveButton
                      name={row.path}
                      disabled={s.m.locked}
                      remove={() => {
                        s.removeMember(row.path);
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Note>No members yet: add a project of the hierarchy, or a folder such as packages/*, below.</Note>
        )}
        <form
          class="cd-add"
          onSubmit={event => {
            event.preventDefault();
            s.addMember(typed.chosen);
            typed.choose('');
          }}
        >
          <Dropdown
            class="cd-wide"
            aria-label="Project to add"
            value={typed.chosen}
            disabled={s.m.locked || !s.addable.length}
            onChange={event => {
              typed.choose(event.currentTarget.value);
            }}
          >
            <option value="">
              {s.addable.length ? 'Choose a project' : 'Every project of the hierarchy is in it'}
            </option>
            {s.addable.map(one => (
              <option key={one.item.id} value={one.folder}>
                {one.item.name} ({one.folder})
              </option>
            ))}
          </Dropdown>
          <AddButton what="project" disabled={s.m.locked || !typed.chosen} />
        </form>
        <form
          class="cd-add"
          onSubmit={event => {
            event.preventDefault();
            s.addMember(typed.path);
            typed.setPath('');
          }}
        >
          <input
            class="in cd-wide"
            aria-label="Folder of the new member"
            placeholder="As packages/* or tools/import"
            value={typed.path}
            disabled={s.m.locked}
            onInput={event => {
              typed.setPath(event.currentTarget.value);
            }}
          />
          <AddButton what="folder" disabled={s.m.locked || !typed.path.trim()} />
        </form>
      </Listing>
    </>
  );
};

export const PythonSolution = (props: PythonSolutionShown): VNode => {
  const s = usePythonSolution(props);
  const { d, m } = s;
  if (!m.read) {
    return <div class="tool cd python"></div>;
  }
  return (
    <CodeDesigner
      tool="python"
      bar={<RunBar d={d} />}
      label="Solution"
      pages={PAGES}
      page={d.page}
      choosePage={d.choosePage}
      unreadable={m.unreadable}
    >
      {d.page === 'Members' ? <Members s={s} /> : <DependenciesPage m={m} />}
    </CodeDesigner>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ PythonSolution });

/* What a Node.js solution's designer looks like: the bar of actions at the top, the tabs of its pages under it
   (Workspaces, Package, Scripts, Dependencies), and the page that is chosen as tables and forms, the way
   WebStorm and Visual Studio Code show a package.json and its workspaces. A field is set when it is left or its choice
   changes. Everything this draws is worked out in opened.ts (useNodeSolution); the pages Package, Scripts and
   Dependencies are library-nodejs's, which the Node.js Project shows too. */
import { Dropdown } from '../../../../../core/client/portal/tool/kit';
import type { VNode } from 'preact';
import {
  AddButton,
  CodeDesigner,
  Note,
  RemoveButton,
  Listing,
} from '../../../../libraries/library-code-designer/0.0.1/client/public';
import {
  DependenciesPage,
  PackagePage,
  RunBar,
  ScriptsPage,
} from '../../../../libraries/library-nodejs/0.0.1/client/public';
import { PAGES, useNodeSolution, useTyped, viewWith, type NodeSolutionShown, type NodeSolutionView } from './opened';

const Workspaces = ({ s }: { s: NodeSolutionView }): VNode => {
  const typed = useTyped();
  return (
    <>
      <h3>Workspaces</h3>
      <Listing columns={['name', 'value', 'act']}>
        {s.workspaces.length ? (
          <table class="grid cd-grid">
            <thead>
              <tr>
                <th>Folder</th>
                <th>Packages</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {s.workspaces.map(row => (
                <tr key={row.path}>
                  <td>{row.path}</td>
                  <td class="cd-links">
                    {row.packages.length
                      ? row.packages.map(one => (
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
                            {one.read.version ? ` ${one.read.version}` : ''}
                          </button>
                        ))
                      : 'No package of the hierarchy'}
                  </td>
                  <td>
                    <RemoveButton
                      name={row.path}
                      disabled={s.p.locked}
                      remove={() => {
                        s.removeWorkspace(row.path);
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Note>No workspaces yet: add a package of the hierarchy, or a folder such as packages/*, below.</Note>
        )}
        <form
          class="cd-add"
          onSubmit={event => {
            event.preventDefault();
            s.addWorkspace(typed.chosen);
            typed.choose('');
          }}
        >
          <Dropdown
            class="cd-wide"
            aria-label="Package to add"
            value={typed.chosen}
            disabled={s.p.locked || !s.addable.length}
            onChange={event => {
              typed.choose(event.currentTarget.value);
            }}
          >
            <option value="">
              {s.addable.length ? 'Choose a package' : 'Every package of the hierarchy is in it'}
            </option>
            {s.addable.map(one => (
              <option key={one.item.id} value={one.folder}>
                {one.item.name} ({one.folder})
              </option>
            ))}
          </Dropdown>
          <AddButton what="package" disabled={s.p.locked || !typed.chosen} />
        </form>
        <form
          class="cd-add"
          onSubmit={event => {
            event.preventDefault();
            s.addWorkspace(typed.path);
            typed.setPath('');
          }}
        >
          <input
            class="in cd-wide"
            aria-label="Folder of the new workspace"
            placeholder="As packages/* or apps/web"
            value={typed.path}
            disabled={s.p.locked}
            onInput={event => {
              typed.setPath(event.currentTarget.value);
            }}
          />
          <AddButton what="folder" disabled={s.p.locked || !typed.path.trim()} />
        </form>
      </Listing>
    </>
  );
};

export const NodeSolution = (props: NodeSolutionShown): VNode => {
  const s = useNodeSolution(props);
  if (!s.p.read) {
    return <div class="tool cd nodejs"></div>;
  }
  return (
    <CodeDesigner
      tool="nodejs"
      bar={<RunBar runs={s.runs} scripts={s.scripts} script={s.script} choose={s.chooseScript} run={s.run} />}
      label="Solution"
      pages={PAGES}
      page={s.page}
      choosePage={s.choosePage}
      unreadable={s.p.unreadable}
    >
      {s.page === 'Workspaces' ? (
        <Workspaces s={s} />
      ) : s.page === 'Package' ? (
        <PackagePage p={s.p} />
      ) : s.page === 'Scripts' ? (
        <ScriptsPage p={s.p} run={s.runOwn} />
      ) : (
        <DependenciesPage p={s.p} />
      )}
    </CodeDesigner>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ NodeSolution });

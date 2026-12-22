/* What a Node.js solution's designer looks like: the bar of actions at the top, the tabs of its pages under it
   (Workspaces, Package, Scripts, Dependencies, Output), and the page that is chosen as tables and forms, the way
   WebStorm and Visual Studio Code show a package.json and its workspaces. A field is set when it is left or its choice
   changes. Everything this draws is worked out in opened.ts (useNodeSolution); the pages Package, Scripts and
   Dependencies are library-nodejs's, which the Node.js Project shows too. */
import type { VNode } from 'preact';
import { Tab, TabStrip } from '../../../../../core/client/common/tool/kit';
import {
  DependenciesPage,
  OutputPane,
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
      {s.workspaces.length ? (
        <table class="grid node-grid">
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
                <td class="node-packages">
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
                  <button
                    type="button"
                    class="btn"
                    disabled={s.p.locked}
                    onClick={() => {
                      s.removeWorkspace(row.path);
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
        <p class="node-none">
          No workspaces yet: add a package of the hierarchy, or a folder such as packages/*, below.
        </p>
      )}
      <form
        class="node-add"
        onSubmit={event => {
          event.preventDefault();
          s.addWorkspace(typed.chosen);
          typed.choose('');
        }}
      >
        <select
          class="in"
          aria-label="Package to add"
          value={typed.chosen}
          disabled={s.p.locked || !s.addable.length}
          onChange={event => {
            typed.choose(event.currentTarget.value);
          }}
        >
          <option value="">{s.addable.length ? 'Choose a package' : 'Every package of the hierarchy is in it'}</option>
          {s.addable.map(one => (
            <option key={one.item.id} value={one.folder}>
              {one.item.name} ({one.folder})
            </option>
          ))}
        </select>
        <button type="submit" class="btn" disabled={s.p.locked || !typed.chosen}>
          Add Package
        </button>
      </form>
      <form
        class="node-add"
        onSubmit={event => {
          event.preventDefault();
          s.addWorkspace(typed.path);
          typed.setPath('');
        }}
      >
        <input
          class="in"
          aria-label="Folder of the new workspace"
          placeholder="As packages/* or apps/web"
          value={typed.path}
          disabled={s.p.locked}
          onInput={event => {
            typed.setPath(event.currentTarget.value);
          }}
        />
        <button type="submit" class="btn" disabled={s.p.locked || !typed.path.trim()}>
          Add Folder
        </button>
      </form>
    </>
  );
};

export const NodeSolution = (props: NodeSolutionShown): VNode => {
  const s = useNodeSolution(props);
  if (!s.p.read) {
    return <div class="tool nodejs"></div>;
  }
  return (
    <div class="tool nodejs">
      <RunBar runs={s.runs} scripts={s.scripts} script={s.script} choose={s.chooseScript} run={s.run} />
      <TabStrip label="Solution">
        {PAGES.map(page => (
          <Tab
            key={page}
            on={s.page === page}
            choose={() => {
              s.choosePage(page);
            }}
          >
            {page}
          </Tab>
        ))}
      </TabStrip>
      {s.page === 'Output' ? (
        <OutputPane lines={s.runs.output} clear={s.runs.clear} />
      ) : (
        <div class="scroll">
          <div class="form">
            {s.p.unreadable ? (
              <p class="node-none">{s.p.unreadable} Open it as text to put it right.</p>
            ) : s.page === 'Workspaces' ? (
              <Workspaces s={s} />
            ) : s.page === 'Package' ? (
              <PackagePage p={s.p} />
            ) : s.page === 'Scripts' ? (
              <ScriptsPage p={s.p} run={s.runOwn} />
            ) : (
              <DependenciesPage p={s.p} />
            )}
          </div>
        </div>
      )}
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ NodeSolution });

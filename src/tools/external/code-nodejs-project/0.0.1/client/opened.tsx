/* What a Node.js project's designer looks like: the bar of actions at the top, the tabs of its pages under it (Package,
   Scripts, Dependencies, Output), and the page that is chosen as tables and forms, the way WebStorm and Visual Studio
   Code show a package.json. A field is set when it is left or its choice changes. Everything this draws is worked out in
   opened.ts (useNodeProject); the pages are library-nodejs's, which the Node.js Solution shows too. */
import type { VNode } from 'preact';
import { Tab, TabStrip } from '../../../../../core/client/common/tool/kit';
import {
  DependenciesPage,
  OutputPane,
  PackagePage,
  RunBar,
  ScriptsPage,
} from '../../../../libraries/library-nodejs/0.0.1/client/public';
import { PAGES, useNodeProject, viewWith, type NodeProjectShown } from './opened';

export const NodeProject = (props: NodeProjectShown): VNode => {
  const s = useNodeProject(props);
  if (!s.p.read) {
    return <div class="tool nodejs"></div>;
  }
  return (
    <div class="tool nodejs">
      <RunBar runs={s.runs} scripts={s.scripts} script={s.script} choose={s.chooseScript} run={s.run} />
      <TabStrip label="Package">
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
export const view = viewWith({ NodeProject });

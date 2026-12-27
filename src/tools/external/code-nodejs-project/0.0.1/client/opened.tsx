/* What a Node.js project's designer looks like: the bar of actions at the top, the tabs of its pages under it (Package,
   Scripts, Dependencies), and the page that is chosen as tables and forms, the way WebStorm and Visual Studio
   Code show a package.json. A field is set when it is left or its choice changes. Everything this draws is worked out in
   opened.ts (useNodeProject); the pages are library-nodejs's, which the Node.js Solution shows too. */
import type { VNode } from 'preact';
import { CodeDesigner } from '../../../../libraries/library-code-designer/0.0.1/client/public';
import {
  DependenciesPage,
  PackagePage,
  RunBar,
  ScriptsPage,
} from '../../../../libraries/library-nodejs/0.0.1/client/public';
import { PAGES, useNodeProject, viewWith, type NodeProjectShown } from './opened';

export const NodeProject = (props: NodeProjectShown): VNode => {
  const s = useNodeProject(props);
  if (!s.p.read) {
    return <div class="tool cd nodejs"></div>;
  }
  return (
    <CodeDesigner
      tool="nodejs"
      bar={<RunBar runs={s.runs} scripts={s.scripts} script={s.script} choose={s.chooseScript} run={s.run} />}
      label="Package"
      pages={PAGES}
      page={s.page}
      choosePage={s.choosePage}
      unreadable={s.p.unreadable}
    >
      {s.page === 'Package' ? (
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
export const view = viewWith({ NodeProject });

/* What a Python project's designer looks like: the bar of actions at the top, the tabs of its pages under it (Project,
   Dependencies, Programs), and the page that is chosen as tables and forms. A field is set when it is left.
   Everything this draws is worked out in opened.ts (usePythonProject); the bar and the pages are
   library-python's, some of which the Python solution shows too. */
import type { VNode } from 'preact';
import { CodeDesigner } from '../../../../libraries/library-code-designer/0.0.1/client/public';
import {
  DependenciesPage,
  FieldsPage,
  ProgramsPage,
  RunBar,
} from '../../../../libraries/library-python/0.0.1/client/public';
import { PAGES, usePythonProject, viewWith, type PythonProjectShown } from './opened';

export const PythonProject = (props: PythonProjectShown): VNode => {
  const { d, m } = usePythonProject(props);
  if (!m.read) {
    return <div class="tool cd python"></div>;
  }
  return (
    <CodeDesigner
      tool="python"
      bar={<RunBar d={d} />}
      label="Project"
      pages={PAGES}
      page={d.page}
      choosePage={d.choosePage}
      unreadable={m.unreadable}
    >
      {d.page === 'Project' ? (
        <FieldsPage m={m} fields={m.read.fields ?? {}} />
      ) : d.page === 'Dependencies' ? (
        <DependenciesPage m={m} />
      ) : (
        <ProgramsPage m={m} />
      )}
    </CodeDesigner>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ PythonProject });

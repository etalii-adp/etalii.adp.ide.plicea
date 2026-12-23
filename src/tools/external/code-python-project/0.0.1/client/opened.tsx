/* What a Python project's designer looks like: the bar of actions at the top, the tabs of its pages under it (Project,
   Dependencies, Programs, Output), and the page that is chosen as tables and forms. A field is set when it is left.
   Everything this draws is worked out in opened.ts (usePythonProject); the bar, the pages and the output are
   library-python's, some of which the Python Solution shows too. */
import type { VNode } from 'preact';
import { Tab, TabStrip } from '../../../../../core/client/common/tool/kit';
import {
  DependenciesPage,
  FieldsPage,
  OutputPane,
  ProgramsPage,
  RunBar,
} from '../../../../libraries/library-python/0.0.1/client/public';
import { PAGES, usePythonProject, viewWith, type PythonProjectShown } from './opened';

export const PythonProject = (props: PythonProjectShown): VNode => {
  const { d, m } = usePythonProject(props);
  if (!m.read) {
    return <div class="tool python"></div>;
  }
  return (
    <div class="tool python">
      <RunBar d={d} />
      <TabStrip label="Project">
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
            ) : d.page === 'Project' ? (
              <FieldsPage m={m} fields={m.read.fields ?? {}} />
            ) : d.page === 'Dependencies' ? (
              <DependenciesPage m={m} />
            ) : (
              <ProgramsPage m={m} />
            )}
          </div>
        </div>
      )}
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ PythonProject });

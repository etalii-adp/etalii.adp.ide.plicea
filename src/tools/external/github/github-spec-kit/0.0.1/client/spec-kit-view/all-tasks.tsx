/* What the open tasks of a project look like. */
import { counted } from '../opened';
import type { VNode } from 'preact';
import { Bar } from '../task-row.tsx';
import { present } from '../../../../../../../core/platform/present';
import type { SpecKitShown } from '../use-spec-kit-view';
import { TaskList, TaskTools } from './tasks.tsx';

/** The open tasks of every feature. */
export function AllTasks({ view }: { view: SpecKitShown }): VNode {
  const { setLook, known } = view;
  const going = known.filter(one => one.tasks && one.stage !== 'done');
  const open = going.reduce((sum, one) => sum + (one.all - one.done), 0);
  return (
    <div class="sk-page">
      <TaskTools view={view} count={`${counted(open, 'open task')} in ${counted(going.length, 'feature')}`} />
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
            <TaskList view={view} one={one} path={present(one.feature.tasks, 'one.feature.tasks')} />
          </section>
        ))
      ) : (
        <p class="sk-empty">No feature has open tasks.</p>
      )}
    </div>
  );
}

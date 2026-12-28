/* What the totals of a Spec Kit project look like. */
import type { VNode } from 'preact';
import { type SpecKitShown, percent } from '../use-spec-kit-view';
import { Bar, Card } from '../task-row.tsx';

/** The totals of a project, and its latest features. */
export function Overview({ view }: { view: SpecKitShown }): VNode {
  const { root, project, known, open, totals, doneFeatures, inProgress } = view;
  return (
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
}

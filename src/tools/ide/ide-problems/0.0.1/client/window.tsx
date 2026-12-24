/* What the Problems tool window looks like: a button per severity that shows or hides its problems, and the
   problems. */
import type { VNode } from 'preact';
import { type Item, type Severity, type ShownProblem, pressKeys } from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../ide-symbols/0.0.1/client/public';
import { severities, look } from './window-shared';

/* shown says which severities show; a problem is named by its place among the ones that were found. A problem of the
   project's files names the files it touches, and offers what repairs it. */
export const Problems = ({
  found,
  shown,
  where,
  toggle,
  open,
  act,
}: {
  found: readonly ShownProblem[];
  shown: Readonly<Record<Severity, boolean>>;
  /* the levels an item is under, from the root's child down */
  where: (item: Item) => readonly string[];
  toggle: (severity: Severity) => void;
  open: (problem: number) => void;
  act: (problem: number) => void;
}): VNode => (
  <>
    <div class="prb-bar">
      {severities.map(severity => (
        <button
          data-s={severity}
          class={shown[severity] ? 'on' : ''}
          onClick={() => {
            toggle(severity);
          }}
        >
          {ico(look[severity][0], 'c-' + look[severity][1])}
          {`${found.filter(problem => problem.severity === severity).length} ${severity === 'info' ? 'notes' : severity + 's'}`}
        </button>
      ))}
    </div>
    <div class="prb">
      {found.map((problem, i) =>
        shown[problem.severity] ? (
          <button
            data-i={i}
            onClick={() => {
              open(i);
            }}
          >
            {ico(look[problem.severity][0], 'c-' + look[problem.severity][1])}
            <span>
              {problem.message}
              {problem.toolCode ? <code class="code"> {problem.toolCode}</code> : ''}
              {problem.foundBy ? <small class="by"> {problem.foundBy}</small> : ''}
              <small>{where(problem.item).join(' › ')}</small>
              {problem.paths.length ? <small class="files mono">{problem.paths.join('  ')}</small> : ''}
            </span>
            {problem.action || problem.step ? (
              /* a button in a button is none: it is a part of the row that takes the click for itself */
              <span
                class="btn act"
                role="button"
                tabIndex={0}
                onClick={event => {
                  event.stopPropagation();
                  act(i);
                }}
                onKeyDown={pressKeys(() => {
                  act(i);
                })}
              >
                {(problem.action ?? problem.step)?.label}
              </span>
            ) : (
              ''
            )}
          </button>
        ) : (
          ''
        ),
      )}
    </div>
  </>
);

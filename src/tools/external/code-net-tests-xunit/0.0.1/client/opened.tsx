/* What the Tests view looks like: a bar of actions (Run All, Run Failed, Run Chosen, Refresh, and Failed Only), the
   counts of what the tests came to, the tree of projects, classes and tests, each with the mark of what it came to and
   how long it took, and below it the test that is chosen: its full name, its message, its stack trace and its output.
   Everything this draws is worked out in opened.ts (useTests). */
import type { VNode } from 'preact';
import type { Item, ToolHost } from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { tookOf, useTests, viewWith, type TestRow } from './opened';
import { present } from '../../../../../core/platform/present';

/* the mark of what a test came to, and what it says */
const MARKS: Record<string, readonly [icon: string, cls: string, said: string]> = {
  passed: ['check', 'c-green', 'Passed'],
  failed: ['x', 'c-red', 'Failed'],
  skipped: ['minus', 'c-yellow', 'Skipped'],
  'not run': ['clock', 'c-muted', 'Not run'],
  running: ['reload', 'c-blue', 'Running'],
};
const Mark = ({ came }: { came: string }): VNode => {
  const [icon, cls, said] = MARKS[came] ?? present(MARKS['not run'], "MARKS['not run']");
  return (
    <span class="xt-mark" title={said} aria-label={said}>
      {ico(icon, cls)}
    </span>
  );
};

const Row = ({ row, on, pick, open }: { row: TestRow; on: boolean; pick: () => void; open: () => void }): VNode => (
  <div
    class={'xt-row xt-' + row.kind + (on ? ' on' : '')}
    role="treeitem"
    aria-selected={on}
    tabIndex={on ? 0 : -1}
    onClick={pick}
    onDblClick={open}
  >
    <Mark came={row.kind === 'test' ? row.came.outcome : row.came} />
    <span class="xt-label">{row.label}</span>
    {row.kind === 'class' ? <span class="xt-dim">{row.namespace}</span> : null}
    {row.kind === 'test' && row.test.skip ? <span class="xt-dim">{row.test.skip}</span> : null}
    {row.kind === 'test' && row.came.ms ? <span class="xt-took">{tookOf(row.came.ms)}</span> : null}
  </div>
);

export const Tests = ({ item, host }: { item: Item; host: ToolHost }): VNode => {
  const t = useTests({ item, host });
  return (
    <div class="tool xt">
      <div class="net-bar" role="toolbar" aria-label="Tests">
        <button type="button" class="btn" disabled={t.testing || !t.total} onClick={t.runAll}>
          {ico('play', 'c-green')}
          Run All
        </button>
        <button type="button" class="btn" disabled={t.testing || !t.counts.failed} onClick={t.runFailed}>
          {ico('play', 'c-red')}
          Run Failed
        </button>
        <button type="button" class="btn" disabled={!t.canRunChosen} onClick={t.runChosen}>
          {ico('play')}
          Run Chosen
        </button>
        <button type="button" class="btn" disabled={t.finding} onClick={t.refresh}>
          {ico('reload')}
          Refresh
        </button>
        <label class="xt-only">
          <input type="checkbox" checked={t.onlyFailed} onChange={t.toggleFailed} />
          Failed only
        </label>
        <span class="net-doing" aria-live="polite">
          {t.testing ? 'Testing' : t.finding ? 'Finding tests' : ''}
        </span>
      </div>
      <div class="xt-counts">
        <span>{t.total} tests</span>
        <span class="c-green">{t.counts.passed} passed</span>
        <span class="c-red">{t.counts.failed} failed</span>
        <span class="c-yellow">{t.counts.skipped} skipped</span>
        <span>{t.counts['not run']} not run</span>
        {t.ms ? <span>{tookOf(t.ms)}</span> : null}
      </div>
      <div class="scroll xt-tree" role="tree" aria-label="Tests">
        {t.rows.length ? (
          t.rows.map(row => (
            <Row
              key={row.key}
              row={row}
              on={t.picked === row.key}
              pick={() => {
                t.pick(row.key);
              }}
              open={() => {
                if (row.kind === 'test') {
                  t.open(row);
                }
              }}
            />
          ))
        ) : (
          <p class="xt-none">
            {t.finding
              ? 'Looking for tests'
              : t.refused
                ? t.refused
                : t.onlyFailed
                  ? 'No test failed.'
                  : 'No xUnit tests here: add a project of tests (an xUnit project) to the solution, or write a [Fact] in one.'}
          </p>
        )}
      </div>
      {t.chosen ? (
        <div class="xt-details">
          <div class="xt-name">
            <Mark came={t.chosen.came.outcome} />
            {t.chosen.test.fullName}
          </div>
          {t.chosen.came.results.length ? (
            t.chosen.came.results.map(result => (
              <div key={result.name} class="xt-result">
                {present(t.chosen, 't.chosen').came.results.length > 1 ? (
                  <div class="xt-case">
                    <Mark came={result.outcome} />
                    {result.name.slice(present(t.chosen, 't.chosen').test.fullName.length) || result.name}{' '}
                    {tookOf(result.ms)}
                  </div>
                ) : null}
                {result.message ? <pre class="xt-message">{result.message}</pre> : null}
                {result.stack ? <pre class="xt-stack">{result.stack}</pre> : null}
                {result.output ? <pre class="xt-output">{result.output}</pre> : null}
              </div>
            ))
          ) : (
            <p class="xt-none">It has not run yet.</p>
          )}
        </div>
      ) : null}
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ Tests });

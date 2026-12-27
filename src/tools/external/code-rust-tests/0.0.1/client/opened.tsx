/* What the Tests view of Rust looks like: a bar of actions (Run All, Run Failed, Run Chosen, Refresh, and Failed Only),
   the counts of what the tests came to and how long they took, the tree of crates, files and tests, each with the mark
   of what it came to, and below it the test that is chosen: its full name, where it panicked, its message and what it
   wrote. Everything this draws is worked out in opened.ts (useTests). */
import type { VNode } from 'preact';
import { ActionBar } from '../../../../libraries/library-code-designer/0.0.1/client/public';
import type { Item, ToolHost } from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { markOf, tookOf, useTests, viewWith, type TestRow } from './opened';
import { nonEmpty } from '../../../../../core/platform/present';

const Mark = ({ came }: { came: string }): VNode => {
  const [icon, cls, said] = markOf(came);
  return (
    <span class="rt-mark" title={said} aria-label={said}>
      {ico(icon, cls)}
    </span>
  );
};

const Row = ({ row, on, pick, open }: { row: TestRow; on: boolean; pick: () => void; open: () => void }): VNode => (
  <div
    class={'rt-row rt-' + row.kind + (on ? ' on' : '')}
    role="treeitem"
    aria-selected={on}
    tabIndex={on ? 0 : -1}
    onClick={pick}
    onDblClick={open}
  >
    <Mark came={row.kind === 'test' ? row.came.outcome : row.came} />
    <span class="rt-label">{row.label}</span>
    {row.kind === 'file' && row.folder ? <span class="rt-dim">{row.folder}</span> : null}
    {row.kind === 'test' && row.test.skip ? <span class="rt-dim">{row.test.skip}</span> : null}
  </div>
);

export const Tests = ({ item, host }: { item: Item; host: ToolHost }): VNode => {
  const t = useTests({ item, host });
  return (
    <div class="tool rt">
      <ActionBar label="Tests" doing={t.testing ? 'Testing' : t.finding ? 'Finding tests' : ''}>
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
        <label class="rt-only">
          <input type="checkbox" checked={t.onlyFailed} onChange={t.toggleFailed} />
          Failed only
        </label>
      </ActionBar>
      <div class="rt-counts">
        <span>{t.total} tests</span>
        <span class="c-green">{t.counts.passed} passed</span>
        <span class="c-red">{t.counts.failed} failed</span>
        <span class="c-yellow">{t.counts.skipped} ignored</span>
        <span>{t.counts['not run']} not run</span>
        {t.ms ? <span>{tookOf(t.ms)}</span> : null}
      </div>
      <div class="scroll rt-tree" role="tree" aria-label="Tests">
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
          <p class="rt-none">
            {t.finding
              ? 'Looking for tests'
              : (nonEmpty(t.refused) ??
                (t.onlyFailed
                  ? 'No test failed.'
                  : 'No tests here: write a function with #[test] in a Rust file of a crate.'))}
          </p>
        )}
      </div>
      {t.chosen ? (
        <div class="rt-details">
          <div class="rt-name">
            <Mark came={t.chosen.came.outcome} />
            {t.chosen.test.fullName}
          </div>
          {t.chosen.came.result ? (
            <div class="rt-result">
              {t.chosen.came.result.place ? <p class="rt-place">{t.chosen.came.result.place}</p> : null}
              {t.chosen.came.result.message ? <pre class="rt-message">{t.chosen.came.result.message}</pre> : null}
              {t.chosen.came.result.output ? <pre class="rt-output">{t.chosen.came.result.output}</pre> : null}
            </div>
          ) : (
            <p class="rt-none">It has not run yet.</p>
          )}
        </div>
      ) : null}
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ Tests });

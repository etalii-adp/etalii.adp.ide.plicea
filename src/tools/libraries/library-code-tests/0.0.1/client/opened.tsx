/* What the Tests view looks like: a bar of actions (Run All, Run Failed, Run Chosen, Refresh, and Failed Only), the
   counts of what the tests came to and how long they took, the tree of projects, files or classes, and tests, each with
   the mark of what it came to and how long it took, and below it the test that is chosen: its full name, and of each of
   its cases where it failed, its message, its stack and what it wrote. Everything this draws is worked out in opened.ts
   (useTests). */
import type { VNode } from 'preact';
import { draw, type Item, type Tool, type ToolHost } from '../../../../../core/client/portal/tool/kit';
import { nonEmpty } from '../../../../../core/platform/present';
import { ActionBar } from '../../../library-code-designer/0.0.1/client/public';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import type { Case, Test, TestLanguage } from './language';
import type { Came, TestLevels } from './levels';
import { markOf, tookOf, useTests, type TestRow } from './opened';

const Mark = ({ came, skipped }: { came: string; skipped?: string | undefined }): VNode => {
  const [icon, cls, word] = markOf(came);
  const said = came === 'skipped' && skipped ? skipped : word;
  return (
    <span class="ct-mark" title={said} aria-label={said}>
      {ico(icon, cls)}
    </span>
  );
};

const RowOf = ({
  row,
  on,
  skipped,
  pick,
  open,
}: {
  row: TestRow<Test, Case>;
  on: boolean;
  skipped?: string | undefined;
  pick: () => void;
  open: () => void;
}): VNode => (
  <div
    class={'ct-row ct-' + row.kind + (on ? ' on' : '')}
    role="treeitem"
    aria-selected={on}
    tabIndex={on ? 0 : -1}
    onClick={pick}
    onDblClick={open}
  >
    <Mark came={row.came.outcome} skipped={skipped} />
    <span class="ct-label">{row.label}</span>
    {row.dim ? <span class="ct-dim">{row.dim}</span> : null}
    {row.kind === 'test' && row.came.ms ? <span class="ct-took">{tookOf(row.came.ms)}</span> : null}
  </div>
);

/* what the test that is chosen came to, each of its cases where it has several */
const Details = ({ name, came, skipped }: { name: string; came: Came<Case>; skipped?: string | undefined }): VNode => (
  <div class="ct-details">
    <div class="ct-name">
      <Mark came={came.outcome} skipped={skipped} />
      {name}
    </div>
    {came.results.map(result => (
      <div key={result.name} class="ct-result">
        {came.results.length > 1 ? (
          <div class="ct-case">
            <Mark came={result.outcome} skipped={skipped} />
            {nonEmpty(result.name.slice(name.length)) ?? result.name} {result.ms ? tookOf(result.ms) : null}
          </div>
        ) : null}
        {result.place ? <p class="ct-place">{result.place}</p> : null}
        {result.message ? <pre class="ct-message">{result.message}</pre> : null}
        {result.stack ? <pre class="ct-stack">{result.stack}</pre> : null}
        {result.output ? <pre class="ct-output">{result.output}</pre> : null}
      </div>
    ))}
    {came.results.length ? null : <p class="ct-none">It has not run yet.</p>}
  </div>
);

/** The Tests view of a language. */
export const testsTool = <One extends Test, Result extends Case>(
  language: TestLanguage<One, Result>,
  tests: TestLevels<One, Result>,
): Tool => {
  const Tests = ({ item, host }: { item: Item; host: ToolHost }): VNode => {
    const t = useTests(language, tests, { item, host });
    return (
      <div class="tool ct">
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
          <label class="ct-only">
            <input type="checkbox" checked={t.onlyFailed} onChange={t.toggleFailed} />
            Failed only
          </label>
        </ActionBar>
        <div class="ct-counts">
          <span>{t.total} tests</span>
          <span class="c-green">{t.counts.passed} passed</span>
          <span class="c-red">{t.counts.failed} failed</span>
          <span class="c-yellow">
            {t.counts.skipped} {(language.skipped ?? 'Skipped').toLowerCase()}
          </span>
          <span>{t.counts['not run']} not run</span>
          {t.ms ? <span>{tookOf(t.ms)}</span> : null}
        </div>
        <div class="scroll ct-tree" role="tree" aria-label="Tests">
          {t.rows.map(row => (
            <RowOf
              key={row.key}
              row={row}
              on={t.picked === row.key}
              skipped={language.skipped}
              pick={() => {
                t.pick(row.key);
              }}
              open={() => {
                t.open(row);
              }}
            />
          ))}
          {t.rows.length ? null : (
            <p class="ct-none">
              {t.finding
                ? 'Looking for tests'
                : (nonEmpty(t.refused) ?? (t.onlyFailed ? 'No test failed.' : language.none))}
            </p>
          )}
        </div>
        {t.chosen ? <Details name={t.chosen.test.fullName} came={t.chosen.came} skipped={language.skipped} /> : null}
      </div>
    );
  };
  return (area, item, host) => {
    draw(area, <Tests key={item.id} item={item} host={host} />);
  };
};

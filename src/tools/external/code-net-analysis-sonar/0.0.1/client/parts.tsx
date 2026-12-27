/* The panels of the Analysis view (opened.tsx puts them together): the page of the overview, the findings with their
   choices, their list and the one that is chosen, the files, the tests and the coverage. What they show is worked out
   in opened.ts and parts.ts. */
import { FileMap, type Of, Outcome, Severity, type V } from './overview.tsx';
import { type AnalysisView, type FileRow, METRICS, type Metric, type TestRow, metricSaid } from './opened';
import { useUncovered } from './use-analysis';
import type { VNode } from 'preact';
import {
  folderSaid,
  isTestLeaf,
  linesSaid,
  outcomeParts,
  testBlockName,
  testColour,
  testOutcome,
  testSaid,
} from './parts';
import { useSeen } from './graph';
import { fileNameOf } from '../model/query';
import { percentSaid, tookSaid } from '../model/report';
import { Halves, More } from './findings.tsx';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { Bars, HeatMap, HeatScale, Pie } from './graph.tsx';

const Ranges = ({ v, one }: V & { one: FileRow }): VNode => {
  const lines = useUncovered(v, one);
  return (
    <p class="sa-ranges">
      {lines.refused ?? (lines.answer ? (lines.answer.lines.length ? 'Lines no test runs:' : '') : 'Reading')}
      {lines.answer?.lines.map(range => (
        <button
          key={range[0]}
          type="button"
          class="lnk"
          onClick={() => {
            v.openAt(one.path, range[0]);
          }}
        >
          {linesSaid(range)}
        </button>
      ))}
    </p>
  );
};
const FileListRow = ({ v, one, metric }: V & { one: FileRow; metric: Metric }): VNode => {
  const on = v.file === one.path;
  const at = useSeen(on);
  return (
    <div ref={at} class={'sa-entry' + (on ? ' on' : '')}>
      <button
        type="button"
        class="sa-row"
        aria-expanded={on}
        title={one.path}
        onClick={() => {
          v.show({ file: on ? undefined : one.path });
        }}
        onDblClick={() => {
          v.openAt(one.path);
        }}
      >
        {one.worst && metric !== 'uncovered' ? <Severity of={one.worst} /> : <span class="sa-sev" />}
        <span class="sa-msg">
          {fileNameOf(one.path)} <em>{folderSaid(one.path)}</em>
        </span>
        {metric === 'uncovered' ? <span class="sa-num">{one.uncovered ?? 0} lines</span> : null}
        <span class="sa-num">
          {metric === 'uncovered' ? percentSaid(one.coverage ?? 0) : metricSaid(one[metric], metric)}
        </span>
      </button>
      {on ? (
        <div class="sa-open">
          <p>
            {one.lines} lines of code, complexity {one.complexity}, {one.duplicated} duplicated lines
            {one.coverage === undefined ? '' : `, ${percentSaid(one.coverage)} covered`}
          </p>
          <div class="sa-acts">
            <button
              type="button"
              class="btn"
              onClick={() => {
                v.openAt(one.path);
              }}
            >
              Open the code
            </button>
            {one.findings ? (
              <button
                type="button"
                class="btn"
                onClick={() => {
                  v.findingsOf({ path: one.path });
                }}
              >
                {one.findings === 1 ? 'Show its finding' : `Show its ${one.findings} findings`}
              </button>
            ) : null}
          </div>
          {one.uncovered ? <Ranges v={v} one={one} /> : null}
        </div>
      ) : null}
    </div>
  );
};

const pickIn =
  (v: AnalysisView) =>
  (path: string, isFolder: boolean): void => {
    v.show(isFolder ? { folder: path } : { file: path });
  };

export const Files = ({ v }: Of): VNode => {
  const { metric } = v;
  const rows = [...v.filesShown].sort(
    (a, b) =>
      (metric === 'uncovered' ? (b.uncovered ?? 0) - (a.uncovered ?? 0) : b[metric] - a[metric]) || b.lines - a.lines,
  );
  return (
    <Halves
      v={v}
      id="sa-sash-files"
      left={<FileMap v={v} metric={metric} pick={pickIn(v)} />}
      right={
        <>
          <div class="sa-list-bar">
            <span>{rows.length} files</span>
            <span class="sa-dim">{METRICS[metric]}, the most first</span>
          </div>
          <div class="scroll">
            {rows.slice(0, v.many).map(one => (
              <FileListRow key={one.path} v={v} one={one} metric={metric} />
            ))}
            <More v={v} of={rows.length} />
          </div>
        </>
      }
    />
  );
};

/* what shows where the last analysis left something out */
const LeftOut = ({ v, says, turn }: V & { says: string; turn: () => void }): VNode => (
  <div class="sa-out">
    <p>{says}</p>
    {v.onlyLooks ? null : (
      <button
        type="button"
        class="btn pri"
        disabled={!!v.state.progress}
        onClick={() => {
          turn();
          v.run();
        }}
      >
        {ico('play')}
        Run with it
      </button>
    )}
  </div>
);

export const Coverage = ({ v, report }: Of): VNode => {
  if (report.totals.coverage === undefined) {
    return (
      <LeftOut
        v={v}
        says={
          report.covered
            ? 'The last analysis measured no coverage: no project of tests here has the package coverlet.collector.'
            : 'The last analysis did not measure the coverage.'
        }
        turn={() => {
          v.setCoverage(true);
        }}
      />
    );
  }
  const lines = v.filesShown.reduce((sum, one) => sum + (one.toCover ?? 0), 0);
  const bare = v.filesShown.reduce((sum, one) => sum + (one.uncovered ?? 0), 0);
  return (
    <Halves
      v={v}
      id="sa-sash-coverage"
      left={<FileMap v={v} metric="uncovered" pick={pickIn(v)} fixed />}
      right={
        <div class="scroll">
          <div class="sa-pair">
            <Pie
              label="Lines a test can run"
              parts={[
                { key: 'run', label: 'Covered', value: lines - bare, colour: 'var(--green)', icon: 'check' },
                { key: 'bare', label: 'Not covered', value: bare, colour: 'var(--red)', icon: 'x' },
              ]}
              middle={lines ? percentSaid((100 * (lines - bare)) / lines) : '-'}
              of="of the lines"
            />
            <div>
              <h4>Files by how much is covered</h4>
              <Bars rows={v.bands.map(one => ({ key: one.label, label: one.label, value: one.count }))} />
            </div>
          </div>
          <div class="sa-list-bar">
            <span>The most lines without a test first</span>
          </div>
          {v.least.slice(0, v.many).map(one => (
            <FileListRow key={one.path} v={v} one={one} metric="uncovered" />
          ))}
          <More v={v} of={v.least.length} />
        </div>
      }
    />
  );
};

const TestListRow = ({ v, one }: V & { one: TestRow }): VNode => {
  const { test } = one;
  const on = v.test === test.name;
  const at = useSeen(on);
  return (
    <div ref={at} class={'sa-entry' + (on ? ' on' : '')}>
      <button
        type="button"
        class="sa-row"
        aria-expanded={on}
        title={test.name}
        onClick={() => {
          v.show({ test: on ? undefined : test.name });
        }}
      >
        <Outcome of={test.outcome} />
        <span class="sa-msg">
          {one.label} <em>{one.of}</em>
        </span>
        <span class="sa-num">{tookSaid(test.ms)}</span>
      </button>
      {on ? (
        <div class="sa-open">
          <p>{test.name}</p>
          {test.message ? <pre>{test.message}</pre> : null}
          {test.stack ? <pre>{test.stack}</pre> : null}
          {test.output ? <pre>{test.output}</pre> : null}
          {test.message || test.output ? null : <p class="sa-dim">It wrote nothing.</p>}
        </div>
      ) : null}
    </div>
  );
};

export const Tests = ({ v, report }: Of): VNode => {
  if (!report.tests) {
    return (
      <LeftOut
        v={v}
        says="The last analysis did not run the tests."
        turn={() => {
          v.setTests(true);
        }}
      />
    );
  }
  const slowest = v.tests.reduce((most, one) => Math.max(most, one.test.ms), 0);
  const all = v.tests.reduce((sum, one) => sum + one.test.ms, 0);
  return (
    <Halves
      v={v}
      id="sa-sash-tests"
      left={
        <>
          <div class="sa-map-bar">
            <div class="seg" role="group" aria-label="Coloured by">
              <button
                type="button"
                class={v.byTime ? '' : 'on'}
                aria-pressed={!v.byTime}
                onClick={() => {
                  v.show({ byTime: false });
                }}
              >
                Result
              </button>
              <button
                type="button"
                class={v.byTime ? 'on' : ''}
                aria-pressed={v.byTime}
                onClick={() => {
                  v.show({ byTime: true });
                }}
              >
                Duration
              </button>
            </div>
            <span class="sa-dim sa-grow">A block is a test, within its class</span>
            {v.byTime ? <HeatScale from={tookSaid(0)} to={tookSaid(slowest)} /> : null}
          </div>
          <HeatMap
            label={v.byTime ? 'Tests by duration' : 'Tests by result'}
            tree={v.testTree}
            colour={testColour(v.byTime, slowest)}
            icon={of =>
              v.byTime ? null : <span style={{ color: testOutcome(of)[1] }}>{ico(testOutcome(of)[0])}</span>
            }
            name={testBlockName}
            said={testSaid}
            pick={of => {
              if (isTestLeaf(of)) {
                v.show({ test: of.leaves[0]?.test.name });
              } else {
                v.filterBy({ text: of.path.replaceAll('/', '.') });
              }
            }}
            picked={v.testsShown.find(one => one.test.name === v.test)?.path}
            none={report.tests.length ? 'No test here.' : 'There are no tests.'}
          />
        </>
      }
      right={
        <div class="scroll">
          <Pie
            label="Tests by result"
            parts={outcomeParts(v.tests)}
            middle={String(v.tests.length)}
            of={`in ${tookSaid(all)}`}
            pick={key => {
              v.show({ outcome: v.outcome === key ? undefined : key });
            }}
            on={v.outcome ? [v.outcome] : []}
          />
          <div class="sa-list-bar">
            <span>
              {v.testsShown.length} of {v.tests.length}
            </span>
            <span class="sa-dim">Those that failed first, then the slowest</span>
          </div>
          {v.testsShown.slice(0, v.many).map(one => (
            <TestListRow key={one.path} v={v} one={one} />
          ))}
          <More v={v} of={v.testsShown.length} />
        </div>
      }
    />
  );
};

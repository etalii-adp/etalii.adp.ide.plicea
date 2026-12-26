/* The panels of the Analysis view (opened.tsx puts them together): the page of the overview, the findings with their
   choices, their list and the one that is chosen, the files, the tests and the coverage. What they show is worked out
   in opened.ts and parts.ts. */
import type { ComponentChildren, VNode } from 'preact';
import { Sash } from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { fileNameOf, ORDERS, type FindingOrder } from '../model/query';
import {
  minutesSaid,
  percentSaid,
  QUALITY_SAID,
  SEVERITY_SAID,
  tookSaid,
  type AnalysisFinding,
  type AnalysisReport,
  type FindingSeverity,
  type RuleBlock,
} from '../model/report';
import { Bars, HeatMap, HeatScale, Pie, Trend } from './graph.tsx';
import { useSeen } from './graph';
import {
  METRICS,
  metricSaid,
  useRule,
  useSource,
  useUncovered,
  type AnalysisView,
  type FileRow,
  type Metric,
  type TestRow,
} from './opened';
import {
  fileColour,
  fileSaid,
  folderSaid,
  isTestLeaf,
  linesSaid,
  mostOf,
  outcomeOf,
  outcomeParts,
  SEVERITY_MARK,
  severityParts,
  stepsTo,
  testBlockName,
  testColour,
  testOutcome,
  testSaid,
} from './parts';

interface V {
  v: AnalysisView;
}
interface Of extends V {
  report: AnalysisReport;
}

const Severity = ({ of }: { of: FindingSeverity }): VNode => (
  <span class="sa-sev" style={{ color: SEVERITY_MARK[of][1] }} title={SEVERITY_SAID[of]} aria-label={SEVERITY_SAID[of]}>
    {ico(SEVERITY_MARK[of][0])}
  </span>
);
const Outcome = ({ of }: { of: string }): VNode => (
  <span class="sa-sev" style={{ color: outcomeOf(of)[1] }} title={outcomeOf(of)[2]} aria-label={outcomeOf(of)[2]}>
    {ico(outcomeOf(of)[0])}
  </span>
);

const Panel = ({
  title,
  beside,
  class: more = '',
  children,
}: {
  title: string;
  beside?: ComponentChildren;
  class?: string;
  children: ComponentChildren;
}): VNode => (
  <section class={'sa-panel ' + more} aria-label={title}>
    <header>
      <h3>{title}</h3>
      {beside}
    </header>
    {children}
  </section>
);

/* the heat map of the files with what it is coloured by, its scale and the folder it is within */
const FileMap = ({
  v,
  metric,
  pick,
  fixed,
}: V & { metric: Metric; pick: (path: string, isFolder: boolean) => void; fixed?: boolean }): VNode => {
  const tree = fixed ? v.codeTree : v.fileTree;
  const most = mostOf(v.files, metric);
  const isCovered = v.report?.totals.coverage !== undefined;
  return (
    <>
      <div class="sa-map-bar">
        {v.folder ? (
          <nav class="sa-path" aria-label="Folder">
            <button type="button" class="lnk" onClick={() => v.show({ folder: '' })}>
              All files
            </button>
            {stepsTo(v.folder).map(one => (
              <span key={one.path}>
                {ico('chev')}
                <button type="button" class="lnk" onClick={() => v.show({ folder: one.path })}>
                  {one.name}
                </button>
              </span>
            ))}
          </nav>
        ) : null}
        {fixed ? null : (
          <select
            class="in"
            aria-label="Coloured by"
            value={metric}
            onChange={event => {
              v.show({ metric: event.currentTarget.value as Metric });
            }}
          >
            {v.metricsHere.map(one => (
              <option key={one} value={one}>
                {METRICS[one]}
              </option>
            ))}
          </select>
        )}
        <span class="sa-dim sa-grow">A block is a file, as large as its lines of code</span>
        <HeatScale from={metricSaid(0, metric)} to={metricSaid(most, metric)} />
      </div>
      <HeatMap
        label={`Files by ${METRICS[metric].toLowerCase()}`}
        tree={tree}
        colour={fileColour(metric, most)}
        name={of => of.name}
        said={of => fileSaid(of, metric, isCovered)}
        pick={of => pick(of.path, of.children.length > 0)}
        picked={v.file}
        none={v.filter.text ? 'No file has this in its path.' : 'No files.'}
      />
    </>
  );
};

const RATED = ['reliability', 'security', 'maintainability'] as const;
const Stat = ({
  label,
  value,
  note,
  mark,
  act,
}: {
  label: string;
  value: string;
  note?: string;
  mark?: VNode;
  act?: () => void;
}): VNode => (
  <button type="button" class="sa-stat" disabled={!act} onClick={act}>
    <span>{label}</span>
    <b>
      {mark}
      {value}
    </b>
    <em>{note}</em>
  </button>
);

const Stats = ({ v, report }: Of): VNode => {
  const { gate, totals } = report;
  const failing = gate.conditions.filter(one => !one.ok);
  const fresh = report.findings.filter(one => one.isNew).length;
  const failed = v.tests.filter(one => one.test.outcome === 'failed').length;
  return (
    <div class="sa-stats">
      <Stat
        label="Quality gate"
        value={gate.status === 'passed' ? 'Passed' : gate.status === 'failed' ? 'Failed' : 'None'}
        mark={
          gate.status === 'passed' ? (
            <span class="c-green">{ico('check')}</span>
          ) : gate.status === 'failed' ? (
            <span class="c-red">{ico('x')}</span>
          ) : undefined
        }
        note={failing.length ? failing.map(one => `${one.metric}: ${one.actual}`).join(', ') : report.server}
      />
      <Stat
        label="Findings"
        value={String(report.found)}
        note={
          report.fixed === undefined
            ? `in ${v.files.filter(one => one.findings).length} files`
            : `${fresh} new, ${report.fixed} gone`
        }
        act={() => v.findingsOf(fresh ? { onlyNew: true } : {})}
      />
      <Stat
        label="Time to fix"
        value={minutesSaid(v.fixTime)}
        note="estimated"
        act={() => v.show({ page: 'Files', metric: 'effort' })}
      />
      {report.tests ? (
        <Stat
          label="Tests"
          value={String(report.tests.length)}
          mark={failed ? <Outcome of="failed" /> : <Outcome of="passed" />}
          note={failed ? `${failed} failed` : 'none failed'}
          act={() => v.show({ page: 'Tests', outcome: failed ? 'failed' : undefined })}
        />
      ) : null}
      {totals.coverage === undefined ? null : (
        <Stat
          label="Coverage"
          value={percentSaid(totals.coverage)}
          note={`${totals.uncovered ?? 0} lines left`}
          act={() => v.show({ page: 'Coverage' })}
        />
      )}
      <Stat
        label="Duplication"
        value={percentSaid(totals.duplication)}
        note="of the lines"
        act={() => v.show({ page: 'Files', metric: 'duplicated' })}
      />
      <Stat
        label="Lines of code"
        value={totals.lines.toLocaleString()}
        note={`in ${report.files.length} files`}
        act={() => v.show({ page: 'Files' })}
      />
    </div>
  );
};

export const Overview = ({ v, report }: Of): VNode => {
  const when = report.history.map(one =>
    new Date(one.at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
  );
  return (
    <div class="sa-overview">
      <Stats v={v} report={report} />
      <Panel title="Files" class="sa-where">
        <FileMap
          v={v}
          metric={v.metric}
          pick={path => {
            v.pickFile(path);
          }}
        />
      </Panel>
      <Panel title="What to do first" class="sa-todo">
        <ol>
          {v.todo.map(one => (
            <li key={one.key}>
              <button type="button" onClick={() => v.lead(one)}>
                <Severity of={one.severity} />
                <span>
                  <b>{one.says}</b>
                  <em>{one.why}</em>
                </span>
              </button>
            </li>
          ))}
        </ol>
        {v.todo.length ? null : <p class="sa-none">Nothing: no findings, and no test that fails.</p>}
      </Panel>
      <Panel title="By severity" class="sa-bad">
        <Pie
          label="Findings by severity"
          parts={severityParts(v.severities)}
          middle={String(v.findings.length)}
          of="findings"
          pick={key => v.findingsOf({ severities: [key as FindingSeverity] })}
        />
      </Panel>
      <Panel title="By quality" class="sa-about">
        <Bars
          rows={v.qualities
            .filter(one => one.key !== 'hotspot' || one.count)
            .map(one => ({
              key: one.key,
              label: QUALITY_SAID[one.key],
              value: one.count,
              lead: (
                <span class="sa-rate" title="The rating of SonarQube, from A to E">
                  {(RATED as readonly string[]).includes(one.key) ? (report.totals.ratings[one.key] ?? '') : ''}
                </span>
              ),
            }))}
          pick={key => v.findingsOf({ qualities: [key as (typeof v.qualities)[number]['key']] })}
        />
      </Panel>
      <Panel title="Rules most often broken" class="sa-rules">
        <Bars
          rows={[...v.rules]
            .sort((a, b) => b.count - a.count)
            .slice(0, 8)
            .map(one => ({
              key: one.rule,
              label: one.name,
              title: `${one.name} (${one.rule})`,
              value: one.count,
              lead: <Severity of={one.severity} />,
            }))}
          pick={key => v.findingsOf({ rules: [key] })}
          none="No rule is broken."
        />
      </Panel>
      {report.history.length > 1 ? (
        <Panel title="Over the analyses" class="sa-over">
          <div class="sa-trends">
            <Trend label="Findings" values={report.history.map(one => one.findings)} when={when} say={String} />
            {report.history.filter(one => one.coverage !== undefined).length > 1 ? (
              <Trend
                label="Coverage"
                values={report.history.map(one => one.coverage)}
                when={when}
                say={percentSaid}
                top={100}
              />
            ) : null}
          </div>
        </Panel>
      ) : null}
    </div>
  );
};

/* a choice of a filter: a box, what it is, and how many it leaves */
const Choice = ({
  on,
  count,
  toggle,
  title,
  children,
}: {
  on: boolean;
  count: number;
  toggle: () => void;
  title?: string;
  children: ComponentChildren;
}): VNode => (
  <label class={'sa-choice' + (count || on ? '' : ' none')} title={title}>
    <input type="checkbox" checked={on} onChange={toggle} />
    {children}
    <em>{count}</em>
  </label>
);

const Choices = ({ v }: V): VNode => (
  <div class="sa-choices" role="group" aria-label="Filters">
    <h4>Severity</h4>
    {v.severities.map(one => (
      <Choice key={one.key} on={one.on} count={one.count} toggle={one.toggle}>
        <Severity of={one.key} />
        <span>{SEVERITY_SAID[one.key]}</span>
      </Choice>
    ))}
    <h4>About</h4>
    {v.qualities.map(one => (
      <Choice key={one.key} on={one.on} count={one.count} toggle={one.toggle}>
        <span>{QUALITY_SAID[one.key]}</span>
      </Choice>
    ))}
    {v.report?.fixed === undefined ? null : (
      <>
        <h4>Since the last analysis</h4>
        <Choice
          on={v.filter.onlyNew ?? false}
          count={v.report.findings.filter(one => one.isNew).length}
          toggle={() => v.filterBy({ onlyNew: !v.filter.onlyNew })}
        >
          <span>New</span>
        </Choice>
      </>
    )}
    <h4>Rule</h4>
    {v.rules.map(one => (
      <Choice
        key={one.rule}
        on={v.filter.rules?.includes(one.rule) ?? false}
        count={one.count}
        title={`${one.name} (${one.rule})`}
        toggle={() => v.toggleRule(one.rule)}
      >
        <span>{one.name}</span>
      </Choice>
    ))}
    {v.tags.length ? <h4>Tag</h4> : null}
    {v.tags.map(one => (
      <Choice key={one.key} on={one.on} count={one.count} toggle={one.toggle}>
        <span>{one.label}</span>
      </Choice>
    ))}
  </div>
);

const FindingRow = ({ v, one }: V & { one: AnalysisFinding }): VNode => {
  const on = v.shown?.key === one.key;
  const at = useSeen(on);
  return (
    <div
      ref={at}
      class={'sa-row' + (on ? ' on' : '')}
      role="option"
      tabindex={-1}
      aria-selected={on}
      onClick={() => v.show({ finding: one.key })}
      onDblClick={() => {
        if (one.path) {
          v.openAt(one.path, one.line);
        }
      }}
    >
      <Severity of={one.severity} />
      <span class="sa-msg">{one.message}</span>
      {one.isNew ? <span class="pill c-blue">New</span> : null}
      <span class="sa-file" title={one.path}>
        {one.path ? fileNameOf(one.path) : 'The project'}
        {one.line ? `:${one.line}` : ''}
      </span>
      <span class="sa-num">{one.effort ? minutesSaid(one.effort) : ''}</span>
    </div>
  );
};

const Block = ({ of }: { of: RuleBlock }): VNode =>
  of.kind === 'code' ? (
    <pre>{of.text}</pre>
  ) : of.kind === 'heading' ? (
    <h5>{of.text}</h5>
  ) : of.kind === 'item' ? (
    <p class="sa-item">{of.text}</p>
  ) : (
    <p>{of.text}</p>
  );

const FindingDetails = ({ v, one }: V & { one: AnalysisFinding }): VNode => {
  const source = useSource(v, one);
  const rule = useRule(v, one.rule);
  return (
    <div class="sa-details">
      <h2>{one.message}</h2>
      <p class="sa-facts">
        <span style={{ color: SEVERITY_MARK[one.severity][1] }}>{ico(SEVERITY_MARK[one.severity][0])}</span>
        {SEVERITY_SAID[one.severity]} · {QUALITY_SAID[one.quality]}
        {one.effort ? ` · about ${minutesSaid(one.effort)} to fix` : ''}
      </p>
      <div class="sa-acts">
        {one.path ? (
          <button type="button" class="btn pri" onClick={() => v.openAt(one.path, one.line)}>
            Open the code
          </button>
        ) : null}
        <button
          type="button"
          class="btn"
          title="Copy this finding as text, to give it to an agent or a colleague"
          onClick={() => v.copy([one])}
        >
          {ico('copy')}
          Copy
        </button>
        {v.onlyLooks ? null : (
          <a class="btn" href={v.sonarAt(one)} target="_blank" rel="noreferrer">
            {ico('external')}
            SonarQube
          </a>
        )}
      </div>
      {one.path ? (
        <p class="sa-where-at" title={one.path}>
          {one.path}
          {one.line ? `:${one.line}` : ''}
        </p>
      ) : null}
      {source.answer ? (
        <pre class="sa-code" aria-label="The code">
          {source.answer.lines.map((line, index) => {
            const at = (source.answer?.from ?? 1) + index;
            return (
              <div key={at} class={at === one.line ? 'on' : undefined}>
                <i>{at}</i>
                {line || ' '}
              </div>
            );
          })}
        </pre>
      ) : source.refused ? (
        <p class="sa-dim">{source.refused}</p>
      ) : null}
      <h4>
        {rule.answer?.name ?? one.rule} <em>{one.rule}</em>
      </h4>
      {rule.answer?.sections.map(section => (
        <section key={section.title}>
          {section.title ? <h4>{section.title}</h4> : null}
          {section.blocks.map((block, index) => (
            <Block key={index} of={block} />
          ))}
        </section>
      ))}
      {rule.refused ? <p class="sa-dim">{rule.refused}</p> : null}
    </div>
  );
};

/* the list at the left and what is chosen of it at the right, with the sash that divides them */
const Halves = ({
  v,
  id,
  left,
  right,
}: V & { id: string; left: ComponentChildren; right: ComponentChildren }): VNode => (
  <div class="sa-halves" style={v.sized}>
    <div class="sa-left">{left}</div>
    <Sash id={id} grab={v.resize} />
    <div class="sa-right">{right}</div>
  </div>
);

const More = ({ v, of }: V & { of: number }): VNode | null =>
  of > v.many ? (
    <button type="button" class="lnk sa-more" onClick={() => v.show({ many: v.many + 200 })}>
      Show {Math.min(200, of - v.many)} more of {of}
    </button>
  ) : null;

export const Findings = ({ v }: Of): VNode => (
  <div class="sa-findings">
    <Choices v={v} />
    <Halves
      v={v}
      id="sa-sash-findings"
      left={
        <>
          <div class="sa-list-bar">
            <span>
              {v.findings.length} of {v.report?.found ?? 0}
            </span>
            <select
              class="in"
              aria-label="Order"
              value={v.order}
              onChange={event => {
                v.show({ order: event.currentTarget.value as FindingOrder });
              }}
            >
              {Object.entries(ORDERS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
            <button
              type="button"
              class="ib"
              title="Copy these findings as text, to give them to an agent or a colleague"
              aria-label="Copy these findings"
              disabled={!v.findings.length}
              onClick={() => v.copy(v.findings)}
            >
              {ico('copy')}
            </button>
          </div>
          <div
            class="scroll sa-list"
            role="listbox"
            aria-label="Findings"
            tabIndex={0}
            onKeyDown={event => {
              const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
              const next = v.findings[v.findings.findIndex(one => one.key === v.finding) + step];
              if (step && next) {
                event.preventDefault();
                v.show({ finding: next.key });
              } else if (event.key === 'Enter' && v.shown?.path) {
                v.openAt(v.shown.path, v.shown.line);
              }
            }}
          >
            {v.findings.slice(0, v.many).map(one => (
              <FindingRow key={one.key} v={v} one={one} />
            ))}
            {v.findings.length ? null : <p class="sa-none">No findings here.</p>}
            <More v={v} of={v.findings.length} />
          </div>
        </>
      }
      right={
        v.shown ? (
          <FindingDetails v={v} one={v.shown} />
        ) : (
          <p class="sa-none">Choose a finding to read its code, why it matters and how it is put right.</p>
        )
      }
    />
  </div>
);

const Ranges = ({ v, one }: V & { one: FileRow }): VNode => {
  const lines = useUncovered(v, one);
  return (
    <p class="sa-ranges">
      {lines.refused ?? (lines.answer ? (lines.answer.lines.length ? 'Lines no test runs:' : '') : 'Reading')}
      {lines.answer?.lines.map(range => (
        <button key={range[0]} type="button" class="lnk" onClick={() => v.openAt(one.path, range[0])}>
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
        onClick={() => v.show({ file: on ? undefined : one.path })}
        onDblClick={() => v.openAt(one.path)}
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
            <button type="button" class="btn" onClick={() => v.openAt(one.path)}>
              Open the code
            </button>
            {one.findings ? (
              <button type="button" class="btn" onClick={() => v.findingsOf({ path: one.path })}>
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
        turn={() => v.setCoverage(true)}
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
        onClick={() => v.show({ test: on ? undefined : test.name })}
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
    return <LeftOut v={v} says="The last analysis did not run the tests." turn={() => v.setTests(true)} />;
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
                onClick={() => v.show({ byTime: false })}
              >
                Result
              </button>
              <button
                type="button"
                class={v.byTime ? 'on' : ''}
                aria-pressed={v.byTime}
                onClick={() => v.show({ byTime: true })}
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
            pick={key => v.show({ outcome: v.outcome === key ? undefined : key })}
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

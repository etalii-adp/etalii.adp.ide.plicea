/* The overview of an analysis: its numbers and the map of its files. */
import { Dropdown } from '../../../../../core/client/portal/tool/kit';
import { type AnalysisView, METRICS, type Metric, metricSaid } from './opened';
import {
  type AnalysisReport,
  type FindingSeverity,
  QUALITY_SAID,
  SEVERITY_SAID,
  minutesSaid,
  percentSaid,
} from '../format/report';
import type { ComponentChildren, VNode } from 'preact';
import { SEVERITY_MARK, fileColour, fileSaid, mostOf, outcomeOf, severityParts, stepsTo } from './parts';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { Bars, HeatMap, HeatScale, Pie, Trend } from './graph.tsx';
import { RATED } from './overview';

export interface V {
  v: AnalysisView;
}
export interface Of extends V {
  report: AnalysisReport;
}

export const Severity = ({ of }: { of: FindingSeverity }): VNode => (
  <span class="sa-sev" style={{ color: SEVERITY_MARK[of][1] }} title={SEVERITY_SAID[of]} aria-label={SEVERITY_SAID[of]}>
    {ico(SEVERITY_MARK[of][0])}
  </span>
);
export const Outcome = ({ of }: { of: string }): VNode => (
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
export const FileMap = ({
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
            <button
              type="button"
              class="lnk"
              onClick={() => {
                v.show({ folder: '' });
              }}
            >
              All files
            </button>
            {stepsTo(v.folder).map(one => (
              <span key={one.path}>
                {ico('chev')}
                <button
                  type="button"
                  class="lnk"
                  onClick={() => {
                    v.show({ folder: one.path });
                  }}
                >
                  {one.name}
                </button>
              </span>
            ))}
          </nav>
        ) : null}
        {fixed ? null : (
          <Dropdown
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
          </Dropdown>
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
        pick={of => {
          pick(of.path, of.children.length > 0);
        }}
        picked={v.file}
        none={v.filter.text ? 'No file has this in its path.' : 'No files.'}
      />
    </>
  );
};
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
  mark?: VNode | undefined;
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
        act={() => {
          v.findingsOf(fresh ? { onlyNew: true } : {});
        }}
      />
      <Stat
        label="Time to fix"
        value={minutesSaid(v.fixTime)}
        note="estimated"
        act={() => {
          v.show({ page: 'Files', metric: 'effort' });
        }}
      />
      {report.tests ? (
        <Stat
          label="Tests"
          value={String(report.tests.length)}
          mark={failed ? <Outcome of="failed" /> : <Outcome of="passed" />}
          note={failed ? `${failed} failed` : 'none failed'}
          act={() => {
            v.show({ page: 'Tests', outcome: failed ? 'failed' : undefined });
          }}
        />
      ) : null}
      {totals.coverage === undefined ? null : (
        <Stat
          label="Coverage"
          value={percentSaid(totals.coverage)}
          note={`${totals.uncovered ?? 0} lines left`}
          act={() => {
            v.show({ page: 'Coverage' });
          }}
        />
      )}
      <Stat
        label="Duplication"
        value={percentSaid(totals.duplication)}
        note="of the lines"
        act={() => {
          v.show({ page: 'Files', metric: 'duplicated' });
        }}
      />
      <Stat
        label="Lines of code"
        value={totals.lines.toLocaleString()}
        note={`in ${report.files.length} files`}
        act={() => {
          v.show({ page: 'Files' });
        }}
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
              <button
                type="button"
                onClick={() => {
                  v.lead(one);
                }}
              >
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
          pick={key => {
            v.findingsOf({ severities: [key as FindingSeverity] });
          }}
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
          pick={key => {
            v.findingsOf({ qualities: [key as (typeof v.qualities)[number]['key']] });
          }}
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
          pick={key => {
            v.findingsOf({ rules: [key] });
          }}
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

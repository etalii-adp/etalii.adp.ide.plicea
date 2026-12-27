/* What the Analysis view looks like: beside the breadcrumbs when it last ran, whether the tests and their coverage are
   taken in, and the small button that runs or stops it; in the view one row with its pages at the left and the search
   at the right, and under it all the room for what the page shows. While an analysis runs its steps stand in one line
   under that row, and the report before it stays readable. Before the first one there is the list of what an analysis
   needs, each with what puts it right. */
import type { ComponentChildren, VNode } from 'preact';
import {
  Search,
  Side,
  Tab,
  TabCount,
  TabStrip,
  type Item,
  type ToolHost,
} from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { fileNameOf } from '../model/query';
import {
  isReady,
  QUALITY_SAID,
  SEVERITY_SAID,
  STEPS,
  tookSaid,
  type Checked,
  type Progress,
  type Setup,
} from '../model/report';
import { agoSaid, useAnalysis, useSeconds, viewWith } from './use-analysis';
import type { AnalysisView } from './opened';
import { Coverage, Files, Tests } from './parts.tsx';
import { Findings } from './findings.tsx';
import { Overview } from './overview.tsx';

interface V {
  v: AnalysisView;
}

/* what the next analysis takes in, and the button that starts or stops one */
const Runs = ({ v }: V): VNode => (
  <>
    <label class="sa-with" title="Run the tests and take what they came to into the report">
      <input
        type="checkbox"
        checked={v.with.tests}
        disabled={!!v.state.progress}
        onChange={event => {
          v.setTests(event.currentTarget.checked);
        }}
      />
      Tests
    </label>
    <label class="sa-with" title="Measure which lines the tests run">
      <input
        type="checkbox"
        checked={v.with.coverage}
        disabled={!!v.state.progress}
        onChange={event => {
          v.setCoverage(event.currentTarget.checked);
        }}
      />
      Coverage
    </label>
    {v.state.progress ? (
      <button type="button" class="btn sa-run" title="Stop the analysis" onClick={v.stop}>
        {ico('stop', 'c-red')}
        Stop
      </button>
    ) : (
      <button type="button" class="btn sa-run" title="Run the analysis" onClick={v.run}>
        {ico('play', 'c-green')}
        Run
      </button>
    )}
  </>
);
const Beside = ({ v }: V): VNode => (
  <>
    {v.report && !v.state.progress ? (
      <span class="sa-ago" title={`${new Date(v.report.at).toLocaleString()}, it took ${tookSaid(v.report.took)}`}>
        {agoSaid(v.report.at)}
      </span>
    ) : null}
    {v.onlyLooks ? null : <Runs v={v} />}
  </>
);

const Steps = ({ v, progress }: V & { progress: Progress }): VNode => {
  const at = progress.steps.indexOf(progress.step);
  const seconds = useSeconds(progress.startedAt);
  return (
    <div class="sa-steps" role="status">
      {progress.steps.map((step, index) => (
        <span key={step} class={index < at ? 'done' : index === at ? 'now' : ''}>
          {index < at ? ico('check', 'c-green') : index === at ? ico('reload', 'c-blue') : ico('clock')}
          {STEPS[step]}
        </span>
      ))}
      <em>{seconds < 60 ? `${seconds} s` : tookSaid(seconds * 1000)}</em>
      <OutputButton v={v} />
    </div>
  );
};
const OutputButton = ({ v }: V): VNode => (
  <button type="button" class="lnk" onClick={v.showWritten}>
    Show the output
  </button>
);

const Failed = ({ v }: V): VNode | null => {
  const { failed } = v.state;
  return failed ? (
    <div class="sa-failed" role="alert">
      {ico('error', 'c-red')}
      <div>
        <b>{failed.why}</b>
        {failed.errors.slice(0, 5).map((one, index) => (
          <p key={index}>
            {one.file ? `${fileNameOf(one.file.replaceAll('\\', '/'))}${one.line ? `:${one.line}` : ''} ` : ''}
            {one.code} {one.message}
          </p>
        ))}
        {failed.errors.length > 5 ? <p>The other {failed.errors.length - 5} errors are in the Problems.</p> : null}
      </div>
      <OutputButton v={v} />
      <button type="button" class="ib" title="Close" aria-label="Close" onClick={v.dismiss}>
        {ico('x')}
      </button>
    </div>
  ) : null;
};

const START = 'docker run -d --name sonarqube -p 9000:9000 sonarqube:community';
const Need = ({ of, title, children }: { of: Checked; title: string; children?: ComponentChildren }): VNode => (
  <li>
    {of.ok ? ico('check', 'c-green') : ico('x', 'c-red')}
    <div>
      {of.ok ? null : <b>{title} </b>}
      <span>{of.said}</span>
      {of.ok ? null : <div class="sa-help">{children}</div>}
    </div>
  </li>
);
const Needed = ({ v, setup }: V & { setup: Setup }): VNode => (
  <div class="sa-setup">
    <h2>{isReady(setup) ? 'Ready to analyse' : 'What an analysis needs'}</h2>
    <p>
      SonarQube on this computer reads the code while it is built, and what it finds shows here. Nothing is sent
      anywhere else.
    </p>
    {setup.programs ? (
      <ol>
        <Need of={setup.sdk} title=".NET SDK">
          <a class="lnk" href="https://dotnet.microsoft.com/download" target="_blank" rel="noreferrer">
            Download the .NET SDK
          </a>
        </Need>
        <Need of={setup.scanner} title="SonarScanner for .NET">
          <button type="button" class="btn" disabled={v.state.installing || !setup.sdk.ok} onClick={v.install}>
            {v.state.installing ? 'Installing' : 'Install'}
          </button>
        </Need>
        <Need of={setup.server} title="SonarQube">
          <p>Start one with Docker, and wait a minute until it is up:</p>
          <p class="sa-command">
            <code>{START}</code>
            <button
              type="button"
              class="ib"
              title="Copy"
              aria-label="Copy the command"
              onClick={() => void navigator.clipboard.writeText(START)}
            >
              {ico('copy')}
            </button>
          </p>
          <p>
            Does yours run elsewhere?{' '}
            <button type="button" class="lnk" onClick={v.openSettings}>
              Set its address
            </button>
          </p>
        </Need>
        <Need of={setup.token} title="Token">
          <p>
            <a
              class="lnk"
              href={`${setup.server.address}/account/security`}
              target="_blank"
              rel="noreferrer"
              title="A new SonarQube asks you to sign in with admin and admin, and to choose a password"
            >
              Make a token in SonarQube
            </a>{' '}
            (of the type User Token), and{' '}
            <button type="button" class="lnk" onClick={v.openSettings}>
              paste it in the settings
            </button>
          </p>
        </Need>
      </ol>
    ) : (
      <p>
        An analysis runs programs on your own computer, which Plicea in the browser cannot. Open this project in Plicea
        on your computer to analyse it.
      </p>
    )}
    {setup.programs ? (
      <div class="sa-acts">
        <button type="button" class="btn pri" disabled={!isReady(setup)} onClick={v.run}>
          {ico('play')}
          Run the analysis
        </button>
        <button type="button" class="btn" disabled={v.state.checking} onClick={v.look}>
          {ico('reload')}
          {v.state.checking ? 'Looking' : 'Look again'}
        </button>
      </div>
    ) : null}
  </div>
);

/* what the report is narrowed to, each taken away with its cross */
const Chips = ({ v }: V): VNode | null => {
  const { filter } = v;
  const names = new Map(v.report?.rules.map(one => [one.key, one.name]));
  const chips: Array<readonly [says: string, remove: () => void]> = [
    ...v.severities.filter(one => one.on).map(one => [SEVERITY_SAID[one.key], one.toggle] as const),
    ...v.qualities.filter(one => one.on).map(one => [QUALITY_SAID[one.key], one.toggle] as const),
    ...(filter.rules ?? []).map(
      rule =>
        [
          names.get(rule) ?? rule,
          () => {
            v.toggleRule(rule);
          },
        ] as const,
    ),
    ...(filter.path
      ? [
          [
            filter.path,
            () => {
              v.filterBy({ path: undefined });
            },
          ] as const,
        ]
      : []),
    ...(filter.tag
      ? [
          [
            filter.tag,
            () => {
              v.filterBy({ tag: undefined });
            },
          ] as const,
        ]
      : []),
    ...(filter.onlyNew
      ? [
          [
            'New',
            () => {
              v.filterBy({ onlyNew: undefined });
            },
          ] as const,
        ]
      : []),
  ];
  return chips.length && v.page === 'Findings' ? (
    <div class="sa-chips">
      {chips.map(([says, remove]) => (
        <span key={says} class="chip" title={says}>
          <span>{says}</span>
          <button type="button" class="ib" title="Remove" aria-label={`Remove the filter ${says}`} onClick={remove}>
            {ico('x')}
          </button>
        </span>
      ))}
      <button type="button" class="lnk" onClick={v.clear}>
        Clear all
      </button>
    </div>
  ) : null;
};

const PAGES = { Overview, Findings, Files, Tests, Coverage };

const Analysis = ({ item, host }: { item: Item; host: ToolHost }): VNode => {
  const v = useAnalysis({ item, host });
  const { report, state } = v;
  const Shown = PAGES[v.page];
  const needs = state.setup && (!report || !isReady(state.setup)) ? state.setup : null;
  return (
    <div class="tool sa">
      <Side>
        <Beside v={v} />
      </Side>
      {report ? (
        <div class="sa-head">
          <TabStrip label="Analysis" inline>
            {v.pages.map(one => (
              <Tab
                key={one.page}
                on={v.page === one.page}
                choose={() => {
                  v.show({ page: one.page, many: 200 });
                }}
              >
                {one.page}
                {one.count === undefined ? null : <TabCount count={one.count} />}
              </Tab>
            ))}
          </TabStrip>
          <span class="sa-grow" />
          <Search
            value={v.filter.text ?? ''}
            label="Search the report"
            find={text => {
              v.filterBy({ text: text || undefined });
            }}
          />
          {v.onlyLooks ? null : (
            <a class="ib" href={report.address} target="_blank" rel="noreferrer" title="Open in SonarQube">
              {ico('external')}
            </a>
          )}
        </div>
      ) : null}
      {state.progress ? <Steps v={v} progress={state.progress} /> : <Failed v={v} />}
      {report ? <Chips v={v} /> : null}
      {report && !state.progress
        ? report.notes.map(note => (
            <p key={note} class="sa-note">
              {ico('info', 'c-blue')}
              {note}
            </p>
          ))
        : null}
      {needs && !state.progress ? (
        <div class="scroll">
          <Needed v={v} setup={needs} />
        </div>
      ) : report ? (
        <div class="sa-page">
          <Shown v={v} report={report} />
        </div>
      ) : (
        <p class="sa-none">
          {state.progress
            ? 'What it finds shows here when it is done.'
            : state.loaded && !state.checking
              ? v.onlyLooks
                ? 'The host has not analysed this yet.'
                : 'There is no analysis to show. The Problems say why.'
              : 'Looking'}
        </p>
      )}
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ Analysis });

/* Reading what a SonarQube server has of a project, page by page, into the parts of a report (model/reading.ts). */
import {
  FILE_METRICS,
  HISTORY_METRICS,
  TOTAL_METRICS,
  fileOf,
  findingOf,
  gateOf,
  historyOf,
  hotspotOf,
  ruleNamed,
  totalsOf,
  type SonarFile,
  type SonarGate,
  type SonarHistory,
  type SonarHotspot,
  type SonarIssue,
  type SonarMeasure,
  type SonarRule,
} from '../../format/reading';
import type { AnalysisReport } from '../../format/report';
import type { Server } from './http';

/* the most SonarQube hands out of a list, and of one page */
const MOST = 10_000;
const PAGE = 500;

/* every page of a list, up to the most there is */
async function pages<A extends { paging?: { total: number } }>(ask: (page: number) => Promise<A>): Promise<A[]> {
  const first = await ask(1);
  const total = Math.min(first.paging?.total ?? 0, MOST);
  const answers = [first];
  for (let page = 2; (page - 1) * PAGE < total; page++) {
    answers.push(await ask(page));
  }
  return answers;
}

/** What the server has of a project now. */
export async function readProject(
  server: Server,
  key: string,
): Promise<Pick<AnalysisReport, 'gate' | 'totals' | 'files' | 'findings' | 'found' | 'rules' | 'history'>> {
  const [issues, hotspots, tree, totals, gate, history] = await Promise.all([
    pages(p =>
      server.get<{ paging: { total: number }; issues: SonarIssue[]; rules?: SonarRule[] }>('issues/search', {
        components: key,
        issueStatuses: 'OPEN,CONFIRMED',
        additionalFields: 'rules',
        ps: PAGE,
        p,
      }),
    ),
    pages(p =>
      server.get<{ paging: { total: number }; hotspots: SonarHotspot[] }>('hotspots/search', {
        project: key,
        status: 'TO_REVIEW',
        ps: PAGE,
        p,
      }),
    ),
    pages(p =>
      server.get<{ paging: { total: number }; components: SonarFile[] }>('measures/component_tree', {
        component: key,
        metricKeys: FILE_METRICS.join(','),
        qualifiers: 'FIL,UTS',
        ps: PAGE,
        p,
      }),
    ),
    server.get<{ component?: { measures?: SonarMeasure[] } }>('measures/component', {
      component: key,
      metricKeys: TOTAL_METRICS.join(','),
    }),
    server.get<{ projectStatus?: SonarGate }>('qualitygates/project_status', { projectKey: key }),
    server.get<{ measures?: SonarHistory[] }>('measures/search_history', {
      component: key,
      metrics: HISTORY_METRICS.join(','),
      ps: 1000,
    }),
  ]);
  const risky = hotspots.flatMap(one => one.hotspots.map(each => hotspotOf(each, key)));
  /* a hotspot names its rule by its key alone */
  const named = new Map(issues.flatMap(one => (one.rules ?? []).map(rule => [rule.key, ruleNamed(rule)] as const)));
  for (const rule of new Set(risky.map(one => one.rule).filter(Boolean))) {
    if (!named.has(rule)) {
      const { rule: said } = await server.get<{ rule: SonarRule }>('rules/show', { key: rule });
      named.set(rule, ruleNamed(said));
    }
  }
  return {
    gate: gateOf(gate.projectStatus),
    totals: totalsOf(totals.component?.measures),
    files: tree.flatMap(one => one.components.flatMap(file => fileOf(file) ?? [])),
    findings: [...issues.flatMap(one => one.issues.map(each => findingOf(each, key))), ...risky],
    found: (issues[0]?.paging.total ?? 0) + (hotspots[0]?.paging.total ?? 0),
    rules: [...named.values()],
    history: historyOf(history.measures ?? []),
  };
}

/* how often it is asked whether the server is done with what the scanner sent, and how long it may take */
const POLL_MS = 1000;
const DONE_MS = 15 * 60_000;

/** Waits until the server has taken in what the scanner sent, and answers what it warned of. */
export async function taken(server: Server, task: string, isStopped: () => boolean): Promise<readonly string[]> {
  for (const until = Date.now() + DONE_MS; Date.now() < until;) {
    if (isStopped()) {
      return [];
    }
    const { task: said } = await server.get<{
      task: { status: string; errorMessage?: string; warnings?: string[] };
    }>('ce/task', { id: task, additionalFields: 'warnings' });
    if (said.status === 'SUCCESS') {
      return said.warnings ?? [];
    }
    if (said.status !== 'PENDING' && said.status !== 'IN_PROGRESS') {
      throw new Error(`SonarQube could not take the analysis in: ${said.errorMessage ?? said.status.toLowerCase()}.`);
    }
    await new Promise(done => setTimeout(done, POLL_MS));
  }
  throw new Error('SonarQube has not finished the analysis after 15 minutes: look at Administration > Projects there.');
}

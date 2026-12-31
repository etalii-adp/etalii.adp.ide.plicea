/* What an open analysis shows and does: its report, the rules and the lines no test runs. */
import { type Item, type Tool, type ToolHost, draw } from '../../../../../core/client/portal/tool/kit';
import {
  type AnalysisView,
  FIRST_MANY,
  type Facet,
  type FileRow,
  type Look,
  METRICS,
  NOTHING,
  NO_FILES,
  NO_TESTS,
  SIZE,
  type TestRow,
  coverageBands,
  fileRows,
  lookOf,
  looksAt,
  resized,
  testRows,
  toggled,
} from './opened';
import {
  type AnalysisState,
  askService,
  choose,
  dismiss,
  install,
  look,
  showWritten,
  startAnalysis,
  stopAnalysis,
  takesIn,
  useAnalysisOf,
} from './runs';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  type FindingFilter,
  type ToDo,
  countedBy,
  effortIn,
  filtered,
  findingsSaid,
  isBelow,
  isFiltering,
  leastCovered,
  ordered,
  rulesOf,
  toDo,
} from '../format/query';
import { type Branch, branchOf } from './layout';
import {
  type AnalysisFinding,
  QUALITIES,
  type Quality,
  type RuleExplained,
  SEVERITIES,
  percentSaid,
} from '../format/report';
import { textOrder } from '../../../../../core/platform/texts/order';
import { named } from '../tool';
import type { SourceLines } from '../service/calls/calls';
import { type VNode, h } from 'preact';
import { namesIn } from '../../../../../core/platform/fields';

/** All the view of an item draws from: its analysis, what a person looks at in it, and what they can do. */
export function useAnalysis({ item, host }: { item: Item; host: ToolHost }): AnalysisView {
  const state: AnalysisState = useAnalysisOf(host, item);
  const [, redraw] = useState(0);
  const { report } = state;
  const seen = lookOf(item.id) ?? NOTHING;
  const show = (change: Partial<Look>): void => {
    looksAt(item.id, { ...(lookOf(item.id) ?? NOTHING), ...change });
    redraw(count => count + 1);
  };
  const { filter, metric, folder, order } = seen;
  const words = (filter.text ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  const isSaid = (text: string): boolean => words.every(word => text.toLowerCase().includes(word));
  const files = useMemo(() => (report ? fileRows(report) : NO_FILES), [report]);
  const tests = useMemo(() => (report?.tests ? testRows(report.tests) : NO_TESTS), [report]);
  const findings = useMemo(() => (report ? ordered(filtered(report, filter), order) : []), [report, filter, order]);
  const filesShown = useMemo(
    () => files.filter(one => isBelow(one.path, folder) && isSaid(one.path)),
    [files, folder, filter.text],
  );
  const code = useMemo(() => filesShown.filter(one => (one.toCover ?? 0) > 0), [filesShown]);
  const testsShown = useMemo(
    () => tests.filter(one => isSaid(one.test.name) && (!seen.outcome || one.test.outcome === seen.outcome)),
    [tests, filter.text, seen.outcome],
  );
  const fileTree: Branch<FileRow> = useMemo(() => branchOf(filesShown, folder), [filesShown, folder]);
  const codeTree: Branch<FileRow> = useMemo(() => branchOf(code, folder), [code, folder]);
  const testTree: Branch<TestRow> = useMemo(() => branchOf(testsShown), [testsShown]);

  const filterBy = (change: Partial<FindingFilter>): void => {
    show({ filter: { ...filter, ...change }, many: FIRST_MANY });
  };
  /* the choices of a filter count what the other filters leave, so that no choice leads to nothing unexpected */
  const without = (change: Partial<FindingFilter>): AnalysisFinding[] =>
    report ? filtered(report, { ...filter, ...change }) : [];
  const severities = countedBy(without({ severities: undefined }), one => one.severity);
  const qualities = countedBy(without({ qualities: undefined }), one => one.quality);
  const rules = report ? rulesOf(report, without({ rules: undefined })) : [];
  const tags = countedBy(
    without({ tag: undefined }).flatMap(one => one.tags.map(tag => ({ ...one, message: tag }))),
    one => one.message,
  );
  const openAt = (path: string, line?: number): void => {
    void host.shell
      .openText([report?.folder, path].filter(Boolean).join('/'), line ? { line } : undefined)
      .catch((error: unknown) => {
        host.problems.failed(item, error instanceof Error ? error.message : String(error));
      });
  };
  const side = host.shell.looked(SIZE) as number | undefined;
  const finding = findings.find(one => one.key === seen.finding);
  return {
    item,
    host,
    state,
    report,
    ...seen,
    show,
    pages: [
      { page: 'Overview' as const, count: undefined },
      { page: 'Findings' as const, count: isFiltering(filter) ? findings.length : report?.found },
      { page: 'Files' as const, count: report?.files.length },
      { page: 'Tests' as const, count: report?.tests?.length },
      {
        page: 'Coverage' as const,
        count: report?.totals.coverage === undefined ? undefined : percentSaid(report.totals.coverage),
      },
    ],
    files,
    filesShown,
    fileTree,
    codeTree,
    tests,
    testsShown,
    testTree,
    findings,
    shown: finding,
    todo: useMemo(() => (report ? toDo(report) : []), [report]),
    rules,
    fixTime: useMemo(() => effortIn(report?.findings ?? []), [report]),
    severities: SEVERITIES.map(key => ({
      key,
      count: severities.get(key) ?? 0,
      on: filter.severities?.includes(key) ?? false,
      toggle: () => {
        filterBy({ severities: toggled(filter.severities, key) });
      },
    })),
    qualities: QUALITIES.map(key => ({
      key,
      count: qualities.get(key) ?? 0,
      on: filter.qualities?.includes(key) ?? false,
      toggle: () => {
        filterBy({ qualities: toggled<Quality>(filter.qualities, key) });
      },
    })),
    toggleRule: (rule: string) => {
      filterBy({ rules: toggled(filter.rules, rule) });
    },
    tags: [...tags]
      .sort((a, b) => b[1] - a[1] || textOrder(a[0], b[0]))
      .slice(0, 12)
      .map(([tag, count]): Facet => ({
        key: tag,
        label: tag,
        count,
        on: filter.tag === tag,
        toggle: () => {
          filterBy({ tag: filter.tag === tag ? undefined : tag });
        },
      })),
    /* a filter besides the words that are searched, which their field shows */
    isNarrowed: isFiltering({ ...filter, text: undefined }),
    filterBy,
    clear: () => {
      show({ filter: {}, many: FIRST_MANY });
    },
    findingsOf: (change: FindingFilter) => {
      show({ page: 'Findings', filter: change, finding: undefined, many: FIRST_MANY });
    },
    lead: (one: ToDo) => {
      const { leads } = one;
      if (leads.to === 'findings') {
        const first = report ? ordered(filtered(report, leads.filter), order)[0] : undefined;
        show({ page: 'Findings', filter: leads.filter, finding: first?.key, many: FIRST_MANY });
      } else if (leads.to === 'test') {
        show({ page: 'Tests', test: leads.test, outcome: undefined, filter: {} });
      } else {
        show({ page: 'Coverage', file: leads.path, folder: '', filter: {} });
      }
    },
    /* a file of the heat map of the overview: its findings, or the file where it has none */
    pickFile: (path: string) => {
      const file = files.find(one => one.path === path);
      if (file?.findings) {
        show({ page: 'Findings', filter: { path }, finding: undefined, many: FIRST_MANY });
      } else {
        show({ page: 'Files', file: file ? path : undefined, folder: file ? '' : path });
      }
    },
    metricsHere: namesIn(METRICS).filter(one => one !== 'uncovered' || report?.totals.coverage !== undefined),
    metric: metric === 'uncovered' && report?.totals.coverage === undefined ? 'findings' : metric,
    least: useMemo(() => leastCovered(filesShown) as FileRow[], [filesShown]),
    bands: useMemo(() => coverageBands(filesShown), [filesShown]),
    openAt,
    copy: (list: readonly AnalysisFinding[]) => {
      if (report) {
        void navigator.clipboard.writeText(findingsSaid(report, list, report.folder));
      }
    },
    sonarAt: (one: AnalysisFinding): string =>
      one.quality === 'hotspot'
        ? (report?.address ?? '').replace('/dashboard?', '/security_hotspots?') + `&hotspots=${one.key}`
        : (report?.address ?? '').replace('/dashboard?', '/project/issues?') + `&open=${one.key}`,
    /* whether the analysis is only looked at, by a guest of a collaboration */
    onlyLooks: host.service.forGuest,
    showWritten: () => {
      showWritten(item);
    },
    with: takesIn(host, item),
    setTests: (on: boolean) => {
      choose(host, item, on ? { tests: true } : { tests: false, coverage: false });
    },
    setCoverage: (on: boolean) => {
      choose(host, item, on ? { tests: true, coverage: true } : { coverage: false });
    },
    run: () => void startAnalysis(host, item),
    stop: () => void stopAnalysis(host, item),
    look: () => void look(host, item),
    install: () => void install(host, item),
    dismiss: () => {
      dismiss(item);
    },
    openSettings: () => {
      host.settings.open(named.label, () => void look(host, item));
    },
    sized: side ? { '--sa-side': `${side}px` } : {},
    resize: (event: PointerEvent) => {
      resized(event, host);
    },
  };
}

/** What the service answered of something shown, or why it did not; neither while it is asked. */
export interface Answer<R> {
  readonly answer?: R;
  readonly refused?: string;
}
/* asked once for each, and kept for the report it belongs to */
const answers = new Map<string, unknown>();
function useAnswer(
  v: AnalysisView,
  name: 'source' | 'rule' | 'uncovered',
  args: Readonly<Record<string, string | number>> | null,
): Answer<unknown> {
  const key = args ? `${v.item.id} ${v.report?.at} ${name} ${JSON.stringify(args)}` : '';
  const [refused, setRefused] = useState<{ key: string; why: string } | null>(null);
  const [, redraw] = useState(0);
  const isThere = useRef(true);
  useEffect(
    () => () => {
      isThere.current = false;
    },
    [],
  );
  useEffect(() => {
    if (!args || answers.has(key)) {
      return;
    }
    askService<unknown>(v.host, v.item, name, args).then(
      answer => {
        answers.set(key, answer);
        if (isThere.current) {
          redraw(count => count + 1);
        }
      },
      (error: unknown) => {
        if (isThere.current) {
          setRefused({ key, why: error instanceof Error ? error.message : String(error) });
        }
      },
    );
  }, [key]);
  return {
    answer: answers.get(key),
    ...(refused?.key === key ? { refused: refused.why } : {}),
  };
}
export const useSource = (v: AnalysisView, one: AnalysisFinding): Answer<SourceLines> =>
  useAnswer(v, 'source', one.path && one.line ? { path: one.path, line: one.line } : null) as Answer<SourceLines>;
export const useRule = (v: AnalysisView, key: string): Answer<RuleExplained> =>
  useAnswer(v, 'rule', { key }) as Answer<RuleExplained>;
export interface Uncovered {
  readonly lines: ReadonlyArray<readonly [from: number, to: number]>;
}
export const useUncovered = (v: AnalysisView, file: FileRow): Answer<Uncovered> =>
  useAnswer(v, 'uncovered', file.uncovered ? { path: file.path } : null) as Answer<Uncovered>;

/** The time that passed since an analysis began, in seconds, counted while it runs. */
export function useSeconds(startedAt: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, [startedAt]);
  return Math.max(0, Math.round((now - startedAt) / 1000));
}

/** How long ago something was, in a few words. */
export function agoSaid(at: string, now = Date.now()): string {
  const minutes = Math.floor((now - Date.parse(at)) / 60_000);
  if (minutes < 1) {
    return 'just now';
  }
  if (minutes < 60) {
    return `${minutes} min ago`;
  }
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours} h ago` : new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

/* the tool, drawn with the component of its template (opened.tsx), which hands it in */
export const viewWith =
  ({ Analysis }: { Analysis: (props: { item: Item; host: ToolHost }) => VNode }): Tool =>
  (area, item, host) => {
    draw(area, h(Analysis, { key: item.id, item, host }));
  };

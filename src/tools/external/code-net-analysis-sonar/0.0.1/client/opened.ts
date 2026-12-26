/* The Analysis view of a .NET solution or project: what is worked out of the report for what shows (opened.tsx draws
   it). One search and one filter hold for the whole report, so that a block of a heat map, a part of a pie, a bar and
   something to do first all lead to the same list. What a person looks at is kept for as long as the page is there, so
   that it is as it was when the view is opened again. */
import type { RuleGroup } from '../model/query';
import { h, type VNode } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { clamp, draw, follow, type Item, type Tool, type ToolHost } from '../../../../../core/client/common/tool/kit';
import { textOrder } from '../../../../../core/platform/order';
import { testNameOf, type TestResult } from '../../../../libraries/library-dotnet/0.0.1/public';
import {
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
  type FindingFilter,
  type FindingOrder,
  type ToDo,
} from '../model/query';
import {
  QUALITIES,
  SEVERITIES,
  minutesSaid,
  percentSaid,
  type AnalysedFile,
  type AnalysisFinding,
  type AnalysisReport,
  type FindingSeverity,
  type Quality,
  type RuleExplained,
} from '../model/report';
import type { SourceLines } from '../service/calls/calls';
import { named } from '../tool';
import { branchOf, type Branch, type Leaf } from './layout';
import {
  askService,
  choose,
  dismiss,
  install,
  look,
  startAnalysis,
  stopAnalysis,
  showWritten,
  takesIn,
  useAnalysisOf,
  type AnalysisState,
} from './runs';

export type Page = 'Overview' | 'Findings' | 'Files' | 'Tests' | 'Coverage';

/** What a heat map of the files is coloured by; the larger, the hotter, and hotter is always worse. */
export const METRICS = {
  findings: 'Findings',
  effort: 'Time to fix',
  complexity: 'Complexity',
  duplicated: 'Duplicated lines',
  uncovered: 'Not covered',
} as const;
export type Metric = keyof typeof METRICS;

/** A file with what was found in it. */
export interface FileRow extends AnalysedFile, Leaf {
  readonly value: number;
  readonly findings: number;
  readonly worst: FindingSeverity | undefined;
  readonly effort: number;
}
/** A test as a block and a row. */
export interface TestRow extends Leaf {
  readonly test: TestResult;
  /* its class with its namespace, and its own name with the arguments of a case */
  readonly of: string;
  readonly label: string;
}

/* what a person looks at, by item */
interface Look {
  readonly page: Page;
  readonly filter: FindingFilter;
  readonly order: FindingOrder;
  readonly metric: Metric;
  readonly folder: string;
  readonly finding?: string;
  readonly file?: string;
  readonly test?: string;
  readonly outcome?: string;
  readonly byTime: boolean;
  readonly many: number;
}
const FIRST_MANY = 200;
const NOTHING: Look = {
  page: 'Overview',
  filter: {},
  order: 'severity',
  metric: 'findings',
  folder: '',
  byTime: false,
  many: FIRST_MANY,
};
const looks = new Map<string, Look>();

/** The number a file or a folder of them has in a metric; what is not covered is a part of 100. */
export function metricOf(files: readonly FileRow[], metric: Metric): number {
  const sum = (of: (one: FileRow) => number): number => files.reduce((all, one) => all + of(one), 0);
  if (metric === 'uncovered') {
    const lines = sum(one => one.toCover ?? 0);
    return lines ? (100 * sum(one => one.uncovered ?? 0)) / lines : 0;
  }
  return sum(one => one[metric]);
}
/** A number of the heat map in words: a share, a time or a count, as its metric is one. */
export function metricSaid(value: number, metric: Metric): string {
  if (metric === 'uncovered') {
    return percentSaid(value);
  }
  return metric === 'effort' ? minutesSaid(value) : String(value);
}

const SCORE: Readonly<Record<FindingSeverity, number>> = { blocker: 0, high: 1, medium: 2, low: 3, info: 4 };
/** The files of a report, each with what was found in it. */
export function fileRows(report: AnalysisReport): FileRow[] {
  const byFile = new Map<string, AnalysisFinding[]>();
  for (const one of report.findings) {
    const held = byFile.get(one.path);
    if (held) {
      held.push(one);
    } else {
      byFile.set(one.path, [one]);
    }
  }
  return report.files.map(file => {
    const found = byFile.get(file.path) ?? [];
    return {
      ...file,
      value: Math.max(1, file.lines),
      findings: found.length,
      effort: effortIn(found),
      worst: found.map(one => one.severity).sort((a, b) => SCORE[a] - SCORE[b])[0],
    };
  });
}

const OUTCOMES = ['failed', 'skipped', 'passed'];
/** The tests of a report, those that failed first and of the rest the slowest. */
export function testRows(tests: readonly TestResult[]): TestRow[] {
  return tests
    .map((test, index): TestRow => {
      const name = testNameOf(test);
      const cut = name.lastIndexOf('.');
      const of = name.slice(0, Math.max(0, cut));
      return {
        test,
        of,
        label: test.name.startsWith(of) && of ? test.name.slice(of.length + 1) : test.name,
        /* a namespace is a folder of the classes in it, and a number keeps two of one name apart */
        path: `${of.replaceAll('.', '/') || 'Tests'}/${index}`,
        value: 1,
      };
    })
    .sort(
      (a, b) =>
        OUTCOMES.indexOf(a.test.outcome) - OUTCOMES.indexOf(b.test.outcome) ||
        b.test.ms - a.test.ms ||
        textOrder(a.test.name, b.test.name),
    );
}

/** One choice a person has in a filter, with how many findings it leaves. */
export interface Facet {
  readonly key: string;
  readonly label: string;
  readonly count: number;
  readonly on: boolean;
  readonly toggle: () => void;
}
const toggled = <T>(list: readonly T[] | undefined, one: T): T[] | undefined => {
  const next = list?.includes(one) ? list.filter(each => each !== one) : [...(list ?? []), one];
  return next.length ? next : undefined;
};

/** How the lines that tests can run are spread: how many files have how much of them run. */
export function coverageBands(files: readonly AnalysedFile[]): Array<{ label: string; count: number }> {
  const bands = ['0 to 20%', '20 to 40%', '40 to 60%', '60 to 80%', '80 to 100%'].map(label => ({ label, count: 0 }));
  for (const one of files) {
    if (one.toCover) {
      const band = bands[Math.min(4, Math.floor((one.coverage ?? 0) / 20))];
      if (band) {
        band.count++;
      }
    }
  }
  return bands;
}

/* the room of the panel at the right, as a person dragged it, in this browser */
const SIZE = 'sonar-side';
const LEAST = 220;
function resized(event: PointerEvent, host: ToolHost): void {
  const bar = event.currentTarget as HTMLElement;
  const box = bar.parentElement;
  const side = bar.nextElementSibling;
  if (!(box instanceof HTMLElement) || !(side instanceof HTMLElement)) {
    return;
  }
  const from = side.offsetWidth;
  let size = from;
  follow(event, bar, {
    move: dx => {
      size = clamp(from - dx, LEAST, Math.max(LEAST, box.offsetWidth - LEAST));
      box.style.setProperty('--sa-side', `${size}px`);
    },
    up: () => {
      host.shell.look(SIZE, size);
    },
  });
}

const NO_FILES: readonly FileRow[] = [];
const NO_TESTS: readonly TestRow[] = [];

/* what Analysis is drawn with (useAnalysis) */
export interface AnalysisView {
  show: (change: Partial<Look>) => void;
  pages: Array<
    | { page: 'Overview'; count: undefined }
    | { page: 'Findings'; count: number | undefined }
    | { page: 'Files'; count: number | undefined }
    | { page: 'Tests'; count: number | undefined }
    | { page: 'Coverage'; count: string | undefined }
  >;
  files: readonly FileRow[];
  filesShown: FileRow[];
  fileTree: Branch<FileRow>;
  codeTree: Branch<FileRow>;
  tests: readonly TestRow[];
  testsShown: TestRow[];
  testTree: Branch<TestRow>;
  findings: AnalysisFinding[];
  shown: AnalysisFinding | undefined;
  todo: ToDo[];
  rules: RuleGroup[];
  fixTime: number;
  severities: Array<{ key: FindingSeverity; count: number; on: boolean; toggle: () => void }>;
  qualities: Array<{ key: Quality; count: number; on: boolean; toggle: () => void }>;
  toggleRule: (rule: string) => void;
  tags: Facet[];
  isNarrowed: boolean;
  filterBy: (change: Partial<FindingFilter>) => void;
  clear: () => void;
  findingsOf: (change: FindingFilter) => void;
  lead: (one: ToDo) => void;
  pickFile: (path: string) => void;
  metricsHere: Metric[];
  metric: Metric;
  least: FileRow[];
  bands: Array<{ label: string; count: number }>;
  openAt: (path: string, line?: number) => void;
  showWritten: () => void;
  copy: (list: readonly AnalysisFinding[]) => void;
  sonarAt: (one: AnalysisFinding) => string;
  onlyLooks: boolean;
  with: { tests: boolean; coverage: boolean };
  setTests: (on: boolean) => void;
  setCoverage: (on: boolean) => void;
  run: () => undefined;
  stop: () => undefined;
  look: () => undefined;
  install: () => undefined;
  dismiss: () => void;
  openSettings: () => void;
  sized: { '--sa-side': string } | { '--sa-side'?: undefined };
  resize: (event: PointerEvent) => void;
  page: Page;
  filter: FindingFilter;
  order: FindingOrder;
  folder: string;
  finding?: string;
  file?: string;
  test?: string;
  outcome?: string;
  byTime: boolean;
  many: number;
  item: Item;
  host: ToolHost;
  state: AnalysisState;
  report: AnalysisReport | null;
}

/** All the view of an item draws from: its analysis, what a person looks at in it, and what they can do. */
export function useAnalysis({ item, host }: { item: Item; host: ToolHost }): AnalysisView {
  const state: AnalysisState = useAnalysisOf(host, item);
  const [, redraw] = useState(0);
  const { report } = state;
  const seen = looks.get(item.id) ?? NOTHING;
  const show = (change: Partial<Look>): void => {
    looks.set(item.id, { ...(looks.get(item.id) ?? NOTHING), ...change });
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
      toggle: () => filterBy({ severities: toggled(filter.severities, key) }),
    })),
    qualities: QUALITIES.map(key => ({
      key,
      count: qualities.get(key) ?? 0,
      on: filter.qualities?.includes(key) ?? false,
      toggle: () => filterBy({ qualities: toggled<Quality>(filter.qualities, key) }),
    })),
    toggleRule: (rule: string) => filterBy({ rules: toggled(filter.rules, rule) }),
    tags: [...tags]
      .sort((a, b) => b[1] - a[1] || textOrder(a[0], b[0]))
      .slice(0, 12)
      .map(([tag, count]): Facet => ({
        key: tag,
        label: tag,
        count,
        on: filter.tag === tag,
        toggle: () => filterBy({ tag: filter.tag === tag ? undefined : tag }),
      })),
    /* a filter besides the words that are searched, which their field shows */
    isNarrowed: isFiltering({ ...filter, text: undefined }),
    filterBy,
    clear: () => show({ filter: {}, many: FIRST_MANY }),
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
    metricsHere: (Object.keys(METRICS) as Metric[]).filter(
      one => one !== 'uncovered' || report?.totals.coverage !== undefined,
    ),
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
    const timer = setInterval(() => setNow(Date.now()), 1000);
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

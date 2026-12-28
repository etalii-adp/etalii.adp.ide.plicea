/* The Analysis view of a .NET solution or project: what is worked out of the report for what shows (opened.tsx draws
   it). One search and one filter hold for the whole report, so that a block of a heat map, a part of a pie, a bar and
   something to do first all lead to the same list. What a person looks at is kept for as long as the page is there, so
   that it is as it was when the view is opened again. */
import {
  type AnalysedFile,
  type AnalysisFinding,
  type AnalysisReport,
  type FindingSeverity,
  type Quality,
  minutesSaid,
  percentSaid,
} from '../format/report';
import type { Branch, Leaf } from './layout';
import { type TestResult, testNameOf } from '../../../../libraries/library-dotnet/0.0.1/public';
import { type FindingFilter, type FindingOrder, type RuleGroup, type ToDo, effortIn } from '../format/query';
import { textOrder } from '../../../../../core/platform/texts/order';
import { type Item, type ToolHost, clamp, follow } from '../../../../../core/client/portal/tool/kit';
import type { AnalysisState } from './runs';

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
export interface Look {
  readonly page: Page;
  readonly filter: FindingFilter;
  readonly order: FindingOrder;
  readonly metric: Metric;
  readonly folder: string;
  readonly finding?: string | undefined;
  readonly file?: string | undefined;
  readonly test?: string | undefined;
  readonly outcome?: string | undefined;
  readonly byTime: boolean;
  readonly many: number;
}
export const FIRST_MANY = 200;
export const NOTHING: Look = {
  page: 'Overview',
  filter: {},
  order: 'severity',
  metric: 'findings',
  folder: '',
  byTime: false,
  many: FIRST_MANY,
};
const looks = new Map<string, Look>();
/* how the analysis of an item is looked at */
export const lookOf = (key: string): Look | undefined => looks.get(key);
/* keeps how the analysis of an item is looked at */
export const looksAt = (key: string, value: Look): void => void looks.set(key, value);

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
export const toggled = <T>(list: readonly T[] | undefined, one: T): T[] | undefined => {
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
export const SIZE = 'sonar-side';
const LEAST = 220;
/* Makes the pane beside the results as wide as its bar is dragged. */
export function resized(event: PointerEvent, host: ToolHost): void {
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

export const NO_FILES: readonly FileRow[] = [];
export const NO_TESTS: readonly TestRow[] = [];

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
  finding?: string | undefined;
  file?: string | undefined;
  test?: string | undefined;
  outcome?: string | undefined;
  byTime: boolean;
  many: number;
  item: Item;
  host: ToolHost;
  state: AnalysisState;
  report: AnalysisReport | null;
}

export const START = 'docker run -d --name sonarqube -p 9000:9000 sonarqube:community';

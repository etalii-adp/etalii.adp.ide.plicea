/* What the Web API of SonarQube answers, read into the report (report.ts): its findings, hotspots, measures, quality gate
   and history. A server of another version may leave a field out or say it in the older words (type and severity in place
   of impacts): both are read, and what is not there is left out of the report, never made up. */
import type {
  AnalysedFile,
  AnalysisFinding,
  FindingSeverity,
  Gate,
  HistoryPoint,
  Quality,
  RuleBlock,
  RuleExplained,
  RuleNamed,
  Totals,
} from './report';
import { SEVERITIES } from './report';

export interface SonarMeasure {
  readonly metric: string;
  readonly value?: string;
}
export interface SonarIssue {
  readonly key: string;
  readonly rule: string;
  readonly component: string;
  readonly message?: string;
  readonly line?: number;
  readonly effort?: string;
  readonly severity?: string;
  readonly type?: string;
  readonly tags?: readonly string[];
  readonly impacts?: ReadonlyArray<{ readonly softwareQuality: string; readonly severity: string }>;
}
export interface SonarHotspot {
  readonly key: string;
  readonly component: string;
  readonly message?: string;
  readonly line?: number;
  readonly ruleKey?: string;
  readonly securityCategory?: string;
  readonly vulnerabilityProbability?: string;
}
export interface SonarFile {
  readonly path?: string;
  readonly qualifier?: string;
  readonly measures?: readonly SonarMeasure[];
}

/** What is asked of each file, and of the project as a whole. */
export const FILE_METRICS = [
  'ncloc',
  'complexity',
  'cognitive_complexity',
  'duplicated_lines',
  'coverage',
  'lines_to_cover',
  'uncovered_lines',
];
export const TOTAL_METRICS = [
  'ncloc',
  'complexity',
  'duplicated_lines_density',
  'coverage',
  'uncovered_lines',
  'reliability_rating',
  'security_rating',
  'sqale_rating',
  'security_review_rating',
];
export const HISTORY_METRICS = ['violations', 'ncloc', 'coverage', 'duplicated_lines_density'];

const isSeverity = (word: string): word is FindingSeverity => (SEVERITIES as readonly string[]).includes(word);
/* the severities of before impacts, in the words of now */
const OLDER: Readonly<Record<string, FindingSeverity>> = {
  critical: 'high',
  major: 'medium',
  minor: 'low',
};
const severityOf = (said: string | undefined): FindingSeverity => {
  const word = (said ?? '').toLowerCase();
  return isSeverity(word) ? word : (OLDER[word] ?? 'medium');
};
const QUALITY_OF: Readonly<Record<string, Quality>> = {
  RELIABILITY: 'reliability',
  SECURITY: 'security',
  MAINTAINABILITY: 'maintainability',
  BUG: 'reliability',
  VULNERABILITY: 'security',
  CODE_SMELL: 'maintainability',
};

/** An effort as SonarQube writes it, as 1h30min or 2d, in minutes; a day of work is 8 hours. */
export function effortOf(said: string | undefined): number {
  const [, days, hours, minutes] = /^(?:(\d+)d)?(?:(\d+)h)?(?:(\d+)min)?$/.exec((said ?? '').replaceAll(' ', '')) ?? [];
  return Number(days ?? 0) * 480 + Number(hours ?? 0) * 60 + Number(minutes ?? 0);
}

/* the path of a component of a project, which its key says after the project's */
const pathOf = (component: string, project: string): string =>
  component.startsWith(`${project}:`) ? component.slice(project.length + 1) : '';

/** A finding of SonarQube: the worst of what it does to the qualities of the software is what it is listed as. */
export function findingOf(issue: SonarIssue, project: string): AnalysisFinding {
  const impacts = [...(issue.impacts ?? [])].sort(
    (a, b) => SEVERITIES.indexOf(severityOf(a.severity)) - SEVERITIES.indexOf(severityOf(b.severity)),
  );
  const worst = impacts[0];
  return {
    key: issue.key,
    rule: issue.rule,
    severity: severityOf(worst?.severity ?? issue.severity),
    quality: QUALITY_OF[worst?.softwareQuality ?? issue.type ?? ''] ?? 'maintainability',
    message: issue.message ?? '',
    path: pathOf(issue.component, project),
    ...(issue.line === undefined ? {} : { line: issue.line }),
    effort: effortOf(issue.effort),
    tags: issue.tags ?? [],
  };
}
/** A security hotspot, as bad as SonarQube says it is likely to be a weakness. */
export function hotspotOf(one: SonarHotspot, project: string): AnalysisFinding {
  return {
    key: one.key,
    rule: one.ruleKey ?? '',
    severity: severityOf(one.vulnerabilityProbability),
    quality: 'hotspot',
    message: one.message ?? '',
    path: pathOf(one.component, project),
    ...(one.line === undefined ? {} : { line: one.line }),
    effort: 0,
    tags: one.securityCategory ? [one.securityCategory] : [],
  };
}

const numbersOf = (measures: readonly SonarMeasure[] | undefined): ReadonlyMap<string, number> =>
  new Map(
    (measures ?? []).flatMap(one => {
      const value = Number(one.value);
      return one.value === undefined || Number.isNaN(value) ? [] : [[one.metric, value] as const];
    }),
  );

/** A file and its measures; none for one that holds no code. */
export function fileOf(file: SonarFile): AnalysedFile | undefined {
  const of = numbersOf(file.measures);
  const lines = of.get('ncloc') ?? 0;
  if (!file.path || (!lines && file.qualifier !== 'UTS')) {
    return undefined;
  }
  const coverage = of.get('coverage');
  return {
    path: file.path,
    lines,
    complexity: of.get('complexity') ?? 0,
    cognitive: of.get('cognitive_complexity') ?? 0,
    duplicated: of.get('duplicated_lines') ?? 0,
    ...(coverage === undefined
      ? {}
      : { coverage, toCover: of.get('lines_to_cover') ?? 0, uncovered: of.get('uncovered_lines') ?? 0 }),
    ...(file.qualifier === 'UTS' ? { test: true as const } : {}),
  };
}

const RATINGS = ['A', 'B', 'C', 'D', 'E'];
/** The numbers of the whole analysis, from the measures SonarQube answered, with a letter for each rating it gave. */
export function totalsOf(measures: readonly SonarMeasure[] | undefined): Totals {
  const of = numbersOf(measures);
  const coverage = of.get('coverage');
  const rated = (
    [
      ['reliability', 'reliability_rating'],
      ['security', 'security_rating'],
      ['maintainability', 'sqale_rating'],
      ['hotspot', 'security_review_rating'],
    ] as const
  ).flatMap(([quality, metric]) => {
    const letter = RATINGS[(of.get(metric) ?? 0) - 1];
    return letter ? [[quality, letter] as const] : [];
  });
  return {
    lines: of.get('ncloc') ?? 0,
    complexity: of.get('complexity') ?? 0,
    duplication: of.get('duplicated_lines_density') ?? 0,
    ...(coverage === undefined ? {} : { coverage, uncovered: of.get('uncovered_lines') ?? 0 }),
    ratings: Object.fromEntries(rated),
  };
}

export interface SonarGate {
  readonly status?: string;
  readonly conditions?: ReadonlyArray<{
    readonly status?: string;
    readonly metricKey?: string;
    readonly comparator?: string;
    readonly errorThreshold?: string;
    readonly actualValue?: string;
  }>;
}
/** Whether the quality gate passed, and each of its conditions with what it came to and what it needs. */
export function gateOf(said: SonarGate | undefined): Gate {
  return {
    status: said?.status === 'OK' ? 'passed' : said?.status === 'ERROR' ? 'failed' : 'none',
    conditions: (said?.conditions ?? []).map(one => ({
      metric: (one.metricKey ?? '').replaceAll('_', ' '),
      ok: one.status !== 'ERROR',
      actual: one.actualValue ?? '',
      needed: `${one.comparator === 'LT' ? 'at least' : 'at most'} ${one.errorThreshold ?? ''}`,
    })),
  };
}

export interface SonarHistory {
  readonly metric: string;
  readonly history: ReadonlyArray<{ readonly date: string; readonly value?: string }>;
}
/** The analyses SonarQube remembers, the oldest first, each with what was measured then. */
export function historyOf(measures: readonly SonarHistory[]): HistoryPoint[] {
  const byMetric = new Map(measures.map(one => [one.metric, new Map(one.history.map(at => [at.date, at.value]))]));
  const valueAt = (metric: string, date: string): number | undefined => {
    const said = byMetric.get(metric)?.get(date);
    return said === undefined ? undefined : Number(said);
  };
  return [...(byMetric.get('violations')?.keys() ?? [])].map((date): HistoryPoint => {
    const lines = valueAt('ncloc', date);
    const coverage = valueAt('coverage', date);
    const duplication = valueAt('duplicated_lines_density', date);
    return {
      at: date,
      findings: valueAt('violations', date) ?? 0,
      ...(lines === undefined ? {} : { lines }),
      ...(coverage === undefined ? {} : { coverage }),
      ...(duplication === undefined ? {} : { duplication }),
    };
  });
}

const ENTITIES: Readonly<Record<string, string>> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'", nbsp: ' ' };
const plain = (html: string): string =>
  html
    .replace(/<[^<>]*>/g, '')
    .replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (whole, decimal?: string, hex?: string, name?: string) =>
      decimal
        ? String.fromCodePoint(Number(decimal))
        : hex
          ? String.fromCodePoint(Number.parseInt(hex, 16))
          : (ENTITIES[(name ?? '').toLowerCase()] ?? whole),
    );
/** The explanation of a rule, which SonarQube writes as HTML, as blocks of plain text, so that no markup of a server
    reaches the page. */
export function blocksOf(html: string): RuleBlock[] {
  const blocks: RuleBlock[] = [];
  const put = (kind: RuleBlock['kind'], text: string): void => {
    const said = kind === 'code' ? plain(text).replace(/^\n+/, '').trimEnd() : plain(text).replace(/\s+/g, ' ').trim();
    if (said) {
      blocks.push({ kind, text: said });
    }
  };
  for (const part of html.split(/(<pre\b[^>]*>[\s\S]*?<\/pre>)/i)) {
    if (/^<pre\b/i.test(part)) {
      put('code', part);
      continue;
    }
    for (const piece of part.split(/(?=<(?:p|h[1-6]|li|ul|ol|table|tr)\b)/i)) {
      put(/^<h[1-6]\b/i.test(piece) ? 'heading' : /^<li\b/i.test(piece) ? 'item' : 'text', piece);
    }
  }
  return blocks;
}
const SECTIONS: Readonly<Record<string, string>> = {
  introduction: 'What it is',
  root_cause: 'Why it matters',
  assess_the_problem: 'What is the risk',
  how_to_fix: 'How to fix it',
  resources: 'Read more',
};
/* the order a person reads them in */
const SECTION_ORDER = Object.keys(SECTIONS);
export interface SonarRule {
  readonly key: string;
  readonly name?: string;
  readonly langName?: string;
  readonly htmlDesc?: string;
  readonly descriptionSections?: ReadonlyArray<{ readonly key: string; readonly content: string }>;
}
/** A rule as the view explains it: its sections in the order they are read, each as blocks of plain text. */
export function ruleOf(rule: SonarRule): RuleExplained {
  const said = (rule.descriptionSections ?? []).filter(one => one.key in SECTIONS || one.key === 'default');
  const sections = said.length ? said : [{ key: 'default', content: rule.htmlDesc ?? '' }];
  return {
    key: rule.key,
    name: rule.name ?? rule.key,
    sections: [...sections]
      .sort((a, b) => SECTION_ORDER.indexOf(a.key) - SECTION_ORDER.indexOf(b.key))
      .map(one => ({ title: SECTIONS[one.key] ?? 'What it is', blocks: blocksOf(one.content) }))
      .filter(one => one.blocks.length),
  };
}
export const ruleNamed = (rule: SonarRule): RuleNamed => ({
  key: rule.key,
  name: rule.name ?? rule.key,
  language: rule.langName ?? '',
});

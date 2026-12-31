/* Filtering what an analysis found, counting it, and what to do first: the same for the page and for the agent. */
import { textOrder } from '../../../../../core/platform/texts/order';
import { testNameOf } from '../../../../libraries/library-dotnet/0.0.1/public';
import {
  SEVERITIES,
  SEVERITY_SAID,
  minutesSaid,
  type AnalyzedFile,
  type AnalysisFinding,
  type AnalysisReport,
  type FindingSeverity,
  type Quality,
} from './report';
import { nonEmpty } from '../../../../../core/platform/present';

/** What a person or the agent narrowed the findings to; what is left out narrows nothing. */
export interface FindingFilter {
  readonly text?: string | undefined;
  readonly severities?: readonly FindingSeverity[] | undefined;
  readonly qualities?: readonly Quality[] | undefined;
  readonly rules?: readonly string[] | undefined;
  /* a file, or a folder and all below it */
  readonly path?: string | undefined;
  readonly tag?: string | undefined;
  readonly onlyNew?: boolean | undefined;
}
export const isFiltering = (filter: FindingFilter): boolean =>
  Boolean(
    filter.text?.trim() ||
    filter.severities?.length ||
    filter.qualities?.length ||
    filter.rules?.length ||
    filter.path ||
    filter.tag ||
    filter.onlyNew,
  );

export const isBelow = (path: string, folder: string): boolean =>
  !folder || path === folder || path.startsWith(`${folder}/`);

/** The findings a filter leaves, in the order they were given. A search finds every word of it, in what a finding says,
    in its rule or in its file. */
export function filtered(report: AnalysisReport, filter: FindingFilter): AnalysisFinding[] {
  const words = (filter.text ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  const names = new Map(words.length ? report.rules.map(one => [one.key, one.name.toLowerCase()]) : []);
  const { severities = [], qualities = [], rules = [], path = '', tag } = filter;
  return report.findings.filter(one => {
    if (
      (severities.length && !severities.includes(one.severity)) ||
      (qualities.length && !qualities.includes(one.quality)) ||
      (rules.length && !rules.includes(one.rule)) ||
      !isBelow(one.path, path) ||
      (tag && !one.tags.includes(tag)) ||
      (filter.onlyNew && !one.isNew)
    ) {
      return false;
    }
    const said = words.length
      ? `${one.message}\n${one.path}\n${one.rule}\n${names.get(one.rule) ?? ''}\n${one.tags.join(' ')}`.toLowerCase()
      : '';
    return words.every(word => said.includes(word));
  });
}

/** How a person has the findings put in order. */
export const ORDERS = { severity: 'Severity', effort: 'Quickest first', file: 'File', rule: 'Rule' } as const;
export type FindingOrder = keyof typeof ORDERS;
const weightOf = (one: AnalysisFinding): number => SEVERITIES.indexOf(one.severity);
const inFile = (a: AnalysisFinding, b: AnalysisFinding): number =>
  textOrder(a.path, b.path) || (a.line ?? 0) - (b.line ?? 0);
/** The findings in the order a person chose, those that are alike by the place they are in. */
export function ordered(findings: readonly AnalysisFinding[], order: FindingOrder): AnalysisFinding[] {
  const by: Record<FindingOrder, (a: AnalysisFinding, b: AnalysisFinding) => number> = {
    severity: (a, b) => weightOf(a) - weightOf(b) || inFile(a, b),
    effort: (a, b) => a.effort - b.effort || weightOf(a) - weightOf(b) || inFile(a, b),
    file: inFile,
    rule: (a, b) => textOrder(a.rule, b.rule) || inFile(a, b),
  };
  return [...findings].sort(by[order]);
}

/** How many there are of each, by what a finding is counted by. */
export function countedBy<K extends string>(
  findings: readonly AnalysisFinding[],
  of: (one: AnalysisFinding) => K,
): Map<K, number> {
  const counts = new Map<K, number>();
  for (const one of findings) {
    counts.set(of(one), (counts.get(of(one)) ?? 0) + 1);
  }
  return counts;
}

/** The findings of one rule together. */
export interface RuleGroup {
  readonly rule: string;
  readonly name: string;
  readonly severity: FindingSeverity;
  readonly count: number;
  readonly effort: number;
  readonly files: number;
}
/** The rules with findings, the worst first, and of those as bad the one with the most. */
export function rulesOf(report: AnalysisReport, findings: readonly AnalysisFinding[]): RuleGroup[] {
  const names = new Map(report.rules.map(one => [one.key, one.name]));
  const groups = new Map<string, AnalysisFinding[]>();
  for (const one of findings) {
    const group = groups.get(one.rule);
    if (group) {
      group.push(one);
    } else {
      groups.set(one.rule, [one]);
    }
  }
  return [...groups]
    .map(([rule, all]): RuleGroup => ({
      rule,
      name: names.get(rule) ?? all[0]?.message ?? rule,
      severity: SEVERITIES.find(one => all.some(each => each.severity === one)) ?? 'info',
      count: all.length,
      effort: effortIn(all),
      files: new Set(all.map(one => one.path)).size,
    }))
    .sort(
      (a, b) =>
        SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity) ||
        b.count - a.count ||
        textOrder(a.name, b.name),
    );
}

/** How long findings take together, in minutes, as SonarQube thinks. */
export const effortIn = (findings: readonly AnalysisFinding[]): number =>
  findings.reduce((sum, one) => sum + one.effort, 0);

/** Something to do, the most pressing first. */
export interface ToDo {
  readonly key: string;
  readonly severity: FindingSeverity;
  readonly says: string;
  readonly why: string;
  /* where it leads: the findings of a rule, a test or a file whose lines no test runs */
  readonly leads:
    | { readonly to: 'findings'; readonly filter: FindingFilter }
    | { readonly to: 'test'; readonly test: string }
    | { readonly to: 'coverage'; readonly path: string };
}
/* a file is worth a test of its own from this many lines no test runs */
const UNCOVERED_LINES = 10;

const lastOf = (name: string): string => testNameOf({ name }).split('.').slice(-2).join('.');
export const fileNameOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1);
const some = (count: number, one: string, more = `${one}s`): string => `${count} ${count === 1 ? one : more}`;

/** What to do first: the tests that fail, then the findings rule by rule, the worst first and those that take little time
    before those that take long, then the files with the most lines no test runs. */
export function toDo(report: AnalysisReport, most = 12): ToDo[] {
  const failed = (report.tests ?? [])
    .filter(one => one.outcome === 'failed')
    .map((one): ToDo => ({
      key: `test:${one.name}`,
      severity: 'blocker',
      says: `Fix the test ${lastOf(one.name)}`,
      why: nonEmpty(one.message?.split('\n')[0]?.trim()) ?? 'It fails.',
      leads: { to: 'test', test: one.name },
    }));
  const rules = rulesOf(report, report.findings);
  const byRule = [...rules]
    .sort(
      (a, b) =>
        SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity) || a.effort / a.count - b.effort / b.count,
    )
    .map((one): ToDo => ({
      key: `rule:${one.rule}`,
      severity: one.severity,
      says: one.name,
      why: `${some(one.count, 'finding')} in ${some(one.files, 'file')}${one.effort ? `, about ${minutesSaid(one.effort)}` : ''}`,
      leads: { to: 'findings', filter: { rules: [one.rule] } },
    }));
  const bare = report.files
    .filter(one => !one.test && (one.uncovered ?? 0) >= UNCOVERED_LINES)
    .sort((a, b) => (b.uncovered ?? 0) - (a.uncovered ?? 0))
    .slice(0, 4)
    .map((one): ToDo => ({
      key: `cover:${one.path}`,
      severity: 'low',
      says: `Test ${fileNameOf(one.path)}`,
      why: `${some(one.uncovered ?? 0, 'line')} of ${one.toCover ?? 0} run in no test`,
      leads: { to: 'coverage', path: one.path },
    }));
  /* what is of little weight comes after the tests that are missing */
  const pressing = byRule.filter(one => one.severity !== 'low' && one.severity !== 'info');
  const rest = byRule.filter(one => one.severity === 'low' || one.severity === 'info');
  return [...failed, ...pressing, ...bare, ...rest].slice(0, most);
}

/** Findings as text a person can paste, one to a line, as an instruction for an agent or a list for a colleague. */
export function findingsSaid(report: AnalysisReport, findings: readonly AnalysisFinding[], folder = ''): string {
  const names = new Map(report.rules.map(one => [one.key, one.name]));
  return findings
    .map(one => {
      const file = one.path
        ? `${folder ? `${folder}/` : ''}${one.path}${one.line ? `:${one.line}` : ''}`
        : 'The project';
      return `- ${file}: ${one.message} (${SEVERITY_SAID[one.severity]}, ${one.rule} ${names.get(one.rule) ?? ''})`;
    })
    .join('\n');
}

/** The files with the most lines no test runs, the most first. */
export const leastCovered = (files: readonly AnalyzedFile[]): AnalyzedFile[] =>
  files
    .filter(one => (one.toCover ?? 0) > 0)
    .sort((a, b) => (b.uncovered ?? 0) - (a.uncovered ?? 0) || textOrder(a.path, b.path));

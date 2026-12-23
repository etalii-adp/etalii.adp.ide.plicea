/* What an analysis came to, as the service keeps it for a person and the page and the agent read it: one shape for what
   SonarQube says of the code and what the tests came to. Every path is one from the folder of the solution or project
   that was analysed, with forward slashes. */
import type { TestResult } from '../../../../libraries/library-dotnet/0.0.1/public';

/** How bad a finding is, the worst first, in SonarQube's own words. */
export const SEVERITIES = ['blocker', 'high', 'medium', 'low', 'info'] as const;
export type FindingSeverity = (typeof SEVERITIES)[number];
export const SEVERITY_SAID: Readonly<Record<FindingSeverity, string>> = {
  blocker: 'Blocker',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
  info: 'Info',
};

/** What a finding is about: a quality of the software, or a hotspot of security that a person has to look at. */
export const QUALITIES = ['reliability', 'security', 'maintainability', 'hotspot'] as const;
export type Quality = (typeof QUALITIES)[number];
export const QUALITY_SAID: Readonly<Record<Quality, string>> = {
  reliability: 'Reliability',
  security: 'Security',
  maintainability: 'Maintainability',
  hotspot: 'Security hotspot',
};

export interface AnalysisFinding {
  readonly key: string;
  readonly rule: string;
  readonly severity: FindingSeverity;
  readonly quality: Quality;
  readonly message: string;
  /* the file it is in; empty where it is of the project as a whole */
  readonly path: string;
  readonly line?: number;
  /* how long SonarQube thinks it takes to put right, in minutes */
  readonly effort: number;
  readonly tags: readonly string[];
  /* whether the analysis before this one did not have it */
  readonly isNew?: true;
}

/** A file of the code and what was measured of it. */
export interface AnalysedFile {
  readonly path: string;
  /* the lines of code in it, without the empty ones and the comments */
  readonly lines: number;
  readonly complexity: number;
  readonly cognitive: number;
  readonly duplicated: number;
  /* the lines a test can run and those none ran; none where the coverage was not measured */
  readonly toCover?: number;
  readonly uncovered?: number;
  readonly coverage?: number;
  /* whether it is code of a test */
  readonly test?: true;
}

export interface GateCondition {
  readonly metric: string;
  readonly ok: boolean;
  readonly actual: string;
  readonly needed: string;
}
export interface Gate {
  readonly status: 'passed' | 'failed' | 'none';
  readonly conditions: readonly GateCondition[];
}

export interface Totals {
  readonly lines: number;
  readonly complexity: number;
  /* the part of the lines that is a copy of others, of 100 */
  readonly duplication: number;
  readonly coverage?: number;
  readonly uncovered?: number;
  /* from A, the best, to E, by quality */
  readonly ratings: Readonly<Partial<Record<Quality, string>>>;
}

/** One analysis of those SonarQube remembers, as a trend is drawn of. */
export interface HistoryPoint {
  readonly at: string;
  readonly findings: number;
  readonly lines?: number;
  readonly coverage?: number;
  readonly duplication?: number;
}

export interface RuleNamed {
  readonly key: string;
  readonly name: string;
  readonly language: string;
}

export interface AnalysisReport {
  readonly at: string;
  /* how long the analysis took, in milliseconds */
  readonly took: number;
  /* the address of the project on the server, and the key it is kept under there */
  readonly address: string;
  readonly key: string;
  readonly server: string;
  readonly configuration: string;
  /* the folder it is of, from the project's root folder */
  readonly folder: string;
  readonly gate: Gate;
  readonly totals: Totals;
  readonly files: readonly AnalysedFile[];
  readonly findings: readonly AnalysisFinding[];
  /* how many findings SonarQube has, which may be more than are listed */
  readonly found: number;
  /* how many findings of the analysis before are gone; none where there was none before */
  readonly fixed?: number;
  readonly rules: readonly RuleNamed[];
  readonly history: readonly HistoryPoint[];
  /* what the tests came to; none where they were not run */
  readonly tests?: readonly TestResult[];
  /* whether the coverage was asked for */
  readonly covered: boolean;
  /* what a person should know of how it went, as a project of tests that measures no coverage */
  readonly notes: readonly string[];
}

/** The steps of an analysis, in their order. */
export const STEPS = {
  begin: 'Starting the scanner',
  build: 'Building',
  test: 'Running the tests',
  end: 'Sending the results',
  wait: 'Waiting for SonarQube',
  read: 'Reading the results',
} as const;
export type Step = keyof typeof STEPS;

/** An analysis that runs. */
export interface Progress {
  readonly step: Step;
  readonly steps: readonly Step[];
  readonly startedAt: number;
}

/** What is there of what an analysis needs, for the list a person works through the first time. */
export interface Setup {
  readonly programs: boolean;
  readonly sdk: Checked;
  readonly scanner: Checked;
  readonly server: Checked & { readonly address: string };
  readonly token: Checked;
}
export interface Checked {
  readonly ok: boolean;
  /* what it is, or why it is not there */
  readonly said: string;
}
export const isReady = (setup: Setup): boolean =>
  setup.programs && setup.sdk.ok && setup.scanner.ok && setup.server.ok && setup.token.ok;

/** A rule as SonarQube explains it: its parts in plain blocks of text. */
export interface RuleExplained {
  readonly key: string;
  readonly name: string;
  readonly sections: readonly RuleSection[];
}
export interface RuleSection {
  readonly title: string;
  readonly blocks: readonly RuleBlock[];
}
export interface RuleBlock {
  readonly kind: 'text' | 'heading' | 'code' | 'item';
  readonly text: string;
}

/* what the service tells the page while an analysis runs */
export const PROGRESS = 'progress';
export const LINES = 'lines';
export const DONE = 'done';
export interface ProgressTold {
  readonly item: string;
  readonly progress: Progress;
}
export interface LinesTold {
  readonly item: string;
  readonly lines: readonly string[];
}
export interface DoneTold {
  readonly item: string;
}

/** Minutes in words, as SonarQube counts a day of work: 1 d is 8 hours. */
export function minutesSaid(minutes: number): string {
  if (minutes < 60) {
    return `${Math.round(minutes)} min`;
  }
  if (minutes < 480) {
    const hours = Math.floor(minutes / 60);
    const rest = Math.round(minutes % 60);
    return rest ? `${hours} h ${rest} min` : `${hours} h`;
  }
  const days = Math.floor(minutes / 480);
  const hours = Math.round((minutes % 480) / 60);
  return hours ? `${days} d ${hours} h` : `${days} d`;
}
/** Milliseconds in words. */
export function tookSaid(ms: number): string {
  if (ms < 1000) {
    return `${Math.round(ms)} ms`;
  }
  const seconds = ms / 1000;
  return seconds < 60
    ? `${seconds < 10 ? seconds.toFixed(1) : Math.round(seconds)} s`
    : `${Math.floor(seconds / 60)} min ${Math.round(seconds % 60)} s`;
}
/** A part of 100 in words, with one decimal where it has one. */
export const percentSaid = (value: number): string => `${Number(value.toFixed(1))}%`;

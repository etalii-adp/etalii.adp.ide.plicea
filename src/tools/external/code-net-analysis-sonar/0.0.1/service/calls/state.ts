/* What is known of the analysis of a project: whether it runs, its lines and its report. */
import type { AgentParameters } from '../../../../../../core/platform/service/agent';
import type { AnalysisReport, Progress, Step } from '../../format/report';
import { type BuildDiagnostic, slashed } from '../../../../../libraries/library-dotnet/0.0.1/public';
import type { ToolServiceHost } from '../../../../../../core/platform/service/tool-service';
import { folderOf } from './local';

export const args = (
  properties: AgentParameters['properties'] = {},
  required: readonly string[] = [],
): AgentParameters => ({
  type: 'object',
  properties,
  required,
});

export const NO_PROGRAMS =
  'An analysis builds the code, so it needs Plicea on your own computer, with the .NET SDK and a SonarQube server.';
export const NO_TOKEN = 'No token of SonarQube is set: set one in Settings > Tools > .NET Sonar analysis.';
export const NO_REPORT = 'The code was not analyzed yet: run the analysis first.';

/** What an analysis came to: its report, or the step it did not get past and why. */
export interface Analyzed {
  readonly report: AnalysisReport | null;
  readonly failed?: { readonly step: Step; readonly why: string; readonly errors: readonly BuildDiagnostic[] };
  readonly stopped?: true;
}
/** What a page finds when it opens: the last report, and the analysis that runs. */
export interface State {
  /* the report is the one the page said it has, and is not sent again */
  readonly same?: true;
  readonly report: AnalysisReport | null;
  readonly progress: Progress | null;
  /* the last lines the analysis that runs wrote, and how many it wrote in all: a guest of a collaboration, whom the
     console is told nothing, reads them here */
  readonly lines: readonly string[];
  readonly written: number;
  /* what the levels say of taking in the tests and the coverage, until the person chooses in the view */
  readonly tests: boolean;
  readonly coverage: boolean;
}

/* the analysis that runs */
export interface Running {
  readonly key: string;
  stop: () => void;
  progress: Progress;
  lines: string[];
  written: number;
}
/* the lines a page that opens while an analysis runs is shown of it */
export const SHOWN_LINES = 400;
export const keyOf = (host: ToolServiceHost): string => `${host.account}/${host.project}/${host.item}`;

/* where the item's file is; refused where the program runs nothing */
export function placeOf(host: ToolServiceHost): { root: string; file: string; at?: string } {
  if (!host.where || !host.offered.processes) {
    throw new Error(NO_PROGRAMS);
  }
  return host.where;
}
/* the folder of the item from the project's root folder, as the page opens its files by */
export function projectFolderOf({ root, file, at = '' }: { root: string; file: string; at?: string }): string {
  const base = `${slashed(root).replace(/\/$/, '')}/`;
  const folder = `${slashed(folderOf(file))}/`;
  const below = folder.toLowerCase().startsWith(base.toLowerCase()) ? folder.slice(base.length, -1) : '';
  return [at, below].filter(Boolean).join('/');
}

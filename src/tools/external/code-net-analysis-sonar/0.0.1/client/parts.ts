/* What the panels of the Analysis view say of a file, a folder, a test and a finding, and the icons and colours they
   are told by (parts.tsx draws them). A colour never tells something alone: the icon and the word are beside it. */
import type { FindingSeverity } from '../format/report';
import { SEVERITY_SAID, tookSaid } from '../format/report';
import { fileNameOf } from '../format/query';
import type { Part, Said } from './graph';
import { heatColour, heatOf } from './graph';
import type { Branch } from './layout';
import { METRICS, metricOf, metricSaid, type FileRow, type Metric, type TestRow, type AnalysisView } from './opened';
import { namesIn } from '../../../../../core/platform/fields';

export const SEVERITY_MARK: Readonly<Record<FindingSeverity, readonly [icon: string, colour: string]>> = {
  blocker: ['stop', 'var(--red)'],
  high: ['error', 'var(--orange)'],
  medium: ['warning', 'var(--yellow)'],
  low: ['down', 'var(--blue)'],
  info: ['info', 'var(--muted)'],
};
export const OUTCOME_MARK: Readonly<Record<string, readonly [icon: string, colour: string, said: string]>> = {
  passed: ['check', 'var(--green)', 'Passed'],
  failed: ['x', 'var(--red)', 'Failed'],
  skipped: ['minus', 'var(--yellow)', 'Skipped'],
};
export const outcomeOf = (outcome: string): readonly [icon: string, colour: string, said: string] =>
  OUTCOME_MARK[outcome] ?? ['clock', 'var(--muted)', 'Not run'];

export const severityParts = (counts: ReadonlyArray<{ key: FindingSeverity; count: number }>): Part[] =>
  counts.map(({ key, count }) => ({
    key,
    label: SEVERITY_SAID[key],
    value: count,
    icon: SEVERITY_MARK[key][0],
    colour: SEVERITY_MARK[key][1],
  }));
export const outcomeParts = (tests: readonly TestRow[]): Part[] =>
  Object.entries(OUTCOME_MARK).map(([key, [icon, colour, label]]) => ({
    key,
    label,
    icon,
    colour,
    value: tests.filter(one => one.test.outcome === key).length,
  }));

/* the hottest a file is in a metric, which the shades of the heat map go up to; a part of 100 goes up to all of it */
export const mostOf = (files: readonly FileRow[], metric: Metric): number =>
  metric === 'uncovered' ? 100 : files.reduce((most, one) => Math.max(most, one[metric]), 0);
export const fileColour =
  (metric: Metric, most: number) =>
  (of: Branch<FileRow>): string =>
    heatColour(heatOf(metricOf(of.leaves, metric), most));
/** What the heat map of the files says of a block under the pointer, the metric it is coloured by first. */
export function fileSaid(of: Branch<FileRow>, metric: Metric, isCovered: boolean): Said {
  const rows = namesIn(METRICS)
    .filter(one => one !== 'uncovered' || isCovered)
    .sort((a, b) => Number(b === metric) - Number(a === metric))
    .map(one => [metricSaid(metricOf(of.leaves, one), one), METRICS[one].toLowerCase()] as const);
  const lines = of.leaves.reduce((sum, one) => sum + one.lines, 0);
  return {
    title: of.children.length ? `${of.path} (${of.leaves.length} files)` : of.path,
    rows: [...rows, [String(lines), 'lines of code']],
  };
}
export const isTestLeaf = (of: Branch<TestRow>): boolean => !of.children.length;

const isWorst = (of: Branch<TestRow>): string =>
  of.leaves.some(one => one.test.outcome === 'failed')
    ? 'failed'
    : of.leaves.some(one => one.test.outcome === 'skipped')
      ? 'skipped'
      : (of.leaves[0]?.test.outcome ?? '');
export const testOutcome = (of: Branch<TestRow>): readonly [icon: string, colour: string, said: string] =>
  outcomeOf(isWorst(of));
const timeOf = (of: Branch<TestRow>): number => of.leaves.reduce((most, one) => Math.max(most, one.test.ms), 0);
export const testColour =
  (byTime: boolean, slowest: number) =>
  (of: Branch<TestRow>): string =>
    byTime ? heatColour(heatOf(timeOf(of), slowest)) : `color-mix(in srgb, ${testOutcome(of)[1]} 34%, var(--editor))`;
export const testBlockName = (of: Branch<TestRow>): string =>
  isTestLeaf(of) ? (of.leaves[0]?.label ?? of.name) : of.name.replaceAll('/', '.');
/** What the heat map of the tests says of a block under the pointer: how a test went, or those of a class or folder. */
export function testSaid(of: Branch<TestRow>): Said {
  const [first] = of.leaves;
  if (isTestLeaf(of) && first) {
    return {
      title: first.label,
      rows: [
        [outcomeOf(first.test.outcome)[2], ''],
        [tookSaid(first.test.ms), 'it took'],
      ],
    };
  }
  return {
    title: of.path.replaceAll('/', '.'),
    rows: outcomeParts(of.leaves)
      .filter(one => one.value)
      .map(one => [String(one.value), one.label.toLowerCase()]),
  };
}

/** The folder of a path, for the dim text after a file's name. */
export const folderSaid = (path: string): string =>
  path.slice(0, Math.max(0, path.length - fileNameOf(path).length - 1));

/** The steps of a path below a folder of the heat map, each with the folder it leads to. */
export const stepsTo = (folder: string): Array<{ readonly name: string; readonly path: string }> =>
  folder.split('/').flatMap((name, index, all) => (name ? [{ name, path: all.slice(0, index + 1).join('/') }] : []));

export const linesSaid = ([from, to]: readonly [number, number]): string =>
  from === to ? String(from) : `${from} to ${to}`;

export const pickIn =
  (v: AnalysisView) =>
  (path: string, isFolder: boolean): void => {
    v.show(isFolder ? { folder: path } : { file: path });
  };

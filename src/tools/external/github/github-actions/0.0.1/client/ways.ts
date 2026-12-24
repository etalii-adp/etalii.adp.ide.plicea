/* What the Toolbox of a workflow offers: the events people start most workflows by, the kinds of job, and the steps
   most jobs have, each as it is added; and the ways to work on the canvas. */
import { relationWays, type ToolboxEntry, type ToolboxGroup } from '../../../../../../core/client/common/tool/kit';
import type { JobMade, StepMade } from '../format/edit';
import { COMMON } from '../format/events';

interface Offered<T> {
  readonly id: string;
  readonly label: string;
  readonly icon: string;
  readonly made: T;
}

export const STEPS: ReadonlyArray<Offered<StepMade>> = [
  { id: 'run', label: 'Run Commands', icon: 'code', made: { name: 'Run a command', run: 'echo "Hello"' } },
  {
    id: 'checkout',
    label: 'Check Out Code',
    icon: 'branch',
    made: { name: 'Check out the code', uses: 'actions/checkout@v7' },
  },
  {
    id: 'action',
    label: 'Use an Action',
    icon: 'plug',
    made: { name: 'Use an action', uses: 'actions/github-script@v9', with: { script: "core.info('Hello')" } },
  },
  {
    id: 'node',
    label: 'Set Up Node.js',
    icon: 'braces',
    made: { name: 'Set up Node.js', uses: 'actions/setup-node@v7', with: { 'node-version': '24' } },
  },
  {
    id: 'python',
    label: 'Set Up Python',
    icon: 'braces',
    made: { name: 'Set up Python', uses: 'actions/setup-python@v7', with: { 'python-version': '3.13' } },
  },
  {
    id: 'dotnet',
    label: 'Set Up .NET',
    icon: 'braces',
    made: { name: 'Set up .NET', uses: 'actions/setup-dotnet@v6', with: { 'dotnet-version': '10.0.x' } },
  },
  {
    id: 'cache',
    label: 'Cache Files',
    icon: 'reload',
    made: {
      name: 'Cache files',
      uses: 'actions/cache@v6',
      with: { path: '~/.cache', key: '${{ runner.os }}-cache' },
    },
  },
  {
    id: 'upload',
    label: 'Upload Artifact',
    icon: 'push',
    made: { name: 'Upload the result', uses: 'actions/upload-artifact@v7', with: { name: 'result', path: 'dist' } },
  },
  {
    id: 'download',
    label: 'Download Artifact',
    icon: 'download',
    made: { name: 'Download the result', uses: 'actions/download-artifact@v8', with: { name: 'result' } },
  },
];

const FIRST: readonly StepMade[] = [{ name: 'Check out the code', uses: 'actions/checkout@v7' }];
export const JOBS: ReadonlyArray<Offered<JobMade>> = [
  { id: 'job', label: 'Job', icon: 'server', made: { name: 'New job', steps: FIRST } },
  {
    id: 'matrix',
    label: 'Job on Several Systems',
    icon: 'canvas',
    made: {
      name: 'Test on ${{ matrix.os }}',
      id: 'test',
      runsOn: '${{ matrix.os }}',
      strategy: { matrix: { os: ['ubuntu-latest', 'windows-latest', 'macos-latest'] } },
      steps: FIRST,
    },
  },
  {
    id: 'call',
    label: 'Call a Workflow',
    icon: 'external',
    made: { name: 'Call a workflow', uses: './.github/workflows/build.yml' },
  },
];

const EVENT_ICONS: Readonly<Record<string, string>> = {
  push: 'push',
  pull_request: 'merge',
  merge_group: 'list',
  workflow_dispatch: 'user',
  schedule: 'clock',
  release: 'tagi',
  workflow_call: 'external',
  workflow_run: 'flow',
};
export const iconOfEvent = (event: string): string => EVENT_ICONS[event] ?? 'sparkle';

const entry = (sort: string, one: { id: string; label: string; icon: string }, colour: string): ToolboxEntry => ({
  id: `${sort}.${one.id}`,
  label: one.label,
  icon: one.icon,
  colour,
});

export const OFFERS: readonly ToolboxGroup[] = [
  { title: 'Jobs', entries: JOBS.map(one => entry('job', one, 'blue')) },
  { title: 'Steps', entries: STEPS.map(one => entry('step', one, 'teal')) },
  {
    title: 'Starts On',
    entries: COMMON.map(one => entry('event', { id: one.id, label: one.label, icon: iconOfEvent(one.id) }, 'yellow')),
  },
];

export const WAYS = relationWays(
  'Click a job, a step or an event to select it, Shift-click to add to the selection, drag over the empty canvas to select with a frame, and drag a step to another place or another job',
  'Drag from a job to another to let the second wait for the first',
);

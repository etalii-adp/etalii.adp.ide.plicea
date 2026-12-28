/* What the .NET tools draw of building, testing and running, in their designers and their Tests view: the bar of
   actions at the top (the configuration, Build, Run, Debug and Stop, as Rider's and Visual Studio's toolbars
   offer them). What a build or a run writes shows in the Console tool window (ide-console). What it shows is worked out
   in runner.ts. */
import { Dropdown } from '../../../../../core/client/portal/tool/kit';
import type { VNode } from 'preact';
import { ActionBar } from '../../../../libraries/library-code-designer/0.0.1/client/public';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import type { DotnetRuns } from './runner';

/** The bar of actions of a solution or a project. */
export const RunBar = ({
  runs,
  configurations,
  configuration,
  choose,
  runnable,
  run,
  debug,
}: {
  runs: DotnetRuns;
  configurations: readonly string[];
  configuration: string;
  choose: (configuration: string) => void;
  /* whether there is a program to start; tests are run by .NET XUnit Tests where a person added it */
  runnable: boolean;
  /* where a solution chooses which project runs, Run and Debug say so themselves */
  run: () => void;
  debug: () => void;
}): VNode => {
  const busy = runs.doing !== null;
  return (
    <ActionBar
      label="Build and run"
      doing={
        runs.doing === 'build'
          ? 'Building'
          : runs.doing === 'test'
            ? 'Testing'
            : runs.running
              ? 'Running'
              : runs.built === false
                ? 'Build failed'
                : runs.built
                  ? 'Built'
                  : ''
      }
    >
      <Dropdown
        class="cd-config"
        title="Build type"
        aria-label="Build type"
        value={configuration}
        onChange={event => {
          choose(event.currentTarget.value);
        }}
      >
        {configurations.map(one => (
          <option key={one} value={one}>
            {one}
          </option>
        ))}
      </Dropdown>
      <button type="button" class="btn net-build" disabled={busy} onClick={() => void runs.build(configuration)}>
        {ico('hammer')}
        Build
      </button>
      {runnable ? (
        <>
          <button type="button" class="btn net-run" disabled={busy} title="Run" onClick={run}>
            {ico('play', 'c-green')}
            Run
          </button>
          <button type="button" class="btn net-debug" disabled={busy} title="Debug" onClick={debug}>
            {ico('bug', 'c-green')}
            Debug
          </button>
        </>
      ) : null}
      {runs.running ? (
        <button type="button" class="btn net-stop" title="Stop" onClick={runs.stop}>
          {ico('stop', 'c-red')}
          Stop
        </button>
      ) : null}
    </ActionBar>
  );
};

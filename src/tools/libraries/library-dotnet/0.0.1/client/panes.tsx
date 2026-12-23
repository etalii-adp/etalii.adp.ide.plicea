/* What the .NET tools draw of building, testing and running, in their designers and their Tests view: the bar of
   actions at the top (the configuration, Build, Run, Debug and Stop, as Rider's and Visual Studio's toolbars
   offer them) and the output of the last build or run, as a console shows it. What it shows is worked out in
   runner.ts. */
import type { VNode } from 'preact';
import { useFollowEnd } from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import type { DotnetRuns, Written } from './runner';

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
    <div class="net-bar" role="toolbar" aria-label="Build and run">
      <select
        class="in net-config"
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
      </select>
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
      <span class="net-doing" aria-live="polite">
        {runs.doing === 'build'
          ? 'Building'
          : runs.doing === 'test'
            ? 'Testing'
            : runs.running
              ? 'Running'
              : runs.built === false
                ? 'Build failed'
                : runs.built
                  ? 'Built'
                  : ''}
      </span>
    </div>
  );
};

/** What the last build, run of tests or program wrote; none says what it shows before anything was. */
export const OutputPane = ({
  lines,
  clear,
  title = 'Output',
  none = 'Nothing was built or run yet.',
}: {
  lines: readonly Written[];
  clear: () => void;
  title?: string;
  none?: string;
}): VNode => {
  const end = useFollowEnd<HTMLPreElement>(lines);
  return (
    <div class="net-output">
      <div class="net-output-head">
        <span>{title}</span>
        <button type="button" class="ib" title="Clear" aria-label="Clear" disabled={!lines.length} onClick={clear}>
          {ico('trash')}
        </button>
      </div>
      <pre class="net-lines" role="log" ref={end.ref} onScroll={end.onScroll}>
        {lines.length
          ? lines.map((one, at) => (
              <div key={at} class={one.err ? 'net-err' : undefined}>
                {one.line}
              </div>
            ))
          : none}
      </pre>
    </div>
  );
};

/* What the Python tools draw of installing, compiling and running, in their designers: the bar of actions at the top
   (Install, Compile, the program to run with its parameters, Run, Debug and Stop, as PyCharm's toolbar offers them).
   What they write shows in the Console tool window (ide-console). What it shows is worked out in look.ts and runner.ts. */
import type { VNode } from 'preact';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import type { PythonActions } from './look';
import { doingOf } from './runner';

/** The bar of actions of a workspace or a project. */
export const RunBar = ({ d }: { d: PythonActions }): VNode => {
  const { runs } = d;
  const busy = runs.doing !== null;
  return (
    <div class="python-bar" role="toolbar" aria-label="Compile and run">
      <button
        type="button"
        class="btn python-install"
        title="Installs it and what it depends on into its virtual environment"
        disabled={busy}
        onClick={() => void runs.install()}
      >
        {ico('download')}
        Install
      </button>
      <button
        type="button"
        class="btn python-compile"
        title="Finds what cannot run, and what its types say is wrong, without running it"
        disabled={busy}
        onClick={() => void runs.compile()}
      >
        {ico('hammer')}
        Compile
      </button>
      {d.programs.length ? (
        <>
          <select
            class="in python-config"
            title="Program to run"
            aria-label="Program to run"
            value={d.program}
            onChange={event => {
              d.chooseProgram(event.currentTarget.value);
            }}
          >
            {d.programs.map(one => (
              <option key={one.value} value={one.value}>
                {one.label}
              </option>
            ))}
          </select>
          <input
            class="in python-parameters"
            title="What the program is given on its command line"
            aria-label="Parameters of the program"
            placeholder="Parameters"
            value={d.parameters}
            onChange={event => {
              d.setParameters(event.currentTarget.value);
            }}
          />
          <button type="button" class="btn python-run" disabled={busy} title="Run" onClick={d.run}>
            {ico('play', 'c-green')}
            Run
          </button>
          <button type="button" class="btn python-debug" disabled={busy} title="Debug" onClick={d.debug}>
            {ico('bug')}
            Debug
          </button>
        </>
      ) : null}
      {runs.running ? (
        <button type="button" class="btn python-stop" title="Stop" onClick={runs.stop}>
          {ico('stop', 'c-red')}
          Stop
        </button>
      ) : null}
      <span class="python-doing" aria-live="polite">
        {doingOf(runs)}
      </span>
    </div>
  );
};

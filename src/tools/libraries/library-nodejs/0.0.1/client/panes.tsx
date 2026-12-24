/* What the Node.js tools draw of installing, building, testing and running, in their designers and their Tests view:
   the bar of actions at the top (the script to run, Install, Build, Run and Stop, as WebStorm's npm tool window and
   Visual Studio Code's NPM Scripts offer them) and the output of the last install, build or run, as a console shows it.
   What it shows is worked out in runner.ts. */
import type { VNode } from 'preact';
import { useFollowEnd } from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { doingOf, type NodeRuns, type Written } from './runner';
import type { ScriptChoice } from './scripts';

/** The bar of actions of a solution or a package. */
export const RunBar = ({
  runs,
  scripts,
  script,
  choose,
  run,
}: {
  runs: NodeRuns;
  scripts: readonly ScriptChoice[];
  script: string;
  choose: (script: string) => void;
  run: () => void;
}): VNode => {
  const busy = runs.doing !== null;
  return (
    <div class="node-bar" role="toolbar" aria-label="Install, build and run">
      <button type="button" class="btn node-install" disabled={busy} onClick={() => void runs.install()}>
        {ico('download')}
        Install
      </button>
      <button type="button" class="btn node-build" disabled={busy} onClick={() => void runs.build()}>
        {ico('hammer')}
        Build
      </button>
      <select
        class="in node-config"
        title="Script to run"
        aria-label="Script to run"
        value={script}
        disabled={!scripts.length}
        onChange={event => {
          choose(event.currentTarget.value);
        }}
      >
        {scripts.length ? null : <option value="">No scripts</option>}
        {scripts.map(one => (
          <option key={one.value} value={one.value}>
            {one.label}
          </option>
        ))}
      </select>
      <button type="button" class="btn node-run" disabled={busy || !script} title="Run" onClick={run}>
        {ico('play', 'c-green')}
        Run
      </button>
      {runs.running || runs.working ? (
        <button type="button" class="btn node-stop" title="Stop" onClick={runs.stop}>
          {ico('stop', 'c-red')}
          Stop
        </button>
      ) : null}
      <span class="node-doing" aria-live="polite">
        {doingOf(runs)}
      </span>
    </div>
  );
};

/** What the last install, build, run of tests or script wrote. */
export const OutputPane = ({ lines, clear }: { lines: readonly Written[]; clear: () => void }): VNode => {
  const end = useFollowEnd<HTMLPreElement>(lines);
  return (
    <div class="node-output">
      <div class="node-output-head">
        <span>Output</span>
        <button type="button" class="ib" title="Clear" aria-label="Clear" disabled={!lines.length} onClick={clear}>
          {ico('trash')}
        </button>
      </div>
      <pre class="node-lines" role="log" ref={end.ref} onScroll={end.onScroll}>
        {lines.length
          ? lines.map((one, at) => (
              <div key={at} class={one.err ? 'node-err' : undefined}>
                {one.line}
              </div>
            ))
          : 'Nothing was installed, built or run yet.'}
      </pre>
    </div>
  );
};

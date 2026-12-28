/* What the Node.js tools draw of installing, building, testing and running, in their designers and their Tests view:
   the bar of actions at the top (the script to run, Install, Build, Run and Stop, as WebStorm's npm tool window and
   Visual Studio Code's NPM Scripts offer them).
   What they write shows in the Console tool window (ide-console). What it shows is worked out in runner.ts. */
import { Dropdown } from '../../../../../core/client/portal/tool/kit';
import type { VNode } from 'preact';
import { ActionBar } from '../../../../libraries/library-code-designer/0.0.1/client/public';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { doingOf, type NodeRuns } from './runner';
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
    <ActionBar label="Install, build and run" doing={doingOf(runs)}>
      <button type="button" class="btn node-install" disabled={busy} onClick={() => void runs.install()}>
        {ico('download')}
        Install
      </button>
      <button type="button" class="btn node-build" disabled={busy} onClick={() => void runs.build()}>
        {ico('hammer')}
        Build
      </button>
      <Dropdown
        class="cd-config"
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
      </Dropdown>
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
    </ActionBar>
  );
};

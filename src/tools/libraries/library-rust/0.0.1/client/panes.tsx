/* What the Rust tools draw of building, checking and running, in their designers: the bar of actions at the top (the
   profile, Build, Check, the program to run, Run and Stop, as RustRover's toolbar offers them).
   What they write shows in the Console tool window (ide-console). What it shows is worked out in look.ts and runner.ts. */
import { Dropdown } from '../../../../../core/client/portal/tool/kit';
import type { VNode } from 'preact';
import { ActionBar } from '../../../../libraries/library-code-designer/0.0.1/client/public';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { PROFILES } from '../service/calls/calls';
import type { RustActions } from './look';
import { doingOf } from './runner';

/** The bar of actions of a workspace or a crate. */
export const RunBar = ({ d }: { d: RustActions }): VNode => {
  const { runs } = d;
  const busy = runs.doing !== null;
  return (
    <ActionBar label="Build and run" doing={doingOf(runs)}>
      <Dropdown
        class="cd-config"
        title="Profile"
        aria-label="Profile"
        value={d.profile}
        onChange={event => {
          d.chooseProfile(event.currentTarget.value);
        }}
      >
        {PROFILES.map(one => (
          <option key={one} value={one}>
            {one === 'debug' ? 'Debug' : 'Release'}
          </option>
        ))}
      </Dropdown>
      <button type="button" class="btn rust-build" disabled={busy} onClick={() => void runs.build(d.profile)}>
        {ico('hammer')}
        Build
      </button>
      <button
        type="button"
        class="btn rust-check"
        title="Finds what does not compile without building it"
        disabled={busy}
        onClick={() => void runs.check()}
      >
        {ico('check')}
        Check
      </button>
      {d.programs.length ? (
        <>
          <Dropdown
            class="cd-config"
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
          </Dropdown>
          <button type="button" class="btn rust-run" disabled={busy} title="Run" onClick={d.run}>
            {ico('play', 'c-green')}
            Run
          </button>
        </>
      ) : null}
      {runs.running ? (
        <button type="button" class="btn rust-stop" title="Stop" onClick={runs.stop}>
          {ico('stop', 'c-red')}
          Stop
        </button>
      ) : null}
    </ActionBar>
  );
};

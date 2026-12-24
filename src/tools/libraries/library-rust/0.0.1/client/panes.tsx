/* What the Rust tools draw of building, checking and running, in their designers: the bar of actions at the top (the
   profile, Build, Check, the program to run, Run and Stop, as RustRover's toolbar offers them) and the output of the
   last build or run, as a console shows it. What it shows is worked out in look.ts and runner.ts. */
import type { VNode } from 'preact';
import { useFollowEnd } from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { PROFILES } from '../calls';
import type { RustActions } from './look';
import { doingOf, type Written } from './runner';

/** The bar of actions of a workspace or a crate. */
export const RunBar = ({ d }: { d: RustActions }): VNode => {
  const { runs } = d;
  const busy = runs.doing !== null;
  return (
    <div class="rust-bar" role="toolbar" aria-label="Build and run">
      <select
        class="in rust-config"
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
      </select>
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
          <select
            class="in rust-config"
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
      <span class="rust-doing" aria-live="polite">
        {doingOf(runs)}
      </span>
    </div>
  );
};

/** What the last build, check, run of tests or program wrote. */
export const OutputPane = ({ lines, clear }: { lines: readonly Written[]; clear: () => void }): VNode => {
  const end = useFollowEnd<HTMLPreElement>(lines);
  return (
    <div class="rust-output">
      <div class="rust-output-head">
        <span>Output</span>
        <button type="button" class="ib" title="Clear" aria-label="Clear" disabled={!lines.length} onClick={clear}>
          {ico('trash')}
        </button>
      </div>
      <pre class="rust-lines" role="log" ref={end.ref} onScroll={end.onScroll}>
        {lines.length
          ? lines.map((one, at) => (
              <div key={at} class={one.err ? 'rust-err' : undefined}>
                {one.line}
              </div>
            ))
          : 'Nothing was built, tested or run yet.'}
      </pre>
    </div>
  );
};

/* The code of the tool beside its form: whether it is there, what can be done with it, what it lacks, its files, and
   what it came to when it was last checked, tested, tried out or built. */
import type { VNode } from 'preact';
import { InfinitySpark } from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import type { Came, Standing } from '../model/answers';
import type { CodeFinding, TestRan } from '../model/work';
import { type BuilderPage, BUSY, type Doing } from './page';
import { type Folder, foldersOf, headOf } from './code';

const Do = ({
  p,
  what,
  icon,
  label,
  main,
  off,
  act,
}: {
  p: BuilderPage;
  what: Doing;
  icon: string;
  label: string;
  main?: boolean;
  off?: boolean;
  act?: () => void;
}): VNode => (
  <button
    type="button"
    class={'btn' + (main ? ' pri' : '')}
    disabled={!p.canDo || !!p.doing || off}
    onClick={
      act ??
      (() => {
        p.run(what);
      })
    }
  >
    {p.doing === what ? <InfinitySpark /> : ico(icon)}
    {label}
  </button>
);
const Runs = ({ p, standing }: { p: BuilderPage; standing: Standing }): VNode => {
  const { loaded, runs, trusted } = standing;
  if (!runs) {
    return (
      <p class="tool-builder-note">
        The online version checks and builds a tool. Its tests run, and it is loaded, in Plicea on your own computer.
      </p>
    );
  }
  if (!trusted) {
    return (
      <div class="tool-builder-trust" role="note">
        <p>
          The code of this project may not run on this computer yet, so its tests cannot run and it cannot be loaded.
        </p>
        <Do p={p} what="trust" icon="lock" label="Trust Project" main act={p.trust} />
      </div>
    );
  }
  return (
    <p class="tool-builder-note">
      <span class={'tool-builder-lamp' + (loaded?.runs ? ' on' : '')} />
      {loaded
        ? loaded.runs
          ? `Version ${loaded.version} runs in this Plicea.`
          : `It is loaded and does not run: ${loaded.refused ?? 'it is not known why.'}`
        : 'It is not loaded in this Plicea.'}
    </p>
  );
};
const Actions = ({ p, standing }: { p: BuilderPage; standing: Standing }): VNode => {
  const { runs, trusted, loaded } = standing;
  const off = !runs || !trusted;
  return (
    <div class="tool-builder-actions" role="toolbar" aria-label="What to do with the code">
      <Do p={p} what="check" icon="check" label="Check" />
      <Do p={p} what="run_tests" icon="beaker" label="Run Tests" off={off} />
      <Do p={p} what="try_out" icon="sparkle" label="Try Out" off={off} />
      {runs ? null : <Do p={p} what="build" icon="hammer" label="Build" />}
      <Do p={p} what="load" icon="download" label={loaded ? 'Load Again' : 'Load'} main off={off} />
      {loaded ? <Do p={p} what="unload" icon="x" label="Unload" /> : null}
      <Do p={p} what="new_version" icon="branch" label="New Version" act={p.version} />
    </div>
  );
};
const Start = ({ p }: { p: BuilderPage }): VNode => (
  <div class="tool-builder-start">
    <p>
      There is no code yet. Fill in what the tool is and start its code: a whole tool that works, for you or the agent
      to change. Or begin with a copy of a tool that is there.
    </p>
    <div class="tool-builder-actions">
      <Do p={p} what="start_code" icon="play" label="Start Code" main />
      <Do p={p} what="copy_tool" icon="copy" label="Copy a Tool" act={p.copy} />
    </div>
    <p class="tool-builder-hint">
      Then ask the agent for what you want the tool to do. It reads how a tool is written, writes the code with its
      tests and examples, and loads it here.
    </p>
  </div>
);

const Finding = ({ p, one }: { p: BuilderPage; one: CodeFinding }): VNode => (
  <li>
    <button
      type="button"
      class="tool-builder-found"
      disabled={!one.path}
      onClick={() => {
        p.open(one.path, one);
      }}
    >
      {ico(one.severity === 'error' ? 'error' : 'warning', one.severity === 'error' ? 'c-red' : 'c-yellow')}
      <span>
        {one.message}
        {one.path ? <em>{`${one.path}:${one.line}`}</em> : null}
      </span>
    </button>
  </li>
);
const Test = ({ p, one }: { p: BuilderPage; one: TestRan }): VNode => (
  <li>
    <button
      type="button"
      class="tool-builder-found"
      onClick={() => {
        p.open(one.file);
      }}
    >
      {ico(one.failed === undefined ? 'check' : 'error', one.failed === undefined ? 'c-green' : 'c-red')}
      <span>
        {one.name}
        <em>{one.file}</em>
        {one.failed === undefined ? null : <pre>{one.failed}</pre>}
      </span>
    </button>
  </li>
);
const Found = ({ p, came }: { p: BuilderPage; came: Came }): VNode => {
  switch (came.did) {
    case 'run_tests':
      return (
        <ul>
          {came.is.tests.map(one => (
            <Test key={one.file + one.name} p={p} one={one} />
          ))}
        </ul>
      );
    case 'try_out':
      return (
        <ul>
          {came.is.steps.map(one => (
            <li key={one.step} class="tool-builder-step">
              {ico(one.fine ? 'check' : 'error', one.fine ? 'c-green' : 'c-red')}
              <span>
                {one.step}
                {one.said ? <pre>{one.said}</pre> : null}
              </span>
            </li>
          ))}
        </ul>
      );
    default:
      return (
        <ul>
          {came.is.findings.map((one, at) => (
            <Finding key={at} p={p} one={one} />
          ))}
        </ul>
      );
  }
};
const Last = ({ p }: { p: BuilderPage }): VNode | null => {
  const { doing, came } = p;
  if (!doing && !came) {
    return null;
  }
  return (
    <section class="tool-builder-last" aria-label="What it came to" aria-live="polite" aria-busy={!!doing}>
      <h3>{doing ? BUSY[doing] : came ? headOf(came) : ''}</h3>
      {came && !doing ? <Found p={p} came={came} /> : null}
    </section>
  );
};
const Files = ({ p, folders }: { p: BuilderPage; folders: readonly Folder[] }): VNode => (
  <section aria-label="Files">
    <h3>Files</h3>
    {folders.map(({ name, files }) => (
      <div key={name} class="tool-builder-folder">
        <span>{name || 'Of the tool'}</span>
        <div>
          {files.map(({ path, called }) => (
            <button
              key={path}
              type="button"
              class="tool-builder-file"
              onClick={() => {
                p.open(path);
              }}
            >
              {called}
            </button>
          ))}
        </div>
      </div>
    ))}
  </section>
);

export const Code = ({ p }: { p: BuilderPage }): VNode => {
  const { standing } = p;
  return (
    <aside class="tool-builder-code" aria-label="Code">
      {standing?.files.length ? (
        <>
          <Actions p={p} standing={standing} />
          <Runs p={p} standing={standing} />
          <Last p={p} />
          {standing.missing.length ? (
            <section aria-label="What it lacks">
              <h3>What it lacks</h3>
              <ul class="tool-builder-lacks">
                {standing.missing.map(one => (
                  <li key={one}>{one}</li>
                ))}
              </ul>
              <Do
                p={p}
                what="start_code"
                icon="plus"
                label="Add What Is Missing"
                act={() => {
                  p.run('start_code', { fill: true });
                }}
              />
            </section>
          ) : null}
          <Files p={p} folders={foldersOf(standing)} />
        </>
      ) : (
        <>
          <Start p={p} />
          <Last p={p} />
        </>
      )}
    </aside>
  );
};

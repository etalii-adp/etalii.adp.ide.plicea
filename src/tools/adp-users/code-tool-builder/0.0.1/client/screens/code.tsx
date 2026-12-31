/* The code of the tool beside its form: what it came to when it was last checked, tested, tried out or built, what it
   lacks, and its files. */
import type { VNode } from 'preact';
import { ico } from '../../../../../ide/ide-symbols/0.0.1/client/public';
import type { Came } from '../../format/answers';
import type { CodeFinding, TestRan } from '../../format/work';
import { type BuilderPage, BUSY } from './page';
import { Do } from './head.tsx';
import { type Folder, foldersOf, headOf, isFine } from './code';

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
    case 'run_tests': {
      const listed = (tests: readonly TestRan[]): VNode => (
        <ul>
          {tests.map(one => (
            <Test key={one.file + one.name} p={p} one={one} />
          ))}
        </ul>
      );
      const passed = came.is.tests.filter(one => one.failed === undefined);
      return (
        <>
          {listed(came.is.tests.filter(one => one.failed !== undefined))}
          {passed.length ? (
            <details class="tool-builder-passed">
              <summary>{`Show the ${passed.length} that passed`}</summary>
              {listed(passed)}
            </details>
          ) : null}
        </>
      );
    }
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
      <h3>
        {came && !doing ? ico(isFine(came) ? 'check' : 'error', isFine(came) ? 'c-green' : 'c-red') : null}
        {doing ? BUSY[doing] : came ? headOf(came) : ''}
      </h3>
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
      ) : standing || !p.canDo ? (
        <>
          <Start p={p} />
          <Last p={p} />
        </>
      ) : null}
    </aside>
  );
};

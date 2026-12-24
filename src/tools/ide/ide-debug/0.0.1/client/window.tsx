/* What the Debug tool window looks like, as the Debug tool window of a JetBrains IDE: a bar of the steps over three
   tabs, the debugger (the call stack beside the variables), the console (what the program wrote) and the breakpoints
   of the project. */
import type { VNode } from 'preact';
import { Tab, TabCount, TabStrip, useFollowEnd } from '../../../../../core/client/common/tool/kit';
import type { DebugVariable } from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../ide-symbols/0.0.1/client/public';
import type { Debugged } from './session';
import { STEPS, type Step, type Shown } from './window-shared';

const Variables = ({
  variables,
  opened,
  open,
  depth,
}: {
  variables: readonly DebugVariable[];
  opened: ReadonlyMap<number, readonly DebugVariable[]>;
  open: (reference: number) => void;
  depth: number;
}): VNode => (
  <>
    {variables.map(variable => {
      const inside = variable.reference ? opened.get(variable.reference) : undefined;
      return (
        <>
          <button
            type="button"
            class="dbg-var"
            style={{ paddingLeft: `${8 + depth * 14}px` }}
            disabled={!variable.reference}
            aria-expanded={variable.reference ? !!inside : undefined}
            onClick={() => open(variable.reference)}
          >
            <span class="dbg-twist">{variable.reference ? ico(inside ? 'down' : 'right') : null}</span>
            <span class="dbg-name">{variable.name}</span>
            <span class="dbg-value mono">= {variable.value}</span>
            {variable.type ? <small>{variable.type}</small> : null}
          </button>
          {inside ? <Variables variables={inside} opened={opened} open={open} depth={depth + 1} /> : null}
        </>
      );
    })}
  </>
);

/* what the program wrote, whose last line stays in view as a console's does */
const Console = ({ output, clear }: { output: Debugged['output']; clear: () => void }): VNode => {
  const end = useFollowEnd<HTMLDivElement>(output);
  return (
    <div class="dbg-console mono" aria-label="Console" ref={end.ref} onScroll={end.onScroll}>
      {output.map(line => (
        <div class={line.err ? 'err' : ''}>{line.text}</div>
      ))}
      {output.length ? (
        <button type="button" class="btn dbg-clear" onClick={clear}>
          Clear
        </button>
      ) : null}
    </div>
  );
};

/* the window: what is debugged where something is, the tab that shows, and what each control does */
export const Debug = ({
  debugged,
  shown,
  breakpoints,
  tab,
  step,
  stop,
  frame,
  scope,
  variable,
  open,
  remove,
  clear,
}: {
  debugged: Debugged | null;
  shown: Shown;
  breakpoints: ReadonlyArray<readonly [string, readonly number[]]>;
  tab: (shown: Shown) => void;
  step: (step: Step) => void;
  stop: () => void;
  frame: (id: number) => void;
  scope: (reference: number) => void;
  variable: (reference: number) => void;
  open: (address: string, line: number) => void;
  remove: (address: string, line: number) => void;
  clear: () => void;
}): VNode => {
  const live = !!debugged && debugged.state !== 'ended';
  const stopped = debugged?.state === 'stopped';
  const count = breakpoints.reduce((sum, [, lines]) => sum + lines.length, 0);
  return (
    <>
      <div class="dbg-bar">
        {STEPS.map(([what, label, icon, when]) => (
          <button
            type="button"
            class="ib"
            data-step={what}
            title={label}
            aria-label={label}
            disabled={when === 'stopped' ? !stopped : when === 'running' ? !live || stopped : !live}
            onClick={() => step(what)}
          >
            {ico(icon, what === 'resume' && stopped ? 'c-green' : '')}
          </button>
        ))}
        <button type="button" class="ib" title="Stop" aria-label="Stop" disabled={!live} onClick={stop}>
          {ico('stop', live ? 'c-red' : '')}
        </button>
        <span class="dbg-state">
          {debugged
            ? `${debugged.name}: ${
                debugged.state === 'stopped'
                  ? `stopped${debugged.reason ? ` (${debugged.reason})` : ''}`
                  : debugged.state === 'starting'
                    ? 'starting'
                    : debugged.state === 'running'
                      ? 'running'
                      : 'ended'
              }`
            : ''}
        </span>
      </div>
      <TabStrip label="Debug">
        <Tab on={shown === 'debugger'} choose={() => tab('debugger')}>
          Debugger
        </Tab>
        <Tab on={shown === 'console'} choose={() => tab('console')}>
          Console
        </Tab>
        <Tab on={shown === 'breakpoints'} choose={() => tab('breakpoints')}>
          Breakpoints <TabCount count={count} />
        </Tab>
      </TabStrip>
      {shown === 'debugger' ? (
        !debugged ? (
          <div class="hint">
            Nothing is debugged. Start a run configuration with Debug, and set breakpoints by clicking beside a line
            number of a file.
          </div>
        ) : (
          <div class="dbg-panes">
            <section class="dbg-frames" aria-label="Frames">
              {stopped ? (
                debugged.frames.map(one => (
                  <button
                    type="button"
                    class={'dbg-frame' + (one.id === debugged.frame ? ' on' : '')}
                    onClick={() => frame(one.id)}
                  >
                    <span>{one.name}</span>
                    <small>{one.address ? `${one.address.split('/').pop()}:${one.line}` : ''}</small>
                  </button>
                ))
              ) : (
                <div class="hint">{debugged.state === 'ended' ? 'The program ended.' : 'The program is running.'}</div>
              )}
            </section>
            <section class="dbg-variables" aria-label="Variables">
              {debugged.scopes.map(one => (
                <>
                  <button
                    type="button"
                    class="dbg-scope"
                    aria-expanded={!!one.variables}
                    onClick={() => scope(one.scope.reference)}
                  >
                    <span class="dbg-twist">{ico(one.variables ? 'down' : 'right')}</span>
                    {one.scope.name}
                  </button>
                  {one.variables ? (
                    <Variables variables={one.variables} opened={debugged.opened} open={variable} depth={1} />
                  ) : null}
                </>
              ))}
            </section>
          </div>
        )
      ) : shown === 'console' ? (
        <Console output={debugged?.output ?? []} clear={clear} />
      ) : (
        <div class="dbg-breakpoints" aria-label="Breakpoints">
          {count ? (
            breakpoints.flatMap(([address, lines]) =>
              lines.map(line => (
                <div class="dbg-breakpoint">
                  <button type="button" onClick={() => open(address, line)}>
                    <i class="dbg-dot" />
                    <span>{`${address.split('/').pop()}:${line}`}</span>
                    <small>{address}</small>
                  </button>
                  <button
                    type="button"
                    class="ib"
                    title="Remove Breakpoint"
                    aria-label="Remove Breakpoint"
                    onClick={() => remove(address, line)}
                  >
                    {ico('x')}
                  </button>
                </div>
              )),
            )
          ) : (
            <div class="hint">No breakpoints. Click beside a line number of a file to set one.</div>
          )}
        </div>
      )}
    </>
  );
};

/* The head of the page of the Tool builder, over the form and the code: which tool it is, whether it runs in this Plicea,
   and what can be done with its code. */
import type { ComponentChildren, VNode } from 'preact';
import { InfinitySpark } from '../../../../../../core/client/portal/tool/kit';
import { ico } from '../../../../../ide/ide-symbols/0.0.1/client/public';
import type { Standing } from '../../format/answers';
import type { BuilderPage, Doing } from './page';

/** A button that has something done with the code. */
export const Do = ({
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
/* whether the tool runs in this Plicea, in a line */
const Runs = ({ standing: { loaded, runs, files } }: { standing: Standing }): VNode => (
  <p class="tool-builder-note">
    {runs ? <span class={'tool-builder-lamp' + (loaded?.runs ? ' on' : '')} /> : null}
    {!runs
      ? 'The online version checks and builds a tool. Its tests run, and it is loaded, in Plicea on your own computer.'
      : loaded
        ? loaded.runs
          ? `Version ${loaded.version} runs in this Plicea.`
          : `It is loaded and does not run: ${loaded.refused ?? 'it is not known why.'}`
        : files.length
          ? 'It is not loaded in this Plicea.'
          : 'It has no code yet.'}
  </p>
);
const Group = ({ children }: { children: ComponentChildren }): VNode => (
  <div class="tool-builder-group">{children}</div>
);
const Actions = ({ p, standing }: { p: BuilderPage; standing: Standing }): VNode => {
  const { runs, trusted, loaded } = standing;
  const off = !runs || !trusted;
  return (
    <div class="tool-builder-actions" role="toolbar" aria-label="What to do with the code">
      <Group>
        <Do p={p} what="check" icon="check" label="Check" />
        <Do p={p} what="run_tests" icon="beaker" label="Run Tests" off={off} />
        <Do p={p} what="try_out" icon="sparkle" label="Try Out" off={off} />
      </Group>
      <Group>
        <Do p={p} what="new_version" icon="branch" label="New Version" act={p.version} />
        {runs ? null : <Do p={p} what="build" icon="hammer" label="Build" />}
        {loaded ? <Do p={p} what="unload" icon="x" label="Unload" /> : null}
        <Do p={p} what="load" icon="download" label={loaded ? 'Load Again' : 'Load'} main off={off} />
      </Group>
    </div>
  );
};
const Trust = ({ p }: { p: BuilderPage }): VNode => (
  <div class="tool-builder-trust" role="note">
    {ico('lock', 'c-yellow')}
    <p>The code of this project may not run on this computer yet, so its tests cannot run and it cannot be loaded.</p>
    <Do p={p} what="trust" icon="lock" label="Trust Project" main act={p.trust} />
  </div>
);

export const Head = ({ p }: { p: BuilderPage }): VNode => {
  const { doc, standing } = p;
  const coded = !!standing?.files.length;
  return (
    <header class="tool-builder-head">
      <div class="tool-builder-title">
        <span class="tool-builder-face">{ico(doc.icon, `c-${doc.colour}`)}</span>
        <div>
          <h2>
            {doc.name}
            <span>{`${doc.tool} ${doc.version}`}</span>
          </h2>
          {standing ? <Runs standing={standing} /> : null}
        </div>
      </div>
      {coded ? <Actions p={p} standing={standing} /> : null}
      {coded && standing.runs && !standing.trusted ? <Trust p={p} /> : null}
    </header>
  );
};

/* What the Switcher shows: the open documents, the one shown last first, with the line that is marked, and under them
   where the marked one is in the project. */
import type { VNode } from 'preact';
import { ico } from '../../../symbols';
import { tabColour, tabIcon } from '../document-area-shared';
import { lineId, type SwitcherLine } from './switcher-shared';

export const Switcher = ({
  lines,
  at,
  path,
  keyed,
  choose,
}: {
  lines: readonly SwitcherLine[];
  at: number;
  /* the way from the root to the marked document */
  path: string;
  keyed: (event: KeyboardEvent) => void;
  choose: (at: number) => void;
}): VNode => (
  <div class="menu switcher" role="dialog" aria-label="Switcher">
    <div class="mhead">Switcher</div>
    <div
      class="switcher-list"
      role="listbox"
      tabIndex={0}
      aria-label="Open documents"
      aria-activedescendant={lines.length ? lineId(at) : undefined}
      onKeyDown={keyed}
    >
      {lines.map((line, i) => (
        <div
          key={`${line.group} ${line.id}`}
          id={lineId(i)}
          class={'mi' + (i === at ? ' on' : '')}
          role="option"
          tabIndex={-1}
          aria-selected={i === at}
          data-id={line.id}
          onPointerDown={event => {
            /* the list keeps the focus, and with it the keys */
            event.preventDefault();
          }}
          onClick={() => {
            choose(i);
          }}
        >
          <span class="lead">{ico(tabIcon(line.item), tabColour(line.item))}</span>
          <span class={'switcher-name' + (line.item.vcs ? ' nm v' + line.item.vcs : '')}>{line.item.name}</span>
          {line.where ? <span class="mi-hint">{line.where}</span> : null}
        </div>
      ))}
    </div>
    <div class="switcher-path" title={path}>
      {path}
    </div>
  </div>
);

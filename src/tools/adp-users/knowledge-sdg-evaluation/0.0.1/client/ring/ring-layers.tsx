/* The layers of the Ring that say more than its lines: the tensions between targets, and the names of the targets
   outside it. */
import type { VNode } from 'preact';
import { LinkIcon } from '../../../../../ide/ide-links/0.0.1/client/public';
import { goalOf, targetOf, targetSaid } from '../../format/goals';
import { scoreSaid, signed, statesOf } from '../../format/weighing';
import { linkKeyOf } from '../use-sdg';
import { isLit, labelsOf, tensionLine } from './ring';

import type { Given } from './use-ring';

export const Tensions = ({ of: { shown, state, doc }, ring }: Given): VNode => (
  <>
    {doc.tensions.map(one => {
      const { path, at } = tensionLine(ring.angles, one);
      const sign = one.score < 0 ? 'hinders' : one.score > 0 ? 'helps' : 'neither';
      const on = state.selecting.on(`x:${one.id}`);
      return (
        <g
          key={one.id}
          class={`sdg-tension ${sign}${one.proposed ? ' proposed' : ''}${on ? ' on' : ''}`}
          data-el={`x:${one.id}`}
          data-unbanded
          role="button"
          tabIndex={0}
          aria-label={`${targetSaid(one.a)} and ${targetSaid(one.b)}: ${scoreSaid(one.score)}`}
          onPointerDown={event => {
            if (!event.button) {
              event.stopPropagation();
              shown.pick(`x:${one.id}`);
            }
          }}
        >
          <title>{`${targetSaid(one.a)} and ${targetSaid(one.b)}: ${scoreSaid(one.score)}`}</title>
          <path class="sdg-over" d={path} />
          <path class="sdg-line" style={`stroke-width:${on ? 4 : 1 + Math.abs(one.score) * 0.8}`} d={path} />
          <circle cx={at.x} cy={at.y} r="14" />
          <text x={at.x} y={at.y + 4} text-anchor="middle">
            {signed(one.score)}
          </text>
        </g>
      );
    })}
  </>
);

export const Labels = ({ of: { shown, state, doc, linked }, ring }: Given): VNode => {
  const { look, at, selecting } = state;
  const alone = ring.cards.every(card => card.passage);
  const picked = selecting.ids.flatMap(one =>
    one.startsWith('t:')
      ? [one.slice(2)]
      : doc.verdicts.filter(({ id }) => one === `v:${id}`).map(verdict => verdict.target),
  );
  const targets = new Set([
    ...(look.tensions
      ? doc.tensions.flatMap(one => [one.a, one.b])
      : alone
        ? ring.bonds.flatMap(one => one.target ?? [])
        : []),
    ...(goalOf(look.goal)?.targets ?? []).map(one => one.number),
    ...picked,
    ...(ring.over ? [ring.over] : []),
  ]);
  return (
    <>
      {labelsOf(targets, ring.angles).map(({ target, at: { x, y }, side, line }) => {
        const states = statesOf(target, at);
        const count = at.byTarget.get(target)?.length ?? 0;
        const key = linkKeyOf(doc, `t:${target}`) ?? '';
        const quiet = states[0] === 'none' || states[0] === 'open';
        return (
          <g key={target} class={isLit(states, look.state) ? '' : 'faint'}>
            <path class="sdg-leader" d={line} />
            <text
              class={`sdg-label${selecting.on(`t:${target}`) ? ' on' : ''}${quiet ? ' quiet' : ''}`}
              data-el={`t:${target}`}
              data-element={`t:${target}`}
              data-unbanded
              x={x}
              y={y + 5}
              text-anchor={side > 0 ? 'start' : 'end'}
              onPointerDown={event => {
                if (!event.button) {
                  event.stopPropagation();
                  shown.pick(`t:${target}`);
                }
              }}
            >
              <tspan>{target}</tspan> {targetOf(target)?.name}
              {count > 2 ? ` (${count})` : ''}
            </text>
            {linked.has(key) ? (
              <foreignObject x={side > 0 ? x - 18 : x + 2} y={y - 8} width="16" height="16">
                <LinkIcon
                  title={`${targetSaid(target)}: go to where it is linked`}
                  go={from => {
                    shown.host.links.go(shown.item, key, from);
                  }}
                />
              </foreignObject>
            ) : (
              ''
            )}
          </g>
        );
      })}
    </>
  );
};

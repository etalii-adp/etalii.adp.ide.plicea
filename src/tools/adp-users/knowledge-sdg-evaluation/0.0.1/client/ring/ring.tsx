/* What the Ring looks like (ring.ts): the 169 targets round the passages, each filled with what the document does for it,
   as far as it does; lines from the passages to the targets they touch; the numbers of the goals outside, which open a
   goal so that its targets can be read. In Tensions the lines are between targets instead, with their score. */
import type { VNode } from 'preact';
import { After, LevelHead, Notes, Others, StatusNote, Surface } from '../../../../../../core/client/portal/tool/kit';
import { ItemLabel } from '../../../../../ide/ide-links/0.0.1/client/public';
import { ico } from '../../../../../ide/ide-symbols/0.0.1/client/public';
import { GOALS, goalOf, targetSaid } from '../../format/goals';
import { STATE_NAMES, statesOf, sumOf, tally, verdictsOf } from '../../format/weighing';
import { type Card, FILLED, INNER, NUMBERS, OUTER, SIZE, isLit, midOfGoal, pointAt, sector, sharesOf } from './ring';
import { type Given, useRing } from './use-ring';
import { drawingOf } from '../goal-icons';
import { Share } from '../signs';
import type { SdgDrawn } from '../opened';
import { Labels, Tensions } from './ring-layers.tsx';

const Stretch = ({ of: { shown, state }, ring, target }: Given & { target: string }): VNode => {
  const { at, look, selecting } = state;
  const [from, to] = ring.angles[target] ?? [0, 0];
  const gap = Math.min(0.0035, (to - from) * 0.12);
  const [start, end] = [from + gap, to - gap];
  const states = statesOf(target, at);
  const shares = sharesOf(target, at);
  const none = at.none.get(target);
  const each = (end - start) / Math.max(1, shares.length);
  const on = selecting.on(`t:${target}`) || ring.over === target;
  return (
    <g class={isLit(states, look.state) ? '' : 'faint'}>
      <path
        class={`sdg-ground${shares.length ? ' touched' : none ? (none.proposed ? ' none proposed' : ' none') : ' open'}`}
        d={sector(start, end, INNER, OUTER)}
      />
      {shares.map((one, i) => (
        <path
          key={`${one.direction}-${one.substance}`}
          class={`sdg-fill d-${one.direction}${one.proposed ? ' proposed' : ''}`}
          d={sector(
            start + each * i,
            start + each * (i + 1),
            INNER,
            INNER + (OUTER - INNER) * FILLED[one.direction === 'named' ? 'named' : (one.substance ?? 'partly')],
          )}
        />
      ))}
      {on ? <path class="sdg-chosen" d={sector(start, end, INNER - 3, OUTER + 3)} /> : ''}
      <path
        class={`sdg-hit${shown.way && shown.way !== 'select' ? ' aim' : ''}`}
        data-element={`t:${target}`}
        data-el={`t:${target}`}
        data-unbanded
        d={sector(from, to, INNER - 8, OUTER + 10)}
        onPointerDown={event => {
          ring.pressTarget(event, target);
        }}
        onPointerEnter={() => {
          ring.setOver(target);
        }}
        onPointerLeave={() => {
          ring.setOver('');
        }}
      >
        <title>{`${targetSaid(target)}: ${states.map(one => STATE_NAMES[one].toLowerCase()).join(' and ')}`}</title>
      </path>
    </g>
  );
};

const GoalNumber = ({ of: { shown, state }, ring, goal }: Given & { goal: number }): VNode => {
  const { x, y } = pointAt(midOfGoal(ring.angles, goal), NUMBERS);
  const one = goalOf(goal);
  const left = one?.targets.some(target => statesOf(target.number, state.at)[0] === 'open');
  const open = (): void => {
    shown.pick(`g:${goal}`);
    ring.openGoal(goal);
  };
  return (
    <g
      class={`sdg-number${state.look.goal === goal ? ' on' : ''}${left ? ' left' : ''}`}
      role="button"
      tabIndex={0}
      aria-expanded={state.look.goal === goal}
      aria-label={`Goal ${goal}: ${one?.name ?? ''}`}
      data-element={`g:${goal}`}
      data-el={`g:${goal}`}
      data-unbanded
      transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}
      onPointerDown={event => {
        event.stopPropagation();
      }}
      onClick={open}
      onKeyDown={event => {
        if (event.key === 'Enter') {
          event.preventDefault();
          open();
        }
      }}
    >
      <title>{`${goal} ${one?.name ?? ''}`}</title>
      <rect x="-23" y="-12" width="46" height="24" rx="12" />
      <g transform="translate(-18 -8)" dangerouslySetInnerHTML={{ __html: drawingOf(goal) }} />
      <text x="10" y="4.5" text-anchor="middle">
        {goal}
      </text>
    </g>
  );
};

/* the lines from the cards; what is selected stands out, and what does not belong to it steps back */
const Lines = ({ of: { shown, state }, ring }: Given): VNode => {
  const { look, selecting } = state;
  const some = selecting.ids.some(
    one => /^[pvs]:/.test(one) || (one.startsWith('t:') && state.at.byTarget.has(one.slice(2))),
  );
  return (
    <>
      {ring.bonds.map(bond => {
        const card = bond.card.passage ? `p:${bond.card.passage.id}` : `s:${bond.card.id}`;
        const on =
          selecting.on(card) ||
          bond.verdicts.some(one => selecting.on(`v:${one.id}`) || selecting.on(`t:${one.target}`));
        const faint = (some && !on) || (look.state !== '' && look.state !== bond.direction);
        const [only] = bond.verdicts;
        return (
          <g key={bond.key} class={faint ? 'faint' : ''}>
            <path
              class={`sdg-line d-${bond.direction}${bond.proposed ? ' proposed' : ''}${bond.card.passage ? '' : ' many'}`}
              style={`stroke-width:${bond.width + (on ? 1 : 0)}`}
              d={bond.path}
            />
            {only && bond.card.passage ? (
              <path
                class="sdg-over"
                data-el={`v:${only.id}`}
                data-unbanded
                d={bond.path}
                onPointerDown={event => {
                  if (!event.button) {
                    event.stopPropagation();
                    shown.pick(`v:${only.id}`);
                  }
                }}
              >
                <title>{targetSaid(only.target)}</title>
              </path>
            ) : (
              ''
            )}
          </g>
        );
      })}
    </>
  );
};
const CardOf = ({ of, ring, card }: Given & { card: Card }): VNode => {
  const { shown, state, linked, lost } = of;
  const { selecting, at, look } = state;
  const element = card.passage ? `p:${card.passage.id}` : `s:${card.id}`;
  const sum = sumOf(verdictsOf(card.all, at));
  const faint = look.tensions || (look.state !== '' && !(look.state in sum.of && sum.of[look.state as 'for']));
  const open = (): void => {
    ring.openCard(card.id);
  };
  return (
    <div
      class={`sdg-card${card.passage ? '' : ' many'}${selecting.on(element) ? ' on' : ''}${sum.all ? '' : ' bare'}${faint ? ' faint' : ''}${card.passage && lost(card.passage.id) ? ' lost' : ''}`}
      style={`left:${card.x}px;top:${card.y}px;width:${card.width}px`}
      data-el={element}
      title={card.passage ? card.passage.quote : `${card.name}: double-click to open`}
      onPointerDown={event => {
        ring.pressCard(event, card, false);
      }}
      onDblClick={() => {
        if (!card.passage) {
          open();
        }
      }}
    >
      <span>
        {card.passage && linked.has(card.passage.id) ? (
          <ItemLabel host={shown.host} item={shown.item} linkKey={card.passage.id} name={card.name} />
        ) : (
          card.name
        )}
      </span>
      {card.passage ? (
        shown.locked ? (
          ''
        ) : (
          <i
            class="sdg-port"
            title="Drag to a target"
            onPointerDown={event => {
              ring.pressCard(event, card, true);
            }}
          />
        )
      ) : (
        <>
          <button
            type="button"
            class="ib"
            aria-label={`Open ${card.name}`}
            title="Open"
            onPointerDown={event => {
              event.stopPropagation();
            }}
            onClick={open}
          >
            {ico('right')}
          </button>
          <small>
            {card.all.length} passages{sum.proposed ? `, ${sum.proposed} proposed` : ''}
          </small>
          <Share sum={sum} />
        </>
      )}
    </div>
  );
};

export const Ring = ({ of }: { of: SdgDrawn }): VNode => {
  const { shown, state, edits, doc } = of;
  const ring = useRing(of);
  const { look, selecting, plane, band, refused, shared } = state;
  const counted = tally(state.at);
  const boxOf = (element: string) => {
    const card = ring.cards.find(one => element === `p:${one.passage?.id}` || element === `s:${one.id}`);
    return card && { x: card.x - card.width / 2, y: card.y - card.height / 2, width: card.width, height: card.height };
  };
  return (
    <>
      <StatusNote>
        {169 - counted.open} of 169 targets weighed, {doc.passages.length} passages
      </StatusNote>
      {ring.path.length > 1 ? (
        <After>
          {ring.path.slice(1).map((node, i) => (
            <span key={node.id} class="sdg-step">
              {ico('chev')}
              <button
                type="button"
                onClick={() => {
                  state.setLook({ path: ring.path.slice(1, i + 2).map(one => one.id) });
                }}
              >
                {node.name}
              </button>
            </span>
          ))}
        </After>
      ) : (
        ''
      )}
      <Surface
        of={shown.item.id}
        whole
        unpick={() => {
          shown.pick('');
        }}
        band={shown.locked ? undefined : selecting.band}
        menu={event => {
          edits.menu(event, (event.target as Element).closest('[data-el]')?.getAttribute('data-el') ?? undefined);
        }}
      >
        <div
          class={`dg sdg-ring${look.tensions ? ' tensions' : ''}`}
          ref={plane}
          style={`width:${SIZE.width}px;height:${SIZE.height}px`}
          onPointerMove={state.pointed}
          onPointerLeave={state.away}
        >
          <svg
            viewBox={`0 0 ${SIZE.width} ${SIZE.height}`}
            role="group"
            aria-label="The 169 targets around the passages"
          >
            {GOALS.flatMap(goal =>
              goal.targets.map(one => <Stretch key={one.number} of={of} ring={ring} target={one.number} />),
            )}
            {GOALS.map(goal => (
              <GoalNumber key={goal.number} of={of} ring={ring} goal={goal.number} />
            ))}
            {look.tensions ? <Tensions of={of} ring={ring} /> : <Lines of={of} ring={ring} />}
            <Labels of={of} ring={ring} />
            {band ? <path class="sdg-band" d={band} /> : ''}
          </svg>
          {ring.cards.map(card => (
            <CardOf key={card.id} of={of} ring={ring} card={card} />
          ))}
          {ring.cards.length ? '' : <p class="sdg-start">Mark a passage in the Document to begin.</p>}
          {refused ? <div class="sdg-refused">{refused}</div> : ''}
          <Notes />
          <Others shared={shared} boxOf={boxOf} />
        </div>
      </Surface>
      <LevelHead
        up={
          ring.path.length > 1
            ? () => {
                state.setLook({ path: ring.path.slice(1, -1).map(one => one.id) });
              }
            : shown.up
        }
      />
    </>
  );
};

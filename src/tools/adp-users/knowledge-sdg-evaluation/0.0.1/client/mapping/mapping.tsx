/* What the Mapping looks like (mapping.ts): the goals over the columns, the document as a whole under them, and a row for
   every section and passage. A click on a goal opens it into its targets. Where a passage and a target meet a click says
   what the one does for the other, with the way the Toolbox has chosen, or asks. A row is ticked to choose it, and what
   is chosen is accepted, refused, weighed or deleted at once from the bar at the bottom. */
import type { VNode } from 'preact';
import { ico } from '../../../../../ide/ide-symbols/0.0.1/client/public';
import { ItemLabel } from '../../../../../ide/ide-links/0.0.1/client/public';
import { NameField, StatusNote, addsToSelection } from '../../../../../../core/client/portal/tool/kit';
import { goalOf, targetSaid } from '../../format/goals';
import { DIRECTION_NAMES, type Verdict, sumOf, verdictsOf } from '../../format/weighing';
import { type Column, type MappingRow, COLUMN, ROW, elementOfRow, isIn, isLeft } from './mapping';
import { type MappingState, useMapping } from './use-mapping';
import { Bulk } from './bulk';
import { GoalIcon, Share } from '../signs';
import { NO_CONNECTION, SIGNS, directionOf } from '../ways';
import type { SdgDrawn } from '../opened';
import { DIRECTIONS } from '../../disk/values';
import { nth } from '../../../../../../core/platform/present';

const edge = (column: Column): string =>
  `${column.target ? ' target' : ''}${column.first ? ' first' : ''}${column.last ? ' last' : ''}`;

/* the verdicts of a row that adds up others, in one column: how many, and how much of them is what */
const Added = ({ verdicts, column }: { verdicts: readonly Verdict[]; column: Column }): VNode => {
  const sum = sumOf(verdicts);
  const says = DIRECTIONS.filter(one => sum.of[one]).map(one => `${sum.of[one]} ${DIRECTION_NAMES[one].toLowerCase()}`);
  return (
    <div
      class={`sdg-cell added${edge(column)}${sum.proposed ? ' proposed' : ''}`}
      title={sum.all ? `${says.join(', ')}${sum.proposed ? `, ${sum.proposed} of them proposed` : ''}` : undefined}
    >
      {sum.all ? (
        <>
          <b>{sum.all}</b>
          <Share sum={sum} />
        </>
      ) : (
        ''
      )}
    </div>
  );
};

/* what a passage does in one column; an empty one shows a plus under the pointer */
const Cell = ({
  of,
  passage,
  verdicts,
  column,
}: {
  of: SdgDrawn;
  passage: string;
  verdicts: readonly Verdict[];
  column: Column;
}): VNode => {
  const { shown, state, edits } = of;
  const [only] = verdicts;
  const does = DIRECTIONS.filter(one => verdicts.some(verdict => verdict.direction === one));
  const pressed = (event: MouseEvent): void => {
    event.stopPropagation();
    if (only && verdicts.length === 1) {
      shown.pick(`v:${only.id}`);
      return;
    }
    if (!column.target) {
      shown.pick(`p:${passage}`);
      state.setLook({ goal: column.goal });
      return;
    }
    if (shown.locked || only) {
      shown.pick(only ? `v:${only.id}` : `p:${passage}`);
      return;
    }
    const direction = directionOf(shown.way);
    if (direction) {
      edits.say([passage], column.target, direction);
    } else {
      edits.verdictMenu(event, passage, column.target);
    }
  };
  return (
    <button
      type="button"
      tabIndex={-1}
      class={`sdg-cell${edge(column)}${verdicts.some(one => one.proposed) ? ' proposed' : ''}${verdicts.some(one => state.selecting.on(`v:${one.id}`)) ? ' on' : ''}`}
      data-el={only && verdicts.length === 1 ? `v:${only.id}` : undefined}
      aria-label={
        verdicts.map(one => `${DIRECTION_NAMES[one.direction]} ${targetSaid(one.target)}`).join(', ') ||
        `Nothing on ${column.target ?? `goal ${column.goal}`}`
      }
      title={
        verdicts.map(one => `${DIRECTION_NAMES[one.direction]} ${targetSaid(one.target)}`).join('\n') || column.name
      }
      onClick={pressed}
    >
      {does.map(one => (
        <b
          key={one}
          class={`d-${one}${verdicts.some(verdict => verdict.direction === one && verdict.substance === 'fully') ? ' fully' : ''}`}
        >
          {ico(SIGNS[one].icon)}
        </b>
      ))}
      {verdicts.length ? '' : <i class="plus">+</i>}
      {verdicts.some(one => state.at.disputed.has(one.id)) ? <i class="two">2</i> : ''}
    </button>
  );
};

/* the head of a column: a goal, or a target of the one that is open */
const Head = ({ of: { shown, state, edits }, column }: { of: SdgDrawn; column: Column }): VNode => {
  const { target, goal, name } = column;
  const element = target ? `t:${target}` : `g:${goal}`;
  return (
    <button
      type="button"
      class={`sdg-head${edge(column)}${isLeft(column, state.at) ? ' left' : ''}${state.selecting.on(element) ? ' on' : ''}`}
      data-el={element}
      title={target ? targetSaid(target) : `${goal} ${name}: open its targets`}
      onClick={() => {
        if (target && shown.way === NO_CONNECTION && !shown.locked) {
          edits.without([target]);
          return;
        }
        shown.pick(element);
        if (!target) {
          state.setLook({ goal });
        }
      }}
    >
      <span>{name}</span>
      {target ? '' : <GoalIcon goal={goal} />}
      <b>{target ?? goal}</b>
    </button>
  );
};

const Tick = ({ on, name, set }: { on: boolean; name: string; set: () => void }): VNode => (
  <input
    type="checkbox"
    checked={on}
    aria-label={`Choose ${name}`}
    onClick={event => {
      event.stopPropagation();
    }}
    onChange={set}
  />
);

const Row = ({ of, map, row, at: place }: { of: SdgDrawn; map: MappingState; row: MappingRow; at: number }): VNode => {
  const { shown, state, edits, linked } = of;
  const { at, selecting } = state;
  const element = elementOfRow(row);
  const passages = 'passage' in row ? [row.passage] : row.passages;
  const all = passages.map(one => `p:${one.id}`);
  const chosen = all.length > 0 && all.every(selecting.on);
  const verdicts = verdictsOf(passages, at);
  const others = state.shared?.others.find(who => who.selection.includes(element));
  const on = selecting.on(element) || ('passage' in row && verdicts.some(one => selecting.on(`v:${one.id}`)));
  const name = 'passage' in row ? row.passage.name : row.section.name;
  const pressed = (event: MouseEvent): void => {
    if (addsToSelection(event) && 'passage' in row) {
      selecting.band(chosen ? selecting.ids.filter(one => one !== element) : all, !chosen);
      return;
    }
    shown.pick(element);
  };
  const fold = (): void => {
    if ('section' in row) {
      state.setLook({ folds: { ...state.look.folds, [row.section.id]: !row.open } });
    }
  };
  return (
    <div
      class={`sdg-row ${'passage' in row ? 'passage' : 'section'}${on ? ' on' : ''}`}
      style={`top:${place * ROW}px;height:${ROW}px${others ? `;box-shadow:inset 0 0 0 2px var(--${others.colour})` : ''}`}
      data-el={element}
      onClick={pressed}
      onContextMenu={event => {
        event.stopPropagation();
        edits.menu(event, (event.target as Element).closest('[data-el]')?.getAttribute('data-el') ?? element);
      }}
    >
      <div class="sdg-name" style={`padding-left:${('passage' in row ? 32 : 8) + row.depth * 16}px`}>
        {'section' in row ? (
          <button
            type="button"
            class="ib sdg-fold"
            aria-expanded={row.open}
            aria-label={`${row.open ? 'Close' : 'Open'} ${name}`}
            onClick={event => {
              event.stopPropagation();
              fold();
            }}
          >
            {ico('chev')}
          </button>
        ) : (
          ''
        )}
        {all.length ? (
          <Tick
            on={chosen}
            name={name}
            set={() => {
              selecting.band(chosen ? selecting.ids.filter(one => !all.includes(one)) : all, !chosen);
            }}
          />
        ) : (
          ''
        )}
        {state.renaming === element ? (
          <NameField naming={state} element={element} name={name} typed={edits.typed} look="sdg-edit" />
        ) : (
          <span
            class={`sdg-called${'passage' in row && of.lost(row.passage.id) ? ' lost' : ''}`}
            title={'passage' in row ? row.passage.quote : name}
            onDblClick={() => {
              if ('section' in row) {
                fold();
              } else if (!shown.locked) {
                state.rename(element);
              }
            }}
          >
            {'passage' in row && linked.has(row.passage.id) ? (
              <ItemLabel host={shown.host} item={shown.item} linkKey={row.passage.id} name={name} />
            ) : (
              name
            )}
          </span>
        )}
        {'section' in row ? <small>{row.passages.length || 'nothing marked'}</small> : ''}
      </div>
      {map.columns.map(column => {
        const own = verdicts.filter(one => isIn(one, column));
        const key = column.target ?? column.goal;
        return 'passage' in row ? (
          <Cell key={key} of={of} passage={row.passage.id} verdicts={own} column={column} />
        ) : (
          <Added key={key} verdicts={own} column={column} />
        );
      })}
    </div>
  );
};

export const Mapping = ({ of }: { of: SdgDrawn }): VNode => {
  const { shown, state, edits, doc } = of;
  const map = useMapping(state);
  state.step.current = map.step;
  const passages = map.narrow ? doc.passages.filter(map.asked) : doc.passages;
  const verdicts = verdictsOf(passages, state.at);
  const width = `calc(var(--sdg-names) + ${map.columns.length * COLUMN + 24}px)`;
  return (
    <>
      <StatusNote>
        {map.narrow ? `${passages.length} of ${doc.passages.length} passages` : `${doc.passages.length} passages`}
        {state.look.goal ? `, goal ${state.look.goal} ${goalOf(state.look.goal)?.name ?? ''} open` : ''}
      </StatusNote>
      <div
        class="sdg-map"
        ref={map.scroller}
        role="presentation"
        tabIndex={-1}
        onScroll={map.scrolled}
        onClick={event => {
          if (event.target === event.currentTarget) {
            shown.pick('');
          }
        }}
        onContextMenu={event => {
          edits.menu(event, (event.target as Element).closest('[data-el]')?.getAttribute('data-el') ?? undefined);
        }}
      >
        <div class="sdg-top" style={`width:${width}`}>
          <div class="sdg-heads">
            <div class="sdg-name">
              <small>{map.narrow ? 'What matches' : 'Passages, in the order of the document'}</small>
            </div>
            {map.columns.map(column => (
              <Head key={column.target ?? column.goal} of={of} column={column} />
            ))}
          </div>
          <div class="sdg-row whole" style={`height:${ROW}px`}>
            <div class="sdg-name">
              <b>{map.narrow ? 'All that match' : 'Whole document'}</b>
            </div>
            {map.columns.map(column => (
              <Added
                key={column.target ?? column.goal}
                verdicts={verdicts.filter(one => isIn(one, column))}
                column={column}
              />
            ))}
          </div>
        </div>
        <div class="sdg-rows" style={`width:${width};height:${map.rows.length * ROW + 40}px`}>
          {map.rows.slice(map.from, map.to).map((row, i) => (
            <Row key={elementOfRow(row)} of={of} map={map} row={nth(map.rows, map.from + i)} at={map.from + i} />
          ))}
          {map.rows.length ? (
            ''
          ) : (
            <p class="sdg-none">
              {doc.passages.length
                ? 'Nothing matches.'
                : 'No passage is marked yet. Select words in the Document and mark them, or let the agent propose passages.'}
              {doc.passages.length ? (
                ''
              ) : (
                <button
                  type="button"
                  class="btn"
                  onClick={() => {
                    shown.host.shell.openDoc(shown.item, 'document');
                  }}
                >
                  Go to the Document
                </button>
              )}
            </p>
          )}
        </div>
      </div>
      <Bulk of={of} />
    </>
  );
};

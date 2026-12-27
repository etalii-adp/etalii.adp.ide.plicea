/* What an OpenMath sheet looks like: its cards on a plane (library-math's SheetPlane), each a chain of steps aligned on
   their relation sign with their reasons beside them, branch lines and frames; a card shown as Popcorn or as its
   OpenMath where it is asked to; the caret, the selection and the completions of a \ typed over the formula being
   typed in. What is selected is marked in the accent's colour, what is wrong underlined in red, and the definition and
   the uses of the name at the caret are marked.

   While the sheet is shared with others (spec 102), their pointers and what they selected show on it, with the row of
   who takes part at the bottom. Everything this draws is worked out in opened.ts (useOpenMathSheet). */
import type { VNode } from 'preact';
import {
  keyScope,
  LevelHead,
  PointerMark,
  PresenceRow,
  SelectionFrame,
  Surface,
} from '../../../../../core/client/common/tool/kit';
import { omXml } from '../../../../libraries/library-math/0.0.1/public';
import { SheetPlane } from '../../../../libraries/library-math/0.0.1/client/public';
import { popcornOf } from '../format/popcorn-of';
import { stepMeaning } from '../format/sheet';
import { notationsNow } from './shared';
import { toolboxGroups } from './toolbox.tsx';
import { useOpenMathSheet } from './use-open-math-sheet';
import { viewWith, type OpenMathShown } from './opened';

export const OpenMathSheet = (props: OpenMathShown): VNode => {
  const { item, locked, up } = props;
  const f = useOpenMathSheet(props);
  if (f.stop === 0) {
    return <div class="tool omt"></div>;
  }
  const { sheet, origin, shared, others } = f;
  const { width, height } = origin;
  /* the cards shown as Popcorn or as their OpenMath are drawn as such: their steps as code */
  const asText = sheet.cards.filter(card => f.viewOf(card.id) !== 'notation');
  return (
    <div
      class="tool omt"
      tabIndex={-1}
      ref={keyScope(f.keys)}
      onPointerEnter={() => {
        f.held.over(true);
      }}
      onPointerLeave={() => {
        f.held.over(false);
      }}
    >
      <div class="tbody" onPointerDown={f.unfollow} onPointerUp={f.looked} onWheel={f.looked}>
        <LevelHead up={up} />
        <Surface of={item.id} unpick={f.unpick} band={locked ? undefined : f.band} menu={f.menu}>
          <div
            class={'dg omt-plane' + (f.adding ? ' relating' : '') + (f.moving ? ' omt-moving' : '')}
            ref={f.plane}
            style={`width:${width}px;height:${height}px`}
            onPointerDown={f.clicked}
            onPointerMove={f.pointed}
            onPointerLeave={f.away}
          >
            <SheetPlane
              sheet={{ ...sheet, cards: sheet.cards.filter(card => f.viewOf(card.id) === 'notation') }}
              labels={f.labels}
              origin={origin}
              selected={id => f.selecting.on(id)}
              {...(f.typing ? { editing: { step: f.typing.step, state: f.typing.state } } : {})}
              marks={f.marksOf}
              classOf={f.classOf}
              titleOf={f.titleOf}
              press={f.press}
              doubled={f.doubled}
              follow={f.followCard}
              measured={f.measured}
            />
            {asText.map(card => (
              <div
                key={card.id}
                class={'mm-card omt-text' + (f.selecting.on(card.id) ? ' picked' : '')}
                data-el={card.id}
                data-card={card.id}
                style={`left:${card.x - origin.left}px;top:${card.y - origin.top}px`}
                onPointerDown={event => {
                  f.press(card.id, event);
                }}
                onDblClick={event => {
                  f.doubled(card.id, event);
                }}
              >
                {card.steps.map(step => (
                  <pre key={step.id} data-el={step.id} data-step={step.id}>
                    {f.viewOf(card.id) === 'popcorn'
                      ? (popcornOf(stepMeaning(step, notationsNow()).om) ?? '')
                      : omXml(stepMeaning(step, notationsNow()).om, { indent: '', step: '  ', eol: '\n' })}
                  </pre>
                ))}
                {f.labels.get(card.id) ? <div class="mm-label">{f.labels.get(card.id)}</div> : null}
              </div>
            ))}
            {f.empty ? (
              <div class="mm-hint">
                Choose Card in the Toolbox and click here, then type a formula: / makes a fraction, ^ a power, \ a
                symbol of the content dictionaries by name, and Enter the next step. Or ask the agent to write a
                derivation.
              </div>
            ) : null}
            {shared ? (
              <svg class="omt-others" id="co-others">
                {others.map(who => {
                  const box = who.selection.map(f.boxOf).find(found => found);
                  return box ? <SelectionFrame who={who} box={box} k={1} /> : null;
                })}
                {others.map(who => (
                  <PointerMark who={who} k={1} />
                ))}
              </svg>
            ) : null}
          </div>
        </Surface>
        {shared ? <PresenceRow presence={shared} follow={f.follow} /> : null}
      </div>
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ OpenMathSheet, toolboxGroups });

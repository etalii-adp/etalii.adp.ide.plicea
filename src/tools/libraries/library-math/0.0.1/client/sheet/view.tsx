/* What a sheet of mathematics looks like: its cards on a plane (SheetPlane), each a chain of steps aligned on their
   relation sign with their reasons beside them, branch lines and frames; a card shown as a text where it is asked to;
   the caret, the selection and the completions of a \ typed over the formula being typed in. What is selected is marked
   in the accent's colour, what is wrong underlined in red, and the definition and the uses of the name at the caret are
   marked.

   While the sheet is shared with others (spec 102), their pointers and what they selected show on it, with the row of
   who takes part at the bottom. Everything this draws is worked out in use-sheet.ts. */
import type { VNode } from 'preact';
import type { SheetForm, SheetShown } from './form';
import { useSheet } from './use-sheet';
import { SheetPlane } from '../sheet.tsx';
import type { Step } from '../../public';
import {
  LevelHead,
  PointerMark,
  PresenceRow,
  SelectionFrame,
  Surface,
  type Tool,
  type ToolboxGroup,
  keyScope,
} from '../../../../../../core/client/common/tool/kit';
import { sheetTool } from './editor';

/** What a form gives the drawing of its sheets. */
export interface SheetLook {
  /* the class of its tool, which its own classes start with */
  readonly name: string;
  /* what an empty sheet says */
  readonly hint: string;
  /* the text of a step in one of the form's views */
  readonly textOf: (step: Step, view: string) => string;
}

/* a sheet as it is drawn, with the words and the names a form gives it */
const DrawnSheetView = ({ form, look, ...shown }: SheetShown & { form: SheetForm; look: SheetLook }): VNode => {
  const { item, locked, up } = shown;
  const { name } = look;
  const f = useSheet(form, shown);
  if (f.stop === 0) {
    return <div class={`tool ${name}`}></div>;
  }
  const { sheet, origin, shared, others } = f;
  const { width, height } = origin;
  /* the cards shown as one of the views of the form are drawn as such: their steps as code */
  const asText = sheet.cards.filter(card => f.viewOf(card.id) !== 'notation');
  return (
    <div
      class={`tool ${name}`}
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
            class={`dg ${name}-plane` + (f.adding ? ' relating' : '') + (f.moving ? ` ${name}-moving` : '')}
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
                class={`mm-card ${name}-text` + (f.selecting.on(card.id) ? ' picked' : '')}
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
                    {look.textOf(step, f.viewOf(card.id))}
                  </pre>
                ))}
                {f.labels.get(card.id) ? <div class="mm-label">{f.labels.get(card.id)}</div> : null}
              </div>
            ))}
            {f.empty ? <div class="mm-hint">{look.hint}</div> : null}
            {shared ? (
              <svg class={`${name}-others`} id="co-others">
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

/** A designer of sheets of one form as a tool of the page, with the groups its Toolbox offers and what the search of the
    Toolbox says it looks for. */
export const sheetDesigner = (
  form: SheetForm,
  look: SheetLook,
  toolbox: { groups: () => readonly ToolboxGroup[]; search: string },
): Tool => sheetTool(form, { Sheet: shown => <DrawnSheetView {...shown} form={form} look={look} />, ...toolbox });

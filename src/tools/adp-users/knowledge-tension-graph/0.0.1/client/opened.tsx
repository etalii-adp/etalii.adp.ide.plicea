/* What a tension graph looks like: a wheel. A value is a spoke, low at the hub and high at the rim, with its name outside
   it and a knob where it is set; the outline through the knobs is the situation as a whole. On a spoke lies a bar for
   every wish of that value, as wide as the room it gives, and where the value is outside it a spring from the one to
   the other. A party stands outside the names, with a face that says how it is, and a line to every value it wishes
   something of, in the color of how far that is missed. A value that follows from others has a square turned on its
   corner instead of a knob, as nobody sets it. An influence shows once one of its values is selected, or all of them do
   where a person asks for that. In the hub stands who is left out, and never which setting is best.

   A knob is dragged along its spoke to decide a value, and pressed to let go of it or to decide it where it is; the
   handle of a wish is dragged the same way. A name of a value is dragged to another place round the wheel; a party, or
   the dot beside a name, is dragged to a value to join them. Let It Move lets the wishes pull (moving.ts); what comes
   of it is only on this page, until Keep This writes it.

   While the graph is shared with others (spec 102), their pointers and what they marked show on it, with the row of
   who takes part at the bottom, and a click on one of them follows where that one looks. */
import type { VNode } from 'preact';
import {
  LevelHead,
  NameField,
  Notes,
  Nothing,
  Others,
  PresenceRow,
  StatusNote,
  Surface,
  keyScope,
} from '../../../../../core/client/portal/tool/kit';
import { ItemLabel } from '../../../../ide/ide-links/0.0.1/client/public';
import { type Mood, leftSaid } from '../format/tension';
import { type Drawing, dim } from './drawing';
import { Attempts, Controls, Legend } from './layers';
import { gesturesOf } from './handling/gestures';
import { MOODS, colorOfParty } from './sheets';
import { WheelOf } from './wheel';
import { viewWith } from './opened';
import { type TensionShown, drawnOf, useTensionState } from './use-tension';
import { nth } from '../../../../../core/platform/present';

/* a face: the mouth turns down as what is missed is further off, and is straight where nothing was wished */
const Face = ({ mood, far, need }: { mood: Mood; far: number; need: boolean }): VNode => {
  const turn = mood === 'satisfied' ? 3 : mood === 'silent' ? 0 : Math.max(-3, 1 - far * 0.12);
  return (
    <svg class={`tg-face${need ? ' need' : ''}`} viewBox="-10 -10 20 20" aria-hidden="true">
      {need ? <rect x="-8" y="-8" width="16" height="16" rx="3" /> : <circle r="8.5" />}
      <path d={`M-3 -2.500v.1M3 -2.500v.1M-4 ${3 - turn / 2}Q0 ${3 + turn} 4 ${3 - turn / 2}`} />
    </svg>
  );
};

/* the name of a value or a party, as the box it is dragged, linked and joined by */
const Named = ({
  of,
  element,
  id,
  name,
  box,
  look,
  before,
  title,
}: {
  of: Drawing;
  element: string;
  id: string;
  name: string;
  box: { x: number; y: number; width: number; height: number };
  look: string;
  before?: VNode;
  title: string;
}): VNode => {
  const { shown, state, drawn, gestures } = of;
  const { host, item, locked } = shown;
  const finding = state.findingOf.get(element);
  return (
    <div
      class={`kx tg-named ${look}${finding ? ' wrong' : ''}${dim(drawn, id)}`}
      title={finding?.message ?? title}
      data-element={element}
      data-item={id}
      style={`left:${box.x.toFixed(1)}px;top:${box.y.toFixed(1)}px;width:${box.width}px;height:${box.height}px`}
      onPointerDown={event => {
        gestures.pressName(event, element);
      }}
    >
      <div
        class={`kn${state.selecting.on(element) ? ' on' : ''}`}
        data-el={element}
        onDblClick={() => {
          if (!locked) {
            state.rename(element);
          }
        }}
      >
        {before}
        {state.renaming === element ? (
          <NameField naming={state} element={element} name={name} typed={gestures.typed} look="tg-edit" />
        ) : (
          <span>
            <ItemLabel host={host} item={item} linkKey={id} name={name || id} />
          </span>
        )}
      </div>
      {locked ? (
        ''
      ) : (
        <span
          class="tg-anchor"
          title={
            element.startsWith('p.')
              ? 'Drag to a value this one wishes something of'
              : 'Drag to a value that follows from this one, or to a party that wishes something of it'
          }
          onPointerDown={event => {
            gestures.connect(event, element);
          }}
        />
      )}
    </div>
  );
};

export const Tension = (shown: TensionShown): VNode => {
  const state = useTensionState(shown);
  const { host, item, pick, locked, up, together } = shown;
  const { doc, everything, held, selecting, shared, refused } = state;
  if (!doc || !(doc.values.length + doc.parties.length + (doc.notes?.length ?? 0))) {
    return (
      <div
        class="tg-empty"
        style="display:contents"
        onContextMenu={event => {
          event.preventDefault();
          host.shell.menu(everything(), event.clientX, event.clientY);
        }}
      >
        <Nothing says="This tension graph has no values yet. The Toolbox adds a value or a party, and so does a right click here.">
          <LevelHead up={up} />
        </Nothing>
      </div>
    );
  }
  const drawn = drawnOf(doc, state);
  const gestures = gesturesOf(shown, state, drawn);
  const of: Drawing = { shown, state, drawn, gestures };
  const { wheel, judge } = drawn;
  const left = leftSaid(doc, judge.left);
  return (
    <div
      class="tool"
      ref={keyScope(gestures.keys)}
      onPointerEnter={() => {
        held.over(true);
      }}
      onPointerLeave={() => {
        held.over(false);
      }}
    >
      <Controls of={of} />
      <StatusNote>{left}</StatusNote>
      <div
        class="tbody tg-body"
        role="presentation"
        onPointerDown={state.unfollow}
        onPointerUp={state.looked}
        onWheel={state.looked}
        onClick={state.looked}
      >
        <LevelHead up={up} />
        <Surface
          of={item.id}
          whole
          unpick={() => {
            pick('');
          }}
          band={
            locked
              ? undefined
              : (elements, adds) => {
                  selecting.band(elements, adds);
                }
          }
          menu={event => {
            const on = (event.target as Element).closest('[data-el],[data-link]');
            const element = on?.getAttribute('data-el') ?? on?.getAttribute('data-link') ?? undefined;
            if (element && !selecting.on(element)) {
              pick(element);
            }
            host.shell.menu(
              element ? gestures.actions(element) : everything(gestures.placeUnder(event.clientX, event.clientY)),
              event.clientX,
              event.clientY,
            );
          }}
        >
          <div
            class={`dg tg${state.relating ? ' relating' : ''}`}
            ref={state.plane}
            style={`width:${wheel.width.toFixed(0)}px;height:${wheel.height.toFixed(0)}px`}
            onPointerMove={state.pointed}
            onPointerLeave={state.away}
          >
            <WheelOf of={of} />
            <div
              class={`tg-hub${judge.left.length ? ' some' : ''}`}
              style={`left:${wheel.middle.x}px;top:${wheel.middle.y}px`}
            >
              {doc.wishes.length ? (
                <>
                  <b>{judge.left.length || 'Nobody'}</b>
                  <span>left out</span>
                </>
              ) : (
                <span>No wishes yet</span>
              )}
            </div>
            {doc.values.map((value, i) => (
              <Named
                key={value.id}
                of={of}
                element={`v.${i}`}
                id={value.id}
                name={value.name}
                box={nth(wheel.values, i)}
                look="tg-value"
                title={`${value.name}: ${Math.round(judge.at.get(value.id) ?? value.at)}, from ${value.low} to ${value.high}`}
              />
            ))}
            {doc.parties.map((party, i) => {
              const mood = judge.moods.get(party.id) ?? 'silent';
              return (
                <Named
                  key={party.id}
                  of={of}
                  element={`p.${i}`}
                  id={party.id}
                  name={party.name}
                  box={nth(wheel.parties, i)}
                  look={`tg-party${drawn.heard === party.id ? ' heard' : ''}`}
                  before={
                    <i class="tg-who" style={`color:var(--${colorOfParty(i)})`} data-mood={mood}>
                      <Face mood={mood} far={judge.far.get(party.id) ?? 0} need={!!party.need} />
                    </i>
                  }
                  title={`${party.name}${party.need ? ', a need of the situation' : ''}: ${MOODS[mood].toLowerCase()}`}
                />
              );
            })}
            {refused ? <div class="tg-refused">{refused}</div> : ''}
            <Notes origin={wheel.middle} />
            <Others shared={shared} boxOf={gestures.boxOf} />
          </div>
        </Surface>
        <Legend of={of} />
        <Attempts of={of} />
        {shared ? <PresenceRow presence={shared} follow={id => together?.follow(id)} /> : null}
      </div>
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ Tension });

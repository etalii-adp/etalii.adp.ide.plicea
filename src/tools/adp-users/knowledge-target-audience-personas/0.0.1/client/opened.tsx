/* What a target audience personas diagram looks like: a topic is a tile with its icon, a persona the picture of a person
   in a circle with its name under it, and an opinion a curved line between the two with what it says in its middle,
   each in its color. Beside the diagram is the panel with what is described of what is selected (panel/panel.tsx).

   While the diagram is shared with others (spec 102), their pointers and what they marked show on it, with the row of
   who takes part at the bottom, and a click on one of them follows where that one looks. */
import type { VNode } from 'preact';
import {
  LevelHead,
  NameField,
  Notes,
  Others,
  type PlaneBox,
  PresenceRow,
  Search,
  Side,
  StatusNote,
  Surface,
  keyScope,
} from '../../../../../core/client/portal/tool/kit';
import { ItemLabel } from '../../../../ide/ide-links/0.0.1/client/public';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { COLOR, ICONS } from '../disk/values';
import { joinSaid } from '../format/operations';
import { gesturesOf } from './handling/gestures';
import { type Drawing, isFaded, isLit } from './drawing';
import { drawnOf, summaryOf } from './drawn';
import { type PersonasShown, viewWith } from './opened';
import { Descriptions } from './panel/panel.tsx';
import { usePersonasState } from './use-personas';

const Lines = ({ of }: { of: Drawing }): VNode => {
  const { doc, laid } = of.drawn;
  return (
    <svg>
      {doc.opinions.map((opinion, i) => {
        const drawn = laid.opinions[i];
        return drawn ? (
          <g
            key={opinion.id}
            class={`tap-line c-${opinion.color ?? COLOR.opinion}${isLit(of, i) ? ' on' : ''}${isFaded(of, `o.${i}`) ? ' faded' : ''}`}
          >
            <path class="tap-thread" d={drawn.line} />
            <path
              class="hit"
              data-link={`o.${i}`}
              d={drawn.line}
              onPointerDown={event => {
                of.gestures.press(event, `o.${i}`);
              }}
            />
          </g>
        ) : (
          ''
        );
      })}
      {of.state.band ? <path class="band" d={of.state.band} /> : ''}
    </svg>
  );
};

/* the name of an element, or the field it is typed in */
const NameOf = ({ of, element, id, name }: { of: Drawing; element: string; id: string; name: string }): VNode =>
  of.state.renaming === element ? (
    <NameField naming={of.state} element={element} name={name} typed={of.gestures.typed} look="tap-edit" />
  ) : (
    <span class="tap-name">
      <ItemLabel host={of.shown.host} item={of.shown.item} linkKey={id} name={name} />
    </span>
  );

/* something of the diagram in its box, which is selected, moved and renamed the same whatever it is */
const Part = ({
  of,
  element,
  one,
  box,
  look,
  title,
  children,
}: {
  of: Drawing;
  element: string;
  one: { readonly id: string };
  box: PlaneBox;
  look: string;
  title: string;
  children: VNode;
}): VNode => {
  const { shown, state, gestures } = of;
  const finding = state.findingOf.get(element);
  const moves = !element.startsWith('o.');
  return (
    <div
      class={`tap-part ${look}${finding ? ' wrong' : ''}${state.selecting.on(element) ? ' on' : ''}${isFaded(of, element) ? ' faded' : ''}`}
      title={finding?.message ?? title}
      data-move={moves ? element : undefined}
      data-element={element}
      data-item={one.id}
      style={`left:${box.x.toFixed(1)}px;top:${box.y.toFixed(1)}px;width:${box.width}px;height:${box.height}px`}
      onPointerDown={event => {
        gestures.press(event, element);
      }}
      onDblClick={() => {
        if (!shown.locked) {
          state.rename(element);
        }
      }}
    >
      {children}
      {moves && !shown.locked ? (
        <span
          class="tap-anchor"
          title={
            element.startsWith('p.')
              ? 'Drag to a topic to give this persona an opinion on it, or to the empty diagram for a new topic'
              : 'Drag to a persona to give it an opinion on this topic, or to the empty diagram for a new persona'
          }
          onPointerDown={event => {
            gestures.connect(event, element);
          }}
        />
      ) : (
        ''
      )}
    </div>
  );
};
const Parts = ({ of }: { of: Drawing }): VNode => {
  const { doc, laid } = of.drawn;
  return (
    <>
      {doc.topics.map((topic, i) => {
        const [element, box] = [`t.${i}`, laid.topics[i]];
        return (
          box && (
            <Part
              key={topic.id}
              of={of}
              element={element}
              one={topic}
              box={box}
              look={`tap-topic c-${topic.color ?? COLOR.topic}`}
              title={topic.name}
            >
              <div class="tap-tile" data-el={element}>
                <span class="tap-icon">{ico(topic.icon ?? ICONS.topic)}</span>
                <NameOf of={of} element={element} id={topic.id} name={topic.name} />
              </div>
            </Part>
          )
        );
      })}
      {doc.personas.map((persona, i) => {
        const [element, box] = [`p.${i}`, laid.personas[i]];
        return (
          box && (
            <Part
              key={persona.id}
              of={of}
              element={element}
              one={persona}
              box={box}
              look={`tap-persona c-${persona.color ?? COLOR.persona}`}
              title={persona.name}
            >
              <>
                <span class="tap-picture" data-el={element}>
                  {ico(ICONS.persona)}
                </span>
                <NameOf of={of} element={element} id={persona.id} name={persona.name} />
              </>
            </Part>
          )
        );
      })}
      {doc.opinions.map((opinion, i) => {
        const [element, box] = [`o.${i}`, laid.opinions[i]?.says];
        const named = !!opinion.name || of.state.renaming === element;
        return (
          box && (
            <Part
              key={opinion.id}
              of={of}
              element={element}
              one={opinion}
              box={box}
              look={`tap-opinion c-${opinion.color ?? COLOR.opinion}${named ? '' : ' unnamed'}`}
              title={`${joinSaid(doc, opinion)}${opinion.name ? `\n${opinion.name}` : ''}`}
            >
              <div class="tap-says" data-el={element}>
                {ico(ICONS.opinion)}
                <NameOf of={of} element={element} id={opinion.id} name={opinion.name ?? ''} />
              </div>
            </Part>
          )
        );
      })}
    </>
  );
};

const Personas = (shown: PersonasShown): VNode => {
  const state = usePersonasState(shown);
  const { host, item, pick, locked, up, together } = shown;
  const { doc, everything, held, selecting, shared, refused } = state;
  if (!doc) {
    return <div class="tool" />;
  }
  const drawn = drawnOf(doc, state.filter);
  const gestures = gesturesOf(shown, state, drawn);
  const of: Drawing = { shown, state, drawn, gestures };
  const { laid } = drawn;
  return (
    <div class="tool tap-tool">
      <StatusNote>{summaryOf(drawn)}</StatusNote>
      <Side>
        <Search
          value={state.filter}
          find={state.setFilter}
          label="Filter the topics, personas and opinions"
          says="Filter"
        />
      </Side>
      <div
        class={`tbody tap-body${state.relating ? ' drawing' : ''}`}
        ref={keyScope(gestures.keys)}
        role="presentation"
        onPointerEnter={() => {
          held.over(true);
        }}
        onPointerLeave={() => {
          held.over(false);
        }}
        onPointerDownCapture={gestures.begin}
        onPointerDown={state.unfollow}
        onPointerUp={state.looked}
        onWheel={state.looked}
        onClick={state.looked}
      >
        <LevelHead up={up} />
        <Surface
          of={item.id}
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
            const on = (event.target as Element).closest('[data-element],[data-link]');
            const element = on?.getAttribute('data-element') ?? on?.getAttribute('data-link') ?? undefined;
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
            class={`dg tap${state.relating ? ' relating' : ''}`}
            ref={state.plane}
            style={`width:${laid.width.toFixed(0)}px;height:${laid.height.toFixed(0)}px`}
            onPointerMove={state.pointed}
            onPointerLeave={state.away}
          >
            <Lines of={of} />
            <Parts of={of} />
            {doc.topics.length || doc.personas.length ? (
              ''
            ) : (
              <p class="tap-hint">
                This target audience personas diagram is empty. Add a Topic and a Persona from the Toolbox, or choose
                Draw an opinion there and drag here to add both at once.
              </p>
            )}
            <Notes origin={laid.moved} />
            <Others shared={shared} boxOf={gestures.boxOf} />
          </div>
        </Surface>
        {refused ? (
          <div class="tap-refused" role="status">
            {refused}
          </div>
        ) : (
          ''
        )}
        {shared ? <PresenceRow presence={shared} follow={id => together?.follow(id)} /> : null}
      </div>
      <Descriptions of={of} />
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ Personas });

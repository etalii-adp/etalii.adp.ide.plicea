/* What a socio-technical configuration looks like: every topic a wheel of its own, cut into the rings and segments of
   the configuration, with the elements the topic rests on written where they belong. What two topics both rest on is
   a bridge between their wheels, as wide as the number on it. An element that is shared is bold, one that is needed and
   not in place italic, one under strain amber.

   Choosing ghosts nothing: a chosen element outlines its section in every wheel that has it and lights the bridges
   from the wheel it was chosen in, and a chosen bridge outlines the sections of what its two wheels share. Only the
   Show panel ghosts: by what is searched for, and by ring, segment and state.

   While the configuration is shared with others (spec 102), their pointers and what they marked show on it, with the
   row of who takes part at the bottom, and a click on one of them follows where that one looks. */
import type { VNode } from 'preact';
import {
  LevelHead,
  NameField,
  Notes,
  Others,
  PresenceRow,
  StatusNote,
  Surface,
  keyScope,
} from '../../../../../core/client/portal/tool/kit';
import { ItemLabel } from '../../../../ide/ide-links/0.0.1/client/public';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { nameOf } from '../format/parts';
import { type Drawing, type Label, type Span, type Wheel, spansOf, wheelsOf } from './drawing';
import { spotOf } from './spots';
import { gesturesOf } from './handling/gestures';
import { type ConfigShown, viewWith } from './opened';
import { ShowOf } from './show.tsx';
import { shownSaid } from './show';
import { drawnOf, useConfigState } from './use-config';

/* the lines: the bridges under everything, then every wheel, and what is written along its rings */
const Lines = ({ of, wheels, spans }: { of: Drawing; wheels: readonly Wheel[]; spans: readonly Span[] }): VNode => {
  const { gestures, drawn } = of;
  return (
    <svg class="stc-lines">
      <defs>
        {wheels.flatMap(wheel =>
          wheel.curves.map(curve => <path key={curve.key} id={`stc-${wheel.at}-${curve.key}`} d={curve.d} />),
        )}
      </defs>
      {spans.map(span => (
        <path
          key={span.element}
          class={`stc-bridge${span.on ? ' on' : ''}`}
          style={span.style}
          d={span.d}
          data-el={span.element}
          data-unbanded
          data-element={span.element}
          onPointerDown={event => {
            gestures.press(event, span.element, -1);
          }}
        >
          <title>{span.title}</title>
        </path>
      ))}
      {wheels.map(wheel => (
        <g key={wheel.id} data-zoom-onto>
          <circle class="stc-back" cx={wheel.center.x} cy={wheel.center.y} r={drawn.laid.radius} />
          <g
            class={`stc-wheel${wheel.look}`}
            transform={`translate(${wheel.center.x} ${wheel.center.y})`}
            style={`--c:${wheel.color}`}
            data-wheel={wheel.at}
            onPointerDown={event => {
              gestures.choose(event, wheel.at);
            }}
          >
            {wheel.parts.map(part =>
              part.d ? (
                <path key={part.key} class={part.look} style={part.style} d={part.d} />
              ) : (
                <circle key={part.key} class={part.look} style={part.style} r={part.reach ?? part.ring} />
              ),
            )}
            {wheel.rims.map(rim => (
              <circle key={rim} class="stc-rim" r={rim} />
            ))}
            {wheel.parts.map(part =>
              !part.lit ? (
                ''
              ) : part.d ? (
                <path key={`lit-${part.key}`} class={`stc-lit ${part.lit}`} d={part.d} />
              ) : (
                <circle key={`lit-${part.key}`} class={`stc-lit ${part.lit}`} r={part.reach} />
              ),
            )}
          </g>
          {wheel.curves.map(({ key, label, length, caption }) => (
            <text
              key={key}
              class={`stc-rt${label.look}`}
              data-el={label.element}
              data-element={label.element}
              data-topic={wheel.at}
              {...(caption ? {} : { 'data-item': label.id })}
              {...(length === undefined ? {} : { textLength: length.toFixed(1), lengthAdjust: 'spacingAndGlyphs' })}
              onPointerDown={event => {
                gestures.press(event, label.element, wheel.at);
              }}
              onDblClick={() => {
                if (!of.shown.locked) {
                  of.state.rename(label.element);
                }
              }}
            >
              <title>{label.title}</title>
              <textPath href={`#stc-${wheel.at}-${key}`} startOffset="50%" text-anchor="middle">
                {label.name}
              </textPath>
            </text>
          ))}
        </g>
      ))}
    </svg>
  );
};

/* the name of an element in a wheel */
const Named = ({ of, label, wheel }: { of: Drawing; label: Label; wheel: Wheel }): VNode => (
  <div
    class={`stc-ce${label.look}`}
    title={label.title}
    data-el={label.element}
    data-element={label.element}
    data-item={label.id}
    data-topic={wheel.at}
    onPointerDown={event => {
      of.gestures.press(event, label.element, wheel.at);
    }}
    onDblClick={() => {
      if (!of.shown.locked) {
        of.state.rename(label.element);
      }
    }}
  >
    {label.icon ? ico(label.icon) : ''}
    <ItemLabel host={of.shown.host} item={of.shown.item} linkKey={label.id} name={label.name} />
  </div>
);

/* what is written in a wheel and above it: the name of its topic, its segments and its elements */
const Written = ({ of, wheel }: { of: Drawing; wheel: Wheel }): VNode => {
  const { shown, state, drawn, gestures } = of;
  const element = `t.${wheel.at}`;
  const finding = state.findingOf.get(element);
  return (
    <>
      <div
        class={`stc-tp${wheel.on ? ' on' : ''}${wheel.look}${finding ? ' wrong' : ''}`}
        style={`--c:${wheel.color};left:${wheel.center.x.toFixed(1)}px;top:${(wheel.center.y - drawn.laid.radius - 30).toFixed(1)}px`}
        title={finding?.message ?? 'Drag to move this wheel, double-click to rename its topic'}
        data-el={element}
        data-move={element}
        data-element={element}
        data-item={wheel.id}
        onPointerDown={event => {
          gestures.press(event, element, wheel.at);
        }}
        onDblClick={() => {
          if (!shown.locked) {
            state.rename(element);
          }
        }}
      >
        {wheel.icon ? ico(wheel.icon) : ''}
        <ItemLabel host={shown.host} item={shown.item} linkKey={wheel.id} name={wheel.name} />
      </div>
      {wheel.captions.map(caption => (
        <button
          key={caption.key}
          type="button"
          class={`stc-cap${caption.look}`}
          style={`left:${caption.at.x.toFixed(1)}px;top:${caption.at.y.toFixed(1)}px`}
          data-el={caption.element}
          data-unbanded
          data-element={caption.element}
          data-item={caption.id}
          data-topic={wheel.at}
          title="Select this part of every wheel"
          onPointerDown={event => {
            gestures.press(event, caption.element, wheel.at);
          }}
          onDblClick={() => {
            if (!shown.locked) {
              state.rename(caption.element);
            }
          }}
        >
          {caption.name}
        </button>
      ))}
      {wheel.cells.map(cell =>
        cell.labels.length ? (
          <div
            key={cell.key}
            class={`stc-cell${cell.disc ? ' disc' : ''}`}
            style={`left:${cell.at.x.toFixed(1)}px;top:${cell.at.y.toFixed(1)}px;width:${cell.width.toFixed(0)}px`}
          >
            {cell.labels.map(label => (
              <Named key={label.id} of={of} label={label} wheel={wheel} />
            ))}
          </div>
        ) : (
          ''
        ),
      )}
    </>
  );
};

/* the field a part is named in, where the part stands */
const Naming = ({ of }: { of: Drawing }): VNode | null => {
  const element = of.state.renaming;
  const spot = element === null ? undefined : spotOf(of, element);
  return element !== null && spot ? (
    <div class="stc-naming" style={`left:${spot.x.toFixed(1)}px;top:${spot.y.toFixed(1)}px`}>
      <NameField
        naming={of.state}
        element={element}
        name={nameOf(of.drawn.doc, element) ?? ''}
        typed={of.gestures.typed}
        look="stc-edit"
      />
    </div>
  ) : null;
};

export const Configuration = (shown: ConfigShown): VNode => {
  const state = useConfigState(shown);
  const { host, item, pick, locked, up, together } = shown;
  const { doc, everything, held, selecting, shared, refused, carried } = state;
  if (!doc) {
    return <div class="tool" />;
  }
  const drawn = drawnOf(doc, state);
  const gestures = gesturesOf(shown, state, drawn);
  const of: Drawing = { shown, state, drawn, gestures };
  const { laid } = drawn;
  const wheels = wheelsOf(of);
  const spans = spansOf(of);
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
      <StatusNote>{shownSaid(doc, state.looking, drawn)}</StatusNote>
      <div
        class="tbody stc-body"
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
            const target = event.target as Element;
            const on = target.closest('[data-element]');
            const element = on?.getAttribute('data-element') ?? undefined;
            const wheel = (on ?? target).closest('[data-topic],[data-wheel]');
            const topic = wheel
              ? Number(wheel.getAttribute('data-topic') ?? wheel.getAttribute('data-wheel'))
              : undefined;
            if (element && !selecting.on(element)) {
              pick(element);
            }
            host.shell.menu(
              element
                ? gestures.actions(element, topic)
                : topic === undefined
                  ? everything()
                  : gestures.inWheel(topic, event.clientX, event.clientY),
              event.clientX,
              event.clientY,
            );
          }}
        >
          <div
            class="dg stc"
            ref={state.plane}
            style={`width:${laid.width.toFixed(0)}px;height:${laid.height.toFixed(0)}px`}
            onPointerMove={state.pointed}
            onPointerLeave={state.away}
          >
            <Lines of={of} wheels={wheels} spans={spans} />
            {wheels.map(wheel => (
              <Written key={wheel.id} of={of} wheel={wheel} />
            ))}
            {spans.map(span => (
              <button
                key={span.element}
                type="button"
                class={`stc-bn${span.on ? ' on' : ''}`}
                style={`left:${span.at.x.toFixed(1)}px;top:${span.at.y.toFixed(1)}px`}
                title={span.title}
                data-el={span.element}
                data-unbanded
                data-element={span.element}
                onPointerDown={event => {
                  gestures.press(event, span.element, -1);
                }}
              >
                {span.count}
              </button>
            ))}
            {doc.topics.length ? (
              ''
            ) : (
              <div class="stc-empty">
                <b>No topics yet</b>
                <span>
                  Every topic gets a wheel of its own, cut into the rings and segments of this configuration. What two
                  topics both rest on is shared between their wheels. With one topic this is a socio-technical
                  configuration as the template has it.
                </span>
                {locked ? (
                  ''
                ) : (
                  <button type="button" class="btn" onClick={gestures.start}>
                    Add a topic
                  </button>
                )}
              </div>
            )}
            <Naming of={of} />
            {refused ? <div class="stc-refused">{refused}</div> : ''}
            <Notes origin={laid.origin} />
            <Others shared={shared} boxOf={gestures.boxOf} />
          </div>
        </Surface>
        <ShowOf of={of} />
        {carried ? (
          <div class="stc-carry" style={`left:${carried.x + 14}px;top:${carried.y + 12}px`}>
            {carried.name}
            {carried.does ? <span> {carried.does}</span> : ''}
          </div>
        ) : (
          ''
        )}
        {shared ? <PresenceRow presence={shared} follow={id => together?.follow(id)} /> : null}
      </div>
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ Configuration });

/* What a path dependency graph looks like: steps in boxes, and the ways between them, each with a door in its middle. The
   main path is the thick line in the accent, with a halo around it as wide as the gravity it has come to; a door says
   what happened there, and the line behind it how far the door opens with the values as they are: whole where it does,
   dashed where it opens a little, dotted where it stays shut. A step no open door leads to steps back. What holds the
   path is a chip, tied to the step it does so from.

   As its Visualization (flow/flow.tsx) the same graph is drawn as one thing that grows: the same steps, doors and
   gestures, with names beside them and no boxes.

   So whoever changes a value sees at once where the main path would go, and where that differs from what happened there
   is a dot at the door.

   While the graph is shared with others (spec 102), their pointers and what they marked show on it, with the row of
   who takes part at the bottom, and a click on one of them follows where that one looks. */
import type { VNode } from 'preact';
import {
  Arrow,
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
import { DOORS, mainSaid } from '../format/words';
import { type Drawing, doorSaid, holdSaid, lookOf, stepSaid } from './drawing';
import { gesturesOf } from './handling/gestures';
import { FlowWays } from './flow/flow.tsx';
import { kinshipsOf } from './flow/glow';
import { LegendOf } from './legend.tsx';
import { FLOW, type PathShown, viewWith } from './opened';
import { drawnOf } from './drawn';
import { usePathState } from './use-path';

/* the ways: the halo of the main path under everything, then each line, up to its door and from there on */
const Ways = ({ of }: { of: Drawing }): VNode => {
  const { doc, laid, result } = of.drawn;
  return (
    <svg>
      <Arrow />
      <defs>
        <marker id="pdg-end" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="4" markerHeight="4" orient="auto">
          <path d="M0 0L8 4L0 8z" />
        </marker>
      </defs>
      <g class="pdg-halo">
        {doc.ways.map((way, i) => {
          const line = laid.ways[i];
          return line && result.main.has(way.id) ? (
            <path
              key={way.id}
              d={line.whole}
              style={`stroke-width:${(6 + (result.gravity.get(way.from) ?? 0) * 0.36).toFixed(1)}`}
            />
          ) : (
            ''
          );
        })}
      </g>
      {laid.ties.map((tie, i) => (tie ? <path key={`t${doc.gravity[i]?.id}`} class="pdg-tie" d={tie} /> : ''))}
      {doc.ways.map((way, i) => {
        const line = laid.ways[i];
        return line ? (
          <g key={way.id} class={`pdg-way ${lookOf(of, way, i)}`}>
            <path class="pdg-before" d={line.before} />
            <path class="pdg-after" d={line.after} marker-end="url(#pdg-end)" />
            <path
              class="hit"
              data-link={`w.${i}`}
              d={line.whole}
              onPointerDown={event => {
                of.gestures.press(event, `w.${i}`);
              }}
            >
              <title>{doorSaid(of, way)}</title>
            </path>
          </g>
        ) : (
          ''
        );
      })}
      {of.state.band ? <path class="band" marker-end="url(#ar-on)" d={of.state.band} /> : ''}
    </svg>
  );
};

/* the name of an element, or the field it is typed in */
const NameOf = ({ of, element, id, name }: { of: Drawing; element: string; id: string; name: string }): VNode =>
  of.state.renaming === element ? (
    <NameField naming={of.state} element={element} name={name} typed={of.gestures.typed} look="pdg-edit" />
  ) : (
    <span class="pdg-name">
      <ItemLabel host={of.shown.host} item={of.shown.item} linkKey={id} name={name} />
    </span>
  );

/* the door of a way, with the icon and the name a person gave the way */
const Doors = ({ of }: { of: Drawing }): VNode => {
  const { shown, state, drawn, gestures } = of;
  return (
    <>
      {drawn.doc.ways.map((way, i) => {
        const door = drawn.laid.ways[i]?.door;
        const element = `w.${i}`;
        return door ? (
          <div
            key={way.id}
            class={`pdg-door ${lookOf(of, way, i)}${state.findingOf.has(element) ? ' wrong' : ''}`}
            style={`left:${door.x.toFixed(1)}px;top:${door.y.toFixed(1)}px`}
            title={state.findingOf.get(element)?.message ?? doorSaid(of, way)}
            data-element={element}
            data-item={way.id}
            data-happened={way.happened}
            onPointerDown={event => {
              gestures.press(event, element);
            }}
            onDblClick={() => {
              if (!shown.locked) {
                state.rename(element);
              }
            }}
          >
            <span class={`pdg-leaf${state.selecting.on(element) ? ' on' : ''}`} data-el={element}>
              {ico(DOORS[way.happened].icon)}
            </span>
            <span class="pdg-called">
              {way.icon ? ico(way.icon) : ''}
              <NameOf of={of} element={element} id={way.id} name={way.name ?? ''} />
            </span>
          </div>
        ) : (
          ''
        );
      })}
    </>
  );
};

/* a box of the graph, a step or what holds the path, with the dot a line is drawn from */
const Box = ({
  of,
  element,
  one,
  look,
  title,
  before,
  after,
  kin = 100,
}: {
  of: Drawing;
  element: string;
  one: { id: string; name: string };
  look: string;
  title: string;
  before?: VNode | '';
  after?: VNode | '';
  /* how much of the color of the main path it has in the Visualization, in percent */
  kin?: number | undefined;
}): VNode | null => {
  const { shown, state, drawn, gestures } = of;
  const box = gestures.boxOf(one.id);
  const finding = state.findingOf.get(element);
  const side = drawn.flow?.labels.get(one.id);
  const said = (
    <>
      <NameOf of={of} element={element} id={one.id} name={one.name} />
      {after}
    </>
  );
  return box ? (
    <div
      class={`kx ${look}${finding ? ' wrong' : ''}`}
      title={finding?.message ?? title}
      data-move={element}
      data-element={element}
      data-item={one.id}
      style={`left:${box.x.toFixed(1)}px;top:${box.y.toFixed(1)}px;width:${box.width}px;height:${box.height}px;--kin:${kin}%`}
      onPointerDown={event => {
        gestures.press(event, element);
      }}
    >
      <div
        class={`kn${state.selecting.on(element) ? ' on' : ''}`}
        data-el={element}
        onDblClick={() => {
          if (!shown.locked) {
            state.rename(element);
          }
        }}
      >
        {before}
        {side ? <span class={`pdg-label ${side}`}>{said}</span> : said}
      </div>
      {shown.locked ? (
        ''
      ) : (
        <span
          class="pdg-anchor"
          title={
            element.startsWith('g.')
              ? 'Drag to the step this holds the path from'
              : 'Drag to another step to lead a path there, or to the empty graph to make a new step'
          }
          onPointerDown={event => {
            gestures.connect(event, element);
          }}
        />
      )}
    </div>
  ) : null;
};

export const PathGraph = (shown: PathShown): VNode => {
  const state = usePathState(shown);
  const { host, item, pick, locked, up, together } = shown;
  const { doc, everything, held, selecting, shared, refused } = state;
  if (!doc) {
    return <div class="tool" />;
  }
  const drawn = drawnOf(doc, shown.shows === FLOW);
  const gestures = gesturesOf(shown, state, drawn);
  const of: Drawing = { shown, state, drawn, gestures };
  const { laid, flow, result } = drawn;
  const kin = kinshipsOf(drawn);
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
      <StatusNote>{mainSaid(doc, result)}</StatusNote>
      <div
        class={`tbody pdg-body${state.relating ? ' drawing' : ''}`}
        role="presentation"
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
            class={`dg pdg${flow ? ' flow' : ''}${state.relating ? ' relating' : ''}`}
            ref={state.plane}
            style={`width:${laid.width.toFixed(0)}px;height:${laid.height.toFixed(0)}px`}
            onPointerMove={state.pointed}
            onPointerLeave={state.away}
          >
            {flow ? <FlowWays of={of} flow={flow} /> : <Ways of={of} />}
            {doc.steps.map((step, i) => (
              <Box
                key={step.id}
                of={of}
                element={`s.${i}`}
                one={step}
                look={`pdg-step${result.mainSteps.has(step.id) ? ' main' : ''}${result.reached.has(step.id) ? '' : ' away'}`}
                title={stepSaid(of, step)}
                before={step.icon ? ico(step.icon) : ''}
                kin={kin.get(step.id)}
                after={step.when ? <small>{step.when}</small> : ''}
              />
            ))}
            {doc.gravity.map((hold, i) => (
              <Box
                key={hold.id}
                of={of}
                element={`g.${i}`}
                one={hold}
                look="pdg-hold"
                title={holdSaid(of, hold)}
                before={ico(hold.icon ?? 'gravity')}
                after={<b>{hold.strength}</b>}
              />
            ))}
            <Doors of={of} />
            {doc.steps.length ? (
              ''
            ) : (
              <p class="pdg-hint">
                This path dependency graph is empty. Choose Draw a path in the Toolbox and drag here, or add an Initial
                Path from there.
              </p>
            )}
            {refused ? <div class="pdg-refused">{refused}</div> : ''}
            <Notes origin={laid.moved} wide={laid.scale.x} tall={laid.scale.y} />
            <Others shared={shared} boxOf={gestures.boxOf} />
          </div>
        </Surface>
        <LegendOf state={state} flowing={!!flow} />
        {shared ? <PresenceRow presence={shared} follow={id => together?.follow(id)} /> : null}
      </div>
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ PathGraph });

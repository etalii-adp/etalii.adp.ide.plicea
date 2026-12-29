/* The wheel of a tension graph: its spokes, the wishes on them, the influences between them and where every value is
   set. The names around it and what lies over it are in opened.tsx and layers.tsx. */
import type { VNode } from 'preact';
import { Arrow } from '../../../../../core/client/portal/tool/kit';
import { partyNamed } from '../format/operations';
import { CERTAIN, missed } from './sheets';
import { type Drawing, degrees, dim, partyColour, toneOf } from './drawing';
import { HUB, across, besideOf, influenceLine, middleOf, outline, reach, spring, toward } from './layout';
import { nth } from '../../../../../core/platform/present';

/* the bars of the wishes of one value on its spoke, each with its handle and, where it is missed, its spring */
const Wishes = ({ of, at }: { of: Drawing; at: number }): VNode => {
  const { drawn, state, gestures, shown } = of;
  const { doc, wheel, judge, rooms } = drawn;
  const value = nth(doc.values, at);
  const spoke = nth(wheel.spokes, at);
  const own = doc.wishes.flatMap((wish, place) => (wish.value === value.id ? [{ wish, place }] : []));
  return (
    <g transform={`rotate(${degrees(spoke)})`}>
      <line class={`tg-spoke${dim(drawn, value.id)}`} x1={HUB} x2={wheel.rim} />
      {own.map(({ wish, place }, index) => {
        const element = `w.${place}`;
        const beside = besideOf(index);
        const room = rooms.get(wish.id) ?? wish.room;
        const by = judge.beyond.get(wish.id) ?? 0;
        const now = judge.at.get(value.id) ?? value.at;
        const end = (to: number): number => reach(Math.min(100, Math.max(0, to)), wheel.rim);
        return (
          <g
            key={wish.id}
            class={`tg-wish${state.selecting.on(element) ? ' on' : ''}${dim(drawn, wish.id)}`}
            style={partyColour(drawn, wish.party)}
          >
            {Math.abs(by) > 0.5 ? (
              <path class={`tg-spring ${toneOf(by)}`} d={spring(end(now), end(now - by), beside)} />
            ) : (
              ''
            )}
            <line class="tg-room" x1={end(wish.wants - room)} x2={end(wish.wants + room)} y1={beside} y2={beside} />
            <circle class="tg-wants" cx={end(wish.wants)} cy={beside} r="6" />
            <circle
              class={`tg-grip${shown.locked ? ' locked' : ''}`}
              data-link={element}
              data-wants={wish.id}
              cx={end(wish.wants)}
              cy={beside}
              r="11"
              onPointerDown={event => {
                gestures.along(event, element, spoke);
              }}
            >
              <title>{`${partyNamed(doc, wish.party)} wants ${wish.wants}: ${missed(by)}${wish.because ? `\n${wish.because}` : ''}${shown.locked ? '' : '\nDrag it to change what it wants'}`}</title>
            </circle>
          </g>
        );
      })}
    </g>
  );
};

/* where a value is set: a knob, with a lock in it where it is decided and a ring that fills as it is about to give way */
const Knob = ({ of, at }: { of: Drawing; at: number }): VNode => {
  const { drawn, gestures, shown } = of;
  const { doc, wheel, judge, followers, decided, loads } = drawn;
  const value = nth(doc.values, at);
  const spoke = nth(wheel.spokes, at);
  const now = judge.at.get(value.id) ?? value.at;
  const place = toward(spoke, reach(now, wheel.rim));
  const follows = followers.has(value.id);
  const holds = decided.has(value.id);
  const said = follows ? 'It follows from other values' : holds ? 'Decided. Press to let go' : 'Drag to decide it';
  return (
    <g
      class={`tg-knob${follows ? ' follows' : holds ? ' decided' : ''}${shown.locked ? ' locked' : ''}${dim(drawn, value.id)}`}
      data-knob={value.id}
      data-link={`v.${at}`}
      transform={`translate(${place.x.toFixed(1)} ${place.y.toFixed(1)})`}
      onPointerDown={event => {
        gestures.along(event, `v.${at}`, spoke);
      }}
    >
      <title>{`${value.name}: ${Math.round(now)}, from ${value.low} to ${value.high}\n${shown.locked && !follows ? (holds ? 'Decided' : 'Not decided') : said}`}</title>
      <circle
        class="tg-load"
        r="13"
        pathLength="100"
        stroke-dasharray={`${(loads.get(value.id) ?? 0).toFixed(1)} 100`}
        transform="rotate(-90)"
      />
      {follows ? (
        <rect x="-5" y="-5" width="10" height="10" rx="1.5" transform="rotate(45)" />
      ) : (
        <circle class="tg-dot" r="8" />
      )}
      {holds && !follows ? (
        <path class="tg-lock" d="M-3 -.500h6v4h-6zM-1.800 -.500v-1.600a1.800 1.800 0 013.600 0v1.600" />
      ) : (
        ''
      )}
    </g>
  );
};

/* the wheel itself, round its middle */
export const WheelOf = ({ of }: { of: Drawing }): VNode => {
  const { drawn, state } = of;
  const { doc, wheel, judge, peek } = drawn;
  const { selecting, influences, band, relating, pulled } = state;
  const through = (at: ReadonlyMap<string, number>): string =>
    outline(doc.values.map((value, i) => toward(nth(wheel.spokes, i), reach(at.get(value.id) ?? value.at, wheel.rim))));
  const placeOf = (id: string): number => doc.values.findIndex(value => value.id === id);
  const lit = (id: string): boolean => selecting.on(`v.${placeOf(id)}`) || pulled?.element === `v.${placeOf(id)}`;
  return (
    <svg class="tg-wheel">
      <Arrow />
      <defs>
        <marker id="tg-to" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" orient="auto">
          <path class="tg-head" d="M0 0L8 4L0 8z" />
        </marker>
      </defs>
      {/* the lines of the wishes, from the party to the name of the value */}
      {doc.wishes.map((wish, i) => {
        const [party, value] = [doc.parties.findIndex(one => one.id === wish.party), placeOf(wish.value)];
        if (party < 0 || value < 0) {
          return '';
        }
        const d = across(middleOf(nth(wheel.parties, party)), middleOf(nth(wheel.values, value)));
        const by = judge.beyond.get(wish.id) ?? 0;
        return (
          <g key={wish.id} class={dim(drawn, wish.id).trim()}>
            <path class={`tg-line ${toneOf(by)}${selecting.on(`w.${i}`) ? ' on' : ''}`} d={d} />
            <path class="hit" data-link={`w.${i}`} d={d} onPointerDown={selecting.press(`w.${i}`)}>
              <title>{`${partyNamed(doc, wish.party)} wants ${wish.wants}: ${missed(by)}`}</title>
            </path>
          </g>
        );
      })}
      <g transform={`translate(${wheel.middle.x} ${wheel.middle.y})`}>
        <circle class="tg-ring hub" r={HUB} />
        <circle class="tg-ring half" r={reach(50, wheel.rim)} />
        <circle class="tg-ring" r={wheel.rim} />
        <path class="tg-shape" d={through(judge.at)} />
        {peek ? <path class="tg-peek" d={through(peek)} /> : ''}
        {doc.values.map((value, i) => (
          <Wishes key={value.id} of={of} at={i} />
        ))}
        {doc.influences.map((one, i) => {
          const [from, to] = [placeOf(one.from), placeOf(one.to)];
          const on = selecting.on(`i.${i}`);
          if (from < 0 || to < 0 || from === to || !(influences || relating || on || lit(one.from) || lit(one.to))) {
            return '';
          }
          const { d, sign } = influenceLine(wheel, nth(wheel.spokes, from), nth(wheel.spokes, to));
          return (
            <g key={one.id} class={`tg-influence ${one.certainty}${on ? ' on' : ''}${dim(drawn, one.id)}`}>
              <path class="tg-influences" d={d} marker-end={on ? 'url(#ar-on)' : 'url(#tg-to)'} />
              <path class="hit" data-link={`i.${i}`} d={d} onPointerDown={selecting.press(`i.${i}`)}>
                <title>{`More of the one is ${one.effect < 0 ? 'less' : 'more'} of the other (${CERTAIN[one.certainty].toLowerCase()}${one.claimed ? `, claimed by ${one.claimed}` : ''})`}</title>
              </path>
              <text class={one.effect < 0 ? 'less' : 'more'} x={sign.x} y={sign.y + 5}>
                {one.effect < 0 ? '−' : '+'}
              </text>
            </g>
          );
        })}
        {doc.values.map((value, i) => (
          <Knob key={value.id} of={of} at={i} />
        ))}
      </g>
      {band ? <path class="band" marker-end="url(#ar-on)" d={band} /> : ''}
    </svg>
  );
};

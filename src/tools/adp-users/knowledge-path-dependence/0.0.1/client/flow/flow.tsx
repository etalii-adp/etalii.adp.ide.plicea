/* The Visualization of a path dependency graph, behind its steps and doors: the main path winds on in a glow that
   reaches as far as the gravity does, and branches grow out of it, each as far as its pull carries it and in the color
   of how far it departs. Beyond that a dotted line says where it would have led. */
import type { VNode } from 'preact';
import type { DeepReadonly } from '../../../../../../core/client/portal/tool/kit';
import type { PathWay } from '../../document';
import { type Drawing, doorSaid, lookOf } from '../drawing';
import { LAYERS, fieldOf, grownOf, kinshipsOf } from './glow';
import type { Flow } from './layout';
import { type Curve, curveLine, ribbon } from './shapes';

const Field = ({ of, flow }: { of: Drawing; flow: Flow }): VNode => {
  const field = fieldOf(of.drawn, flow);
  return (
    <g class="pdg-field">
      {LAYERS.map(share => (
        <g key={share}>
          {field.map(({ x, y, reach }, at) => (
            <circle key={at} cx={x.toFixed(1)} cy={y.toFixed(1)} r={(reach * share).toFixed(1)} />
          ))}
        </g>
      ))}
    </g>
  );
};

/* the colors along a way: from that of the way it grew out of to its own, and none where it fades out */
const Fade = ({
  id,
  curve,
  from,
  to,
  fades,
}: {
  id: string;
  curve: Curve;
  from: number;
  to: number;
  fades: boolean;
}): VNode => (
  <linearGradient
    id={id}
    gradientUnits="userSpaceOnUse"
    x1={curve[0].x.toFixed(1)}
    y1={curve[0].y.toFixed(1)}
    x2={curve[3].x.toFixed(1)}
    /* a gradient along a level line needs some height, or the line has no color at all */
    y2={(curve[3].y + 0.1).toFixed(1)}
  >
    <stop offset="0" class="pdg-hue" style={`--kin:${from}%`} />
    <stop offset={fades ? '0.45' : '1'} class="pdg-hue" style={`--kin:${to}%`} />
    {fades ? <stop offset="1" class="pdg-hue faded" style={`--kin:${to}%`} /> : ''}
  </linearGradient>
);

const Branch = ({
  of,
  way,
  at,
  curve,
  hues,
}: {
  of: Drawing;
  way: DeepReadonly<PathWay>;
  at: number;
  curve: Curve;
  hues: readonly [from: number, to: number];
}): VNode => {
  const element = `w.${at}`;
  const { widths, upTo } = grownOf(of.drawn, way);
  const main = of.drawn.result.main.has(way.id);
  const paint = `pdg-fade-${way.id}`;
  const line = curveLine(curve);
  const shape = upTo ? ribbon(curve, widths, upTo) : '';
  /* what of the main path is still to come is drawn as a row of dots */
  const coming = main && way.happened === 'unknown';
  return (
    <g class={`pdg-way pdg-branch ${lookOf(of, way, at)}${way.happened === 'untried' ? ' untried' : ''}`}>
      <defs>
        <Fade id={paint} curve={curve} from={hues[0]} to={hues[1]} fades={upTo < 1} />
      </defs>
      {upTo < 1 ? <path class="pdg-never" d={line} /> : ''}
      {coming ? (
        <path
          class="pdg-coming"
          d={line}
          style={`stroke-width:${widths[0].toFixed(1)};stroke-dasharray:0.1 ${(widths[0] * 1.6).toFixed(1)}`}
        />
      ) : shape ? (
        <>
          <path class="pdg-shine" d={shape} style={`fill:url(#${paint})`} />
          <path class="pdg-grown" d={shape} style={`fill:url(#${paint})`} />
        </>
      ) : (
        ''
      )}
      <path
        class="hit"
        data-link={element}
        d={line}
        onPointerDown={event => {
          of.gestures.press(event, element);
        }}
      >
        <title>{doorSaid(of, way)}</title>
      </path>
    </g>
  );
};

/** Everything of the Visualization that lies under its steps and doors. */
export const FlowWays = ({ of, flow }: { of: Drawing; flow: Flow }): VNode => {
  const { doc, result } = of.drawn;
  const kin = kinshipsOf(of.drawn);
  const branches = doc.ways.flatMap((way, at) => {
    const curve = flow.curves[at];
    return curve ? [{ way, at, curve, main: result.main.has(way.id) }] : [];
  });
  /* the main path lies over the branches that grow out of it */
  branches.sort((a, b) => Number(a.main) - Number(b.main));
  return (
    <svg>
      <defs>
        <radialGradient id="pdg-mass">
          <stop offset="0" class="pdg-hue" style="--kin:100%" />
          <stop offset="1" class="pdg-hue faded" style="--kin:100%" />
        </radialGradient>
      </defs>
      <Field of={of} flow={flow} />
      {doc.gravity.map((hold, at) => {
        const box = flow.holds[at];
        const tie = flow.ties[at];
        return box ? (
          <g key={hold.id} class="pdg-mass">
            {tie ? <path class="pdg-tie" d={tie} /> : ''}
            <circle
              cx={(box.x + box.width / 2).toFixed(1)}
              cy={(box.y + box.height / 2).toFixed(1)}
              r={(18 + hold.strength * 0.5).toFixed(1)}
              style="fill:url(#pdg-mass)"
            />
          </g>
        ) : (
          ''
        );
      })}
      {branches.map(({ way, at, curve }) => (
        <Branch
          key={way.id}
          of={of}
          way={way}
          at={at}
          curve={curve}
          hues={[kin.get(way.from) ?? 100, kin.get(way.to) ?? 100]}
        />
      ))}
      {of.state.band ? <path class="band" d={of.state.band} /> : ''}
    </svg>
  );
};

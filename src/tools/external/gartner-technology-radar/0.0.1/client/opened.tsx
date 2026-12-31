/* What the diagram of a Gartner hype cycle looks like: the curve of expectations over time with its five phases, and
   each trend where it is on the curve, in the color of how long it has to go to the plateau. */
import type { VNode } from 'preact';
import type { HypeCycleDocument } from '../document';
import {
  DiagramRoom,
  Leads,
  LevelHead,
  NameField,
  Nothing,
  Side,
  type Shown,
  type Together,
  widthOf,
} from '../../../../../core/client/portal/tool/kit';
import { ItemLabel } from '../../../../ide/ide-links/0.0.1/client/public';
import { viewWith, PLANE, PHASES, PLATEAUS, x, y, CURVE, useHypeCycle } from './opened';
import { nth } from '../../../../../core/platform/present';

export const HypeCycle = (props: Shown<HypeCycleDocument> & { together?: Together }): VNode => {
  const { host, item, named, open, up } = props;
  const { diagram, controls, boxOf, flat } = useHypeCycle(props);
  const { doc, selecting, renaming } = diagram;
  if (!doc?.trends.length && !doc?.notes?.length) {
    return (
      <Nothing says="This technology radar has no trends yet. The Toolbox adds one.">
        <LevelHead up={up} />
      </Nothing>
    );
  }

  return (
    <DiagramRoom
      shown={props}
      diagram={diagram}
      controls={controls}
      boxOf={boxOf}
      look="km-hype"
      style={`width:${PLANE.width}px;height:${PLANE.height}px`}
      above={
        <Side>
          <span class="km-legend hide-s">
            Plateau in
            {PLATEAUS.map(([plateau, colour]) => (
              <span>
                <i class={'km-dot c-' + colour}></i>
                {plateau}
              </span>
            ))}
          </span>
        </Side>
      }
    >
      <svg>
        <line class="ax" x1={PLANE.left} x2={PLANE.left} y1={PLANE.top - 14} y2={PLANE.bottom + 12} />
        <line class="ax" x1={PLANE.left} x2={PLANE.right + 20} y1={PLANE.bottom + 12} y2={PLANE.bottom + 12} />
        {PHASES.slice(0, 4).map(([, to]) => (
          <line class="ph" x1={x(to)} x2={x(to)} y1={PLANE.top} y2={PLANE.bottom + 12} />
        ))}
        <polyline class="cv" points={CURVE} />
        <text x={PLANE.left - 12} y={PLANE.top - 20}>
          Expectations
        </text>
        <text x={PLANE.right + 20} y={PLANE.bottom + 30} text-anchor="end">
          Time
        </text>
      </svg>
      {PHASES.map(([name, to], i) => (
        <span
          class="km-phase"
          style={`left:${x(i ? nth(PHASES, i - 1)[1] : 0)}px;width:${x(to) - x(i ? nth(PHASES, i - 1)[1] : 0)}px;top:${PLANE.bottom + 22}px`}
        >
          {name}
        </span>
      ))}
      {doc.trends.map((trend, i) => {
        const colour = PLATEAUS.find(plateau => plateau[0] === trend.plateau)?.[1] ?? 'muted';
        /* Up the peak and up the slope a name goes to the left of its trend, where the curve is under it; a name
                 that has no room there goes under the curve. Down the peak it goes to the right. */
        const room = x(trend.at) - 16 - (trend.link ? 24 : 0);
        const fits = widthOf(trend.name, 6.6, 14) <= room;
        const where =
          trend.at < 22
            ? fits
              ? 'left'
              : 'low'
            : trend.at < 50
              ? 'right'
              : trend.at < 78
                ? fits
                  ? 'left'
                  : 'low'
                : flat.indexOf(i) % 2
                  ? 'under'
                  : 'over';
        return (
          <div
            key={i}
            class={'kx km-trend ' + where}
            style={`left:${x(trend.at).toFixed(1)}px;top:${y(trend.at).toFixed(1)}px`}
            data-move={i}
            data-item={trend.id}
            onPointerDown={selecting.press(String(i))}
          >
            <i class={'km-dot c-' + colour}></i>
            {renaming === String(i) ? (
              <NameField
                naming={diagram}
                element={String(i)}
                name={trend.name}
                typed={controls.typed}
                look="kn km-edit"
              />
            ) : (
              <button
                class={'kn' + (selecting.on(String(i)) ? ' on' : '')}
                data-el={i}
                title={trend.note ?? undefined}
                onDblClick={() => {
                  controls.renames(String(i));
                }}
              >
                <ItemLabel host={host} item={item} linkKey={trend.id} name={trend.name} />
              </button>
            )}
            <Leads host={host} to={named(trend.link)} open={open} short />
          </div>
        );
      })}
    </DiagramRoom>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ HypeCycle });

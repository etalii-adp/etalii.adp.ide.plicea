/* What one thing on a map looks like: a point, a line, an area or a symbol. */
import type { DeepReadonly } from '../../../../../core/client/common/tool/kit';
import type { FigurePart, Position } from '../geojson';
import type { VNode } from 'preact';

/* What a figure of a feature is drawn as (GeoFeature.figure): its lines and areas in their own colours, and its texts and
   pictures at their places, as large at every zoom. None of it is clicked: the feature's own places are. */
export function figureOf(
  parts: ReadonlyArray<DeepReadonly<FigurePart>>,
  point: (place: Readonly<Position>) => { x: number; y: number },
  path: (places: ReadonlyArray<Readonly<Position>>) => string,
): VNode {
  return (
    <g class="gm-fig">
      {parts.map((part, at) => {
        if (part.kind === 'shape') {
          const { geometry } = part;
          const d =
            geometry.type === 'Polygon'
              ? geometry.coordinates.map(ring => path(ring) + 'Z').join('')
              : path(geometry.coordinates);
          return (
            <path
              key={at}
              d={d}
              style={[
                part.stroke ? `stroke:${part.stroke}` : '',
                part.fill ? `fill:${part.fill}` : '',
                part.width ? `stroke-width:${part.width}` : '',
                part.dash ? `stroke-dasharray:${part.dash}` : '',
                part.opacity !== undefined && part.opacity < 1 ? `opacity:${part.opacity}` : '',
              ]
                .filter(Boolean)
                .join(';')}
            />
          );
        }
        const { x, y } = point(part.at);
        const [px, py] = [x + (part.dx ?? 0), y + (part.dy ?? 0)];
        const turn = part.angle ? `rotate(${part.angle.toFixed(1)} ${px.toFixed(1)} ${py.toFixed(1)})` : undefined;
        if (part.kind === 'text') {
          return (
            <text
              key={at}
              x={px.toFixed(1)}
              y={py.toFixed(1)}
              transform={turn}
              style={[
                part.colour ? `fill:${part.colour}` : '',
                part.outline ? `stroke:${part.outline}` : '',
                `font-size:${part.size ?? 13}px`,
                `text-anchor:${part.align ?? 'middle'}`,
              ]
                .filter(Boolean)
                .join(';')}
            >
              {part.text}
            </text>
          );
        }
        return (
          <image
            key={at}
            href={part.href}
            x={(px - part.width / 2).toFixed(1)}
            y={(py - part.height / 2).toFixed(1)}
            width={part.width}
            height={part.height}
            transform={turn}
          />
        );
      })}
    </g>
  );
}

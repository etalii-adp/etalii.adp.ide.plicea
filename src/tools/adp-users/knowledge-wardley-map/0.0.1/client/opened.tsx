/* What the diagram of a Wardley map looks like: the value chain from the user down, each component as far to the right
   as it is evolved, with a line to what it needs. */
import type { VNode } from 'preact';
import type { WardleyDocument } from '../document';
import {
  Arrow,
  DiagramRoom,
  Leads,
  LevelHead,
  NameField,
  Nothing,
  type Shown,
  type Together,
} from '../../../../../core/client/portal/tool/kit';
import { ItemLabel } from '../../../../ide/ide-links/0.0.1/client/public';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { viewWith, PLANE, STAGES, x, y, useWardley, toTheLeft } from './opened';

export const Wardley = (props: Shown<WardleyDocument> & { together?: Together }): VNode => {
  const { host, item, named, open, up } = props;
  const { diagram, controls, boxOf } = useWardley(props);
  const { doc, selecting, renaming } = diagram;
  if (!doc?.components.length && !doc?.notes?.length) {
    return (
      <Nothing says="This Wardley map has no components yet. The Toolbox adds one.">
        <LevelHead up={up} />
      </Nothing>
    );
  }
  const { components } = doc;

  return (
    <DiagramRoom
      shown={props}
      diagram={diagram}
      controls={controls}
      boxOf={boxOf}
      look="km-wardley"
      style={`width:${PLANE.width}px;height:${PLANE.height}px`}
    >
      <svg>
        <Arrow />
        <line class="ax" x1={PLANE.left} x2={PLANE.left} y1={PLANE.top - 14} y2={PLANE.bottom + 12} />
        <line class="ax" x1={PLANE.left} x2={PLANE.right + 20} y1={PLANE.bottom + 12} y2={PLANE.bottom + 12} />
        {[1, 2, 3].map(quarter => (
          <line class="ph" x1={x(quarter / 4)} x2={x(quarter / 4)} y1={PLANE.top} y2={PLANE.bottom + 12} />
        ))}
        {doc.needs.map(([from, to], i) =>
          components[from] && components[to] ? (
            <line
              key={i}
              x1={x(components[from].evolution)}
              y1={y(components[from].visibility)}
              x2={x(components[to].evolution)}
              y2={y(components[to].visibility)}
            />
          ) : (
            ''
          ),
        )}
        {components.map((component, i) =>
          component.evolving === undefined ? (
            ''
          ) : (
            <line
              key={'e' + i}
              class="ev"
              marker-end="url(#ar)"
              x1={x(component.evolution) + 8}
              y1={y(component.visibility)}
              x2={x(component.evolving) - 3}
              y2={y(component.visibility)}
            />
          ),
        )}
        <text x={PLANE.left - 12} y={PLANE.top - 20}>
          Value chain
        </text>
        <text x={PLANE.left - 8} y={PLANE.top + 4} text-anchor="end">
          Visible
        </text>
        <text x={PLANE.left - 8} y={PLANE.bottom + 4} text-anchor="end">
          Invisible
        </text>
      </svg>
      {STAGES.map((stage, i) => (
        <span
          class="km-phase"
          style={`left:${x(i / 4)}px;width:${(PLANE.right - PLANE.left) / 4}px;top:${PLANE.bottom + 22}px`}
        >
          {stage}
        </span>
      ))}
      {components.map((component, i) => (
        <div
          key={i}
          /* at the commodity end a name has no room to the right of its component */
          class={'kx km-comp' + (component.user ? ' user' : '') + (toTheLeft(component.evolution) ? ' left' : '')}
          style={`left:${x(component.evolution).toFixed(1)}px;top:${y(component.visibility).toFixed(1)}px`}
          data-move={i}
          data-item={component.id}
          onPointerDown={selecting.press(String(i))}
        >
          {component.user ? ico('user', 'c-blue') : <i class="km-dot"></i>}
          {renaming === String(i) ? (
            <NameField
              naming={diagram}
              element={String(i)}
              name={component.name}
              typed={controls.typed}
              look="kn km-edit"
            />
          ) : (
            <button
              class={'kn' + (selecting.on(String(i)) ? ' on' : '')}
              data-el={i}
              onDblClick={() => {
                controls.renames(String(i));
              }}
            >
              <ItemLabel host={host} item={item} linkKey={component.id} name={component.name} />
            </button>
          )}
          <Leads host={host} to={named(component.link)} open={open} short />
        </div>
      ))}
    </DiagramRoom>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ Wardley });

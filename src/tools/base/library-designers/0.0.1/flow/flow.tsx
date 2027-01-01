/* What the diagram of steps looks like. A step is dragged to another place of its grid, renamed with a double click,
   and led to another by a drag from the anchor at its right, or from anywhere on it with the way Relation. */
import type { VNode } from 'preact';
import {
  Arrow,
  DiagramRoom,
  LevelHead,
  NameField,
  Nothing,
  type Shown,
  type Together,
} from '../../../../../core/client/portal/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import type { FlowDocument } from './document';
import { stepElement } from './edits';
import { GRID, type NameLabel, placeX, placeY, TYPE_COLORS, useFlow } from './flow';

type FlowProps = Shown<FlowDocument> & { together?: Together };

const Flow = ({ label: Label, ...shown }: FlowProps & { label: NameLabel | undefined }): VNode => {
  const { host, item, up, pick, locked } = shown;
  const { diagram, controls, flow, arrows, boxOf, width, height, press, lead } = useFlow(shown);
  const { selecting, renaming, band } = diagram;
  if (!flow.nodes.length && !flow.notes?.length) {
    const called = host.hierarchy.kind(item.kind).label.toLowerCase();
    return (
      <Nothing says={`This ${called} has no steps yet. The Toolbox adds one.`}>
        <LevelHead up={up} />
      </Nothing>
    );
  }
  return (
    <DiagramRoom
      shown={shown}
      diagram={diagram}
      controls={controls}
      boxOf={boxOf}
      look="fw"
      style={`width:${width}px;height:${height}px`}
    >
      <svg>
        <Arrow />
        {arrows.map(({ element, d, on }) => (
          <g key={element}>
            <path class={on ? 'on' : ''} marker-end={on ? 'url(#ar-on)' : 'url(#ar)'} d={d} />
            {/* what the pointer selects an arrow by: a wider line along it that does not show */}
            <path
              class="fw-hit"
              data-el={element}
              d={d}
              onPointerDown={event => {
                event.stopPropagation();
              }}
              onClick={() => {
                pick(element);
              }}
            />
          </g>
        ))}
        {band ? <path class="band" marker-end="url(#ar-on)" d={band} /> : ''}
      </svg>
      {flow.nodes.map((step, at) => {
        const element = stepElement(at);
        return (
          <div
            key={step.id ?? at}
            class={'dn fw-step' + (step.f ? ` ${step.f}` : '') + (selecting.on(element) ? ' on' : '')}
            data-step={at}
            data-move={element}
            data-item={step.id}
            title={step.about}
            style={`left:${placeX(step)}px;top:${placeY(step)}px;width:${GRID.stepWidth}px;height:${GRID.stepHeight}px`}
            onPointerDown={press(at)}
          >
            <small>
              <span class={'sq c-' + TYPE_COLORS[step.t]}></span>
              {step.t}
              {step.f === 'err' ? ico('error', 'c-red') : ''}
            </small>
            {renaming === element ? (
              <NameField naming={diagram} element={element} name={step.n} typed={controls.typed} look="fw-edit" />
            ) : (
              <button
                type="button"
                class="fw-name"
                data-el={element}
                onDblClick={() => {
                  controls.renames(element);
                }}
              >
                {Label ? <Label host={host} item={item} linkKey={step.id} name={step.n} /> : step.n}
              </button>
            )}
            {locked ? null : (
              <span class="fw-anchor" title="Drag to the step that comes after this one" onPointerDown={lead(at)} />
            )}
          </div>
        );
      })}
    </DiagramRoom>
  );
};

/* the diagram of a tool that draws the names of its steps with this label */
export const flowOf =
  (label: NameLabel | undefined) =>
  (shown: FlowProps): VNode => <Flow {...shown} label={label} />;

/* What the diagram of an ontology model looks like: the entity types with their attributes, and the relations between
   them. An entity type is dragged to another place, renamed with a double click, as an attribute is, and related to
   another by a drag from the anchor at its right, or from anywhere on it with the way Relation. */
import type { VNode } from 'preact';
import { Arrow, DiagramRoom, LevelHead, NameField, Nothing } from '../../../../../core/client/portal/tool/kit';
import { ItemLabel } from '../../../../ide/ide-links/0.0.1/client/public';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { useOntology, viewWith, type OntologyProps } from './opened';

const Ontology = (shown: OntologyProps): VNode => {
  const { host, item, up, pick, locked } = shown;
  const { diagram, controls, types, relations, empty, boxOf, width, height, press, lead } = useOntology(shown);
  const { selecting, renaming, band } = diagram;
  const on = (element: string): string => (selecting.on(element) ? ' on' : '');
  if (empty) {
    return (
      <Nothing says="This model has no entity types yet. The Toolbox adds one.">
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
      look="om"
      style={`width:${width}px;height:${height}px`}
    >
      <svg>
        <Arrow />
        {relations.map(({ element, name, d, label }) => (
          <g key={element}>
            <path class={on(element)} marker-end={on(element) ? 'url(#ar-on)' : 'url(#ar)'} d={d} />
            {/* what the pointer selects a relation by: a wider line along it that does not show */}
            <path
              class="om-hit"
              data-el={element}
              d={d}
              onPointerDown={event => {
                event.stopPropagation();
              }}
              onClick={() => {
                pick(element);
              }}
            />
            <text
              class={on(element)}
              data-el={element}
              x={label.x}
              y={label.y}
              text-anchor="middle"
              onPointerDown={event => {
                event.stopPropagation();
              }}
              onClick={() => {
                pick(element);
              }}
            >
              {name}
            </text>
          </g>
        ))}
        {band ? <path class="band" marker-end="url(#ar-on)" d={band} /> : ''}
      </svg>
      {types.map(({ id, element, name, definedIn, attributes, box }) => (
        <div
          key={id}
          class={'en' + (definedIn ? ' ext' : '') + on(element)}
          data-type={id}
          data-move={element}
          data-item={id}
          data-el={element}
          title={definedIn && `Defined in ${definedIn}`}
          style={`left:${box.x}px;top:${box.y}px;height:${box.height}px`}
          onPointerDown={press(id)}
        >
          <b>
            {ico('shapes', 'c-purple')}
            {renaming === element ? (
              <NameField naming={diagram} element={element} name={name} typed={controls.typed} look="om-edit" />
            ) : (
              <button
                type="button"
                class="om-name"
                data-el={element}
                onDblClick={() => {
                  controls.renames(element);
                }}
              >
                <ItemLabel host={host} item={item} linkKey={id} name={name} />
              </button>
            )}
          </b>
          {attributes.map(attribute =>
            renaming === attribute.element ? (
              <NameField
                key={attribute.element}
                naming={diagram}
                element={attribute.element}
                name={attribute.name}
                typed={controls.typed}
                look="om-edit"
              />
            ) : (
              <button
                key={attribute.element}
                type="button"
                class={'om-attr' + (attribute.required ? ' req' : '') + on(attribute.element)}
                data-el={attribute.element}
                title={attribute.required ? 'Required' : undefined}
                onClick={() => {
                  pick(attribute.element);
                }}
                onDblClick={() => {
                  if (!definedIn) {
                    controls.renames(attribute.element);
                  }
                }}
              >
                <span>{`${attribute.name}: ${attribute.type}`}</span>
              </button>
            ),
          )}
          {locked ? null : (
            <span class="om-anchor" title="Drag to the entity type this one relates to" onPointerDown={lead(id)} />
          )}
        </div>
      ))}
    </DiagramRoom>
  );
};

/* the tool, drawn with this template */
export const view = viewWith(shown => <Ontology {...shown} />);

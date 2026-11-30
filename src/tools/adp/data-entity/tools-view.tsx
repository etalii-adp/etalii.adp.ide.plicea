/* What the designer of one entity type looks like: its attributes, each with a name, a data type and whether it is
   required, and the relations it takes part in. */
import type { VNode } from 'preact';
import { ico } from '../../../common/icons.tsx';
import type { Item, Relation } from '../../../ide/types';
import { Add, Remove, Required, ToolBar } from '../../../ide/tools/shared.tsx';

/* an attribute as the designer shows it */
export interface Attribute {
  name: string;
  type: string;
  required: boolean;
}
/* what the designer asks for: an attribute is named by its place */
export interface EntityActions {
  name: (at: number, name: string) => void;
  type: (at: number, type: string) => void;
  required: (at: number, on: boolean) => void;
  remove: (at: number) => void;
  add: () => void;
  open: (item: Item) => void;
  diagram: () => void;
}

/* model is the model the entity type is in; types are the data types an attribute can have; locked says that nothing
   can be changed, and original is the entity type a reference stands for */
export const Entity = ({
  item,
  model,
  attributes,
  types,
  locked,
  original,
  relations,
  on,
}: {
  item: Item;
  model: Item;
  attributes: readonly Attribute[];
  types: readonly string[];
  locked: boolean;
  original: Item | undefined;
  relations: readonly Relation[];
  on: EntityActions;
}): VNode => (
  <div class="tool">
    <ToolBar item={item}>
      <span>{`${attributes.length} attributes · in ${model.name}`}</span>
      {item.definedIn ? (
        <span class="chip">
          {ico('link')}
          {`Reference to ${item.definedIn}`}
        </span>
      ) : (
        ''
      )}
      <span class="sp"></span>
      <button class="btn" style="height:24px" id="e-dia" onClick={on.diagram}>
        {ico('graph', 'c-purple')}Show in Diagram
      </button>
    </ToolBar>
    <div class="scroll">
      <table class="grid">
        <thead>
          <tr>
            <th>Attribute</th>
            <th>Data type</th>
            <th>Required</th>
            <th></th>
          </tr>
        </thead>
        {/* with an attribute more or less, every row is made anew: what had the focus is gone with its row, and is not
            the same control of another attribute */}
        <tbody key={attributes.length}>
          {attributes.map((attribute, i) => (
            <tr>
              <td>
                <input
                  class="in mono cell"
                  data-i={i}
                  data-f="n"
                  value={attribute.name}
                  aria-label="Attribute name"
                  disabled={locked}
                  onChange={event => on.name(i, event.currentTarget.value)}
                />
              </td>
              <td>
                <select
                  class="in mono cell"
                  data-i={i}
                  data-f="t"
                  aria-label="Data type"
                  value={attribute.type}
                  disabled={locked}
                  onChange={event => on.type(i, event.currentTarget.value)}
                >
                  {[...new Set([attribute.type, ...types])].map(option => (
                    <option>{option}</option>
                  ))}
                </select>
              </td>
              <td>
                <Required
                  at={i}
                  mark={{ 'data-f': 'r' }}
                  on={attribute.required}
                  locked={locked}
                  change={on.required}
                />
              </td>
              <td>
                <Remove at={i} what="attribute" locked={locked} remove={on.remove} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div style="padding:8px 10px">
        {locked ? (
          original ? (
            <button class="lnk" data-ent={original.id} onClick={() => on.open(original)}>
              {ico('shapes', 'c-purple')}
              {`Open ${item.name} in ${item.definedIn}`}
            </button>
          ) : (
            ''
          )
        ) : (
          <Add id="e-add" what="Attribute" add={on.add} />
        )}
      </div>
      {relations.length ? (
        <table class="grid">
          <thead>
            <tr>
              <th>Relation</th>
              <th>From</th>
              <th>To</th>
            </tr>
          </thead>
          <tbody>
            {relations.map(relation => (
              <tr>
                <td class="mono">{relation[2]}</td>
                {[relation[0], relation[1]].map(entity => (
                  <td>
                    <button class="lnk" data-ent={entity.id} onClick={() => on.open(entity)}>
                      {ico(entity.icon || 'shapes', 'c-purple')}
                      {entity.name}
                    </button>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        ''
      )}
    </div>
  </div>
);

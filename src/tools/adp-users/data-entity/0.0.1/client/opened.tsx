/* What the designer of one entity type looks like: its attributes, each with a name, a data type and whether it is
   required, and the relations it takes part in. */
import type { VNode } from 'preact';
import { Dropdown, Add, Remove, Required, type Item, type Relation } from '../../../../../core/client/portal/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { viewWith, type Attribute, type EntityActions } from './opened';
import { nonEmpty } from '../../../../../core/platform/present';

/* types are the data types an attribute can have; locked says that nothing can be changed, and original is the entity
   type a reference stands for */
export const Entity = ({
  item,
  attributes,
  types,
  locked,
  original,
  relations,
  on,
}: {
  item: Item;
  attributes: readonly Attribute[];
  types: readonly string[];
  locked: boolean;
  original: Item | undefined;
  relations: readonly Relation[];
  on: EntityActions;
}): VNode => (
  <div class="tool">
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
                  onChange={event => {
                    on.name(i, event.currentTarget.value);
                  }}
                />
              </td>
              <td>
                <Dropdown
                  class="mono cell"
                  data-i={i}
                  data-f="t"
                  aria-label="Data type"
                  value={attribute.type}
                  disabled={locked}
                  onChange={event => {
                    on.type(i, event.currentTarget.value);
                  }}
                >
                  {[...new Set([attribute.type, ...types])].map(option => (
                    <option>{option}</option>
                  ))}
                </Dropdown>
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
            <button
              class="lnk"
              data-ent={original.id}
              onClick={() => {
                on.open(original);
              }}
            >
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
                    <button
                      class="lnk"
                      data-ent={entity.id}
                      onClick={() => {
                        on.open(entity);
                      }}
                    >
                      {ico(nonEmpty(entity.icon) ?? 'shapes', 'c-purple')}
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

/* the tool, drawn with this template */
export const view = viewWith({ Entity });

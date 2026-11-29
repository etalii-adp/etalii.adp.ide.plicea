/* What the designer of form-based settings looks like: sections, and in each a line per setting with the control its
   type gets. */
import type { VNode } from 'preact';
import { ico } from '../../common/icons.tsx';
import { KINDS } from '../kinds';
import { slug } from '../model';
import type { DeepReadonly, FormDocument, FormField, Item } from '../types';
import { ToolBar } from './shared.tsx';

/* The control of one setting. id is what the control is called on the page; item gives the item a reference names, and
   open opens it. */
const Control = ({
  field,
  id,
  locked,
  item,
  open,
}: {
  field: DeepReadonly<FormField>;
  id: string;
  locked: boolean;
  item: (id: string) => Item | undefined;
  open: (item: Item) => void;
}): VNode => {
  if (field[1] === 'sel')
    return (
      <select class="in" id={id} value={field[2]} disabled={locked}>
        <option>{field[2]}</option>
        <option>Other…</option>
      </select>
    );
  if (field[1] === 'area') return <textarea class="in" id={id} rows={4} disabled={locked} value={field[2]} />;
  if (field[1] === 'tog')
    return (
      <span>
        <input type="checkbox" id={id} checked={field[2]} disabled={locked} />
      </span>
    );
  if (field[1] === 'chips')
    return (
      <span class="chips" id={id}>
        {field[2].map(choice => (
          <span class="chip">{choice}</span>
        ))}
        <button class="chip" type="button" data-nyi="Add">
          {ico('plus')}
        </button>
      </span>
    );
  if (field[1] === 'ref') {
    const referred = item(field[3]);
    return (
      <button
        type="button"
        class="lnk"
        id={id}
        data-ref={referred ? referred.id : ''}
        onClick={() => {
          if (referred) open(referred);
        }}
      >
        {referred ? ico(referred.icon || KINDS[referred.kind].icon, 'c-' + KINDS[referred.kind].colour) : ''}
        {field[2]}
      </button>
    );
  }
  if (field[1] === 'secret')
    return (
      <span class="mono" id={id} style="display:flex;gap:6px;align-items:center;color:var(--muted)">
        {ico('lock')}
        {field[2]}
      </span>
    );
  return (
    <input
      class={'in' + (field[1] === 'mono' ? ' mono' : '')}
      id={id}
      value={field[2]}
      inputmode={field[1] === 'num' ? 'decimal' : undefined}
      style={field[1] === 'num' ? 'max-width:120px' : undefined}
      disabled={locked}
    />
  );
};

export const Form = ({
  item,
  sections,
  locked,
  itemOf,
  open,
}: {
  item: Item;
  sections: DeepReadonly<FormDocument['sections']>;
  locked: boolean;
  itemOf: (id: string) => Item | undefined;
  open: (item: Item) => void;
}): VNode => {
  /* the settings are counted through the sections, so that no two controls are called the same */
  let at = 0;
  return (
    <div class="tool">
      <ToolBar item={item} />
      <div class="scroll">
        <div class="form">
          {sections.map(([title, fields]) => (
            <>
              <h3>{title}</h3>
              {fields.map(field => (
                <div class="fl">
                  <span>{field[0]}</span>
                  <Control
                    field={field}
                    id={'f' + at++ + '-' + slug(field[0])}
                    locked={locked}
                    item={itemOf}
                    open={open}
                  />
                </div>
              ))}
            </>
          ))}
        </div>
      </div>
    </div>
  );
};

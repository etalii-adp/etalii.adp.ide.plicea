/* What the designer of form-based settings looks like: sections, and in each a line per setting with the control its
   kind gets. */
import type { VNode } from 'preact';
import { Add, Dropdown, type Item, type Shown } from '../../../../../core/client/portal/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import type { FormDocument } from './document';
import { type DrawnField, useForm } from './form';

/* the words of a list, each taken away with its cross, and a field that adds one */
const Words = ({ one }: { one: DrawnField }): VNode => (
  <span class="chips" id={one.id}>
    {one.field[1] === 'chips'
      ? one.field[2].map((word, at) => (
          <span class="chip">
            {word}
            {one.locked ? null : (
              <button
                type="button"
                class="ld-x"
                title={`Remove ${word}`}
                onClick={() => {
                  one.without(at);
                }}
              >
                {ico('x')}
              </button>
            )}
          </span>
        ))
      : null}
    {one.locked ? null : (
      <input
        class="in ld-word"
        placeholder="Add"
        aria-label={`Add to ${one.field[0]}`}
        value=""
        onChange={event => {
          one.withWord(event.currentTarget.value);
          event.currentTarget.value = '';
        }}
      />
    )}
  </span>
);
/* the item a reference names, which a click opens, and the list another is chosen from */
const Reference = ({
  one,
  icon,
  open,
}: {
  one: DrawnField;
  icon: (item: Item) => VNode;
  open: (item: Item) => void;
}): VNode => {
  const { item } = one;
  return (
    <span class="ld-ref">
      {item ? (
        <button
          type="button"
          class="lnk"
          data-ref={item.id}
          onClick={() => {
            open(item);
          }}
        >
          {icon(item)}
          {item.name}
        </button>
      ) : (
        <span class={one.text ? 'bad' : 'ld-none'}>{one.text ? `${one.text} is not here` : 'No item yet'}</span>
      )}
      {one.locked || !one.on ? null : (
        <Dropdown
          id={one.id}
          aria-label={`Item for ${one.field[0]}`}
          value={item?.id ?? ''}
          onChange={event => {
            one.choose(event.currentTarget.value);
          }}
        >
          {item ? null : <option value="">Choose an item</option>}
          {one.items().map(([id, name]) => (
            <option value={id}>{name}</option>
          ))}
        </Dropdown>
      )}
    </span>
  );
};
/* the control of one setting */
const Control = ({
  one,
  icon,
  open,
}: {
  one: DrawnField;
  icon: (item: Item) => VNode;
  open: (item: Item) => void;
}): VNode => {
  const { field, id, text, locked, set } = one;
  const named = { id, disabled: locked, 'aria-label': field[0] };
  switch (field[1]) {
    case 'sel':
      if (field[3]?.length) {
        return (
          <Dropdown
            {...named}
            value={text}
            onChange={event => {
              set(event.currentTarget.value);
            }}
          >
            {[...new Set([text, ...field[3]])].map(option => (
              <option value={option}>{option || 'Not chosen'}</option>
            ))}
          </Dropdown>
        );
      }
      break;
    case 'area':
      return (
        <textarea
          class="in"
          {...named}
          rows={4}
          value={text}
          onChange={event => {
            set(event.currentTarget.value);
          }}
        />
      );
    case 'tog':
      return (
        <span>
          <input
            type="checkbox"
            {...named}
            checked={field[2]}
            onChange={event => {
              set(event.currentTarget.checked ? 'Yes' : 'No');
            }}
          />
        </span>
      );
    case 'chips':
      return <Words one={one} />;
    case 'ref':
      return <Reference one={one} icon={icon} open={open} />;
    default:
  }
  const input = (
    <input
      class={
        'in' + (field[1] === 'mono' || field[1] === 'secret' ? ' mono' : '') + (field[1] === 'num' ? ' ld-num' : '')
      }
      {...named}
      value={text}
      inputmode={field[1] === 'num' ? 'decimal' : undefined}
      placeholder={field[1] === 'secret' ? 'Where it is kept, never the secret itself' : undefined}
      onChange={event => {
        set(event.currentTarget.value);
      }}
    />
  );
  return field[1] === 'secret' ? (
    <span class="ld-with">
      {ico('lock')}
      {input}
    </span>
  ) : one.color ? (
    <span class="ld-with">
      <input
        type="color"
        class="ld-color"
        aria-label={`Color of ${field[0]}`}
        value={one.color}
        disabled={locked}
        onChange={event => {
          set(event.currentTarget.value);
        }}
      />
      {input}
    </span>
  ) : (
    input
  );
};

export const Form = (props: Shown<FormDocument>): VNode => {
  const { sections, locked, addSection, open, icon } = useForm(props);
  return (
    <div class="tool">
      <div class="scroll">
        <div class="form ld-form">
          {sections.length ? null : (
            <div class="hint">Nothing is set yet. Add a section, or a setting from the Toolbox.</div>
          )}
          {sections.map(section => (
            <>
              <h3>
                <button
                  type="button"
                  class={'ld-title' + (section.on ? ' on' : '')}
                  data-el={section.element}
                  aria-pressed={section.on}
                  onClick={section.pick}
                >
                  {section.title}
                </button>
              </h3>
              {section.fields.map(one => (
                <div class={'fl ld-line' + (one.on ? ' on' : '')} data-el={one.element} onFocusIn={one.pick}>
                  <button type="button" class="ld-label" aria-pressed={one.on} onClick={one.pick}>
                    {one.field[0]}
                  </button>
                  <Control one={one} icon={icon} open={open} />
                </div>
              ))}
              {locked ? null : (
                <button type="button" class="ld-add" onClick={section.add}>
                  {ico('plus')}
                  Add Setting
                </button>
              )}
            </>
          ))}
          {locked ? null : (
            <div>
              <Add id="ld-section" what="Section" add={addSection} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

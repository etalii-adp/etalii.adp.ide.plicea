/* A field of the properties that searches, and one that is typed in. */
import { Dropdown } from '../../../../../core/client/portal/tool/kit';
import type { PropField, PropMany } from '../../../../../core/client/portal/tool/kit';
import type { VNode } from 'preact';
import { DIFFERS, SHOWN, leafOf, pathOf, popAt, useSeek } from './window-shared';
import { ico } from '../../../ide-symbols/0.0.1/client/public';

export const Seek = (props: { control: PropField; label: string }): VNode => {
  const {
    open,
    setOpen,
    typed,
    type,
    at,
    go,
    where,
    place,
    box,
    options,
    chosen,
    found,
    shown,
    choose,
    control,
    label,
  } = useSeek(props);

  return (
    <span class="pseek" ref={box}>
      <button
        class="in"
        data-f={label}
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={chosen?.[1] ?? control.field}
        disabled={control.lock}
        data-differs={control.differs ? '' : undefined}
        onClick={() => {
          type('');
          go(
            Math.max(
              0,
              options.findIndex(([value]) => value === control.field),
            ),
          );
          place(popAt(box.current));
          setOpen(!open);
        }}
      >
        {control.differs ? DIFFERS : chosen ? leafOf(chosen[1]) : control.field}
      </button>
      {open ? (
        <span class="pseek-pop" style={where}>
          <input
            class="in"
            data-seek={label}
            aria-label={control.seek}
            placeholder={control.seek}
            value={typed}
            ref={input => input?.focus({ preventScroll: true })}
            onInput={event => {
              type(event.currentTarget.value);
              go(0);
            }}
            onKeyDown={event => {
              if (event.key === 'Escape') {
                event.stopPropagation();
                setOpen(false);
              } else if (event.key === 'ArrowDown') {
                event.preventDefault();
                go(Math.min(at + 1, shown.length - 1));
              } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                go(Math.max(at - 1, 0));
              } else if (event.key === 'Enter') {
                event.preventDefault();
                const one = shown[at];
                if (one) {
                  choose(one[0]);
                }
              }
            }}
          />
          <span class="pseek-list" role="listbox" aria-label={label}>
            {shown.map(([value, name], index) => (
              <span
                role="option"
                aria-selected={value === control.field}
                class={'mi' + (index === at ? ' on' : '')}
                data-value={value}
                title={name}
                onPointerDown={event => {
                  event.preventDefault();
                  choose(value);
                }}
              >
                <span class="pseek-name">{leafOf(name)}</span>
                {pathOf(name) ? <small class="pseek-path">{pathOf(name)}</small> : null}
              </span>
            ))}
            {found.length > SHOWN ? (
              <span class="pseek-more">{`${found.length - SHOWN} more: type to find them`}</span>
            ) : !found.length ? (
              <span class="pseek-more">{`Nothing is called "${typed.trim()}"`}</span>
            ) : null}
          </span>
        </span>
      ) : null}
    </span>
  );
};

/* a field of a part of a tool: what was typed or chosen is told once the field is left or Enter is pressed. One of
   several things that differ holds nothing and says so: a list names it as what is chosen, without offering it */
export const Field = ({ control, label }: { control: PropField; label: string }): VNode => (
  <span>
    {control.tick ? (
      <input
        type="checkbox"
        data-f={label}
        aria-label={label}
        checked={!!control.field}
        disabled={control.lock}
        onChange={event => {
          control.set(event.currentTarget.checked ? 'true' : '');
        }}
      />
    ) : control.options ? (
      <Dropdown
        data-f={label}
        aria-label={label}
        value={control.differs ? '' : control.field}
        disabled={control.lock}
        data-differs={control.differs ? '' : undefined}
        onChange={event => {
          control.set(event.currentTarget.value);
        }}
      >
        {control.differs ? (
          <option value="" disabled hidden>
            {DIFFERS}
          </option>
        ) : null}
        {control.options.map(([value, name]) => (
          <option value={value}>{name}</option>
        ))}
      </Dropdown>
    ) : control.long ? (
      <textarea
        class="in"
        data-f={label}
        aria-label={label}
        rows={3}
        value={control.field}
        disabled={control.lock}
        onChange={event => {
          control.set(event.currentTarget.value.trim());
        }}
      />
    ) : control.unit ? (
      /* a number counted in a unit says the unit at the end of its field */
      <span class="punit">
        <Input control={control} label={label} />
        <small>{control.unit}</small>
      </span>
    ) : (
      <Input control={control} label={label} />
    )}
  </span>
);

/* a field typed into: a text, a number, a date or a date and a time */
const Input = ({ control, label }: { control: PropField; label: string }): VNode => (
  <input
    class="in"
    /* oxlint-disable-next-line typescript/no-unnecessary-type-assertion -- Preact's types take one kind of field, never a choice of them; the rule cannot read those types */
    type={(control.input ?? 'text') as 'text'}
    min={control.min}
    max={control.max}
    step={control.step ?? (control.input === 'number' ? 'any' : undefined)}
    data-f={label}
    aria-label={label}
    value={control.differs ? '' : control.field}
    placeholder={control.differs ? DIFFERS : control.hint}
    data-differs={control.differs ? '' : undefined}
    disabled={control.lock}
    onChange={event => {
      control.set(event.currentTarget.value.trim());
    }}
  />
);

/* several things, each with a button that takes it away, and a list to add another from */
export const Many = ({ control, label }: { control: PropMany; label: string }): VNode => (
  <span class="pmany" data-f={label}>
    {control.many.map(([value, name]) => (
      <span class="chip">
        {name}
        {control.lock ? (
          ''
        ) : (
          <button
            class="ib"
            title={`Remove ${name}`}
            data-out={value}
            onClick={() => {
              control.remove(value);
            }}
          >
            {ico('x')}
          </button>
        )}
      </span>
    ))}
    {control.lock || !control.options.length ? (
      ''
    ) : (
      <Dropdown
        aria-label={`Add to ${label}`}
        value=""
        onChange={event => {
          if (event.currentTarget.value) {
            control.add(event.currentTarget.value);
          }
        }}
      >
        <option value="">Add</option>
        {control.options.map(([value, name]) => (
          <option value={value}>{name}</option>
        ))}
      </Dropdown>
    )}
  </span>
);

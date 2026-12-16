/* What the Properties tool window looks like: a head that says what the sheet is of, and groups of rows, each a label
   with a text or a control. */
import { Fragment, type VNode } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { ico } from '../../ide-symbols/client/public';
import { page } from './reach';
import type {
  Item,
  PropAction,
  PropActions,
  PropControl,
  PropField,
  PropGroup,
  PropMany,
  PropSheet,
  PropSlider,
  PropStepper,
  PropSwatches,
  ViewMode,
} from '../../../../core/client/common/tool/kit';

/* what a field says where the things it is of do not have the same */
const DIFFERS = 'Differs';
/* the most options a searched list shows at once: the rest are found by typing more */
const SHOWN = 100;
/* A list of options that is searched (seek): a button that says what is chosen, which opens on a box that finds options
   by what they are called, any word in any order, and the list of those found under it. Up and Down go through what is
   found, Enter chooses it, Escape and leaving it close it without a change. */
/* An option of a long list may say where it belongs, as "Military Combatant / Surface Combatant / Battleship (CLBB--)":
   it is shown by its last part, with the parts before it smaller under it, and found by all of them. */
const PATH = ' / ';
const leafOf = (name: string): string =>
  name.includes(PATH) ? name.slice(name.lastIndexOf(PATH) + PATH.length) : name;
const pathOf = (name: string): string => (name.includes(PATH) ? name.slice(0, name.lastIndexOf(PATH)) : '');

/* the most room a searched list takes: its box and the list under it */
const POP_ROOM = 320;
/* where a searched list stands: under its button, or over it where there is no room under it, as wide as the button
   but never less than the list's least width */
const popAt = (button: Element | null): string => {
  if (!button) return '';
  const r = button.getBoundingClientRect();
  const width = Math.max(r.width, 220);
  const left = Math.max(4, Math.min(r.left, innerWidth - width - 4));
  const below = innerHeight - r.bottom;
  const up = below < POP_ROOM && r.top > below;
  return `left:${left}px;width:${width}px;max-height:${Math.max(120, (up ? r.top : below) - 8)}px;${
    up ? `bottom:${innerHeight - r.top + 2}px` : `top:${r.bottom + 2}px`
  }`;
};
const Seek = ({ control, label }: { control: PropField; label: string }): VNode => {
  const [open, setOpen] = useState(false);
  const [typed, type] = useState('');
  const [at, go] = useState(0);
  /* where the list stands on the page: it is fixed there, over every panel, rather than inside the Properties, which
     would cut it off (and scroll to show it) where it reaches past their bottom */
  const [where, place] = useState('');
  const box = useRef<HTMLSpanElement>(null);
  const options = control.options ?? [];
  const chosen = options.find(([value]) => value === control.field);
  const words = typed.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const found = words.length
    ? options.filter(([, name]) => words.every(word => name.toLowerCase().includes(word)))
    : options;
  const shown = found.slice(0, SHOWN);
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent): void => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    /* the list is fixed on the page, so it follows its field when a box that holds the field is scrolled (as the
       Properties, also by the browser when the field is focused), and closes once the field is out of sight; a scroll
       of anything else, as a table beside the Properties, leaves it where it is */
    const moved = (event: Event): void => {
      const scrolled = event.target instanceof Document ? event.target.documentElement : event.target;
      const field = box.current;
      if (!(scrolled instanceof Node) || !field || scrolled === field || !scrolled.contains(field)) return;
      const r = field.getBoundingClientRect();
      const seen = scrolled instanceof Element ? scrolled.getBoundingClientRect() : null;
      const out =
        r.height === 0 ||
        r.bottom < 0 ||
        r.top > innerHeight ||
        (!!seen && (r.bottom < seen.top || r.top > seen.bottom));
      if (out) setOpen(false);
      else place(popAt(field));
    };
    const shut = (): void => setOpen(false);
    addEventListener('pointerdown', away, true);
    addEventListener('scroll', moved, true);
    addEventListener('resize', shut);
    return () => {
      removeEventListener('pointerdown', away, true);
      removeEventListener('scroll', moved, true);
      removeEventListener('resize', shut);
    };
  }, [open]);
  const choose = (value: string): void => {
    setOpen(false);
    if (value !== control.field) control.set(value);
  };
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
                if (one) choose(one[0]);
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
const Field = ({ control, label }: { control: PropField; label: string }): VNode => (
  <span>
    {control.tick ? (
      <input
        type="checkbox"
        data-f={label}
        aria-label={label}
        checked={!!control.field}
        disabled={control.lock}
        onChange={event => control.set(event.currentTarget.checked ? 'true' : '')}
      />
    ) : control.options ? (
      <select
        class="in"
        data-f={label}
        aria-label={label}
        value={control.differs ? '' : control.field}
        disabled={control.lock}
        data-differs={control.differs ? '' : undefined}
        onChange={event => control.set(event.currentTarget.value)}
      >
        {control.differs ? (
          <option value="" disabled hidden>
            {DIFFERS}
          </option>
        ) : null}
        {control.options.map(([value, name]) => (
          <option value={value}>{name}</option>
        ))}
      </select>
    ) : control.long ? (
      <textarea
        class="in"
        data-f={label}
        aria-label={label}
        rows={3}
        value={control.field}
        disabled={control.lock}
        onChange={event => control.set(event.currentTarget.value.trim())}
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
/* a field typed into: a text, a number or a date and a time */
const Input = ({ control, label }: { control: PropField; label: string }): VNode => (
  <input
    class="in"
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
    onChange={event => control.set(event.currentTarget.value.trim())}
  />
);
/* several things, each with a button that takes it away, and a list to add another from */
const Many = ({ control, label }: { control: PropMany; label: string }): VNode => (
  <span class="pmany" data-f={label}>
    {control.many.map(([value, name]) => (
      <span class="chip">
        {name}
        {control.lock ? (
          ''
        ) : (
          <button class="ib" title={`Remove ${name}`} data-out={value} onClick={() => control.remove(value)}>
            {ico('x')}
          </button>
        )}
      </span>
    ))}
    {control.lock || !control.options.length ? (
      ''
    ) : (
      <select
        class="in"
        aria-label={`Add to ${label}`}
        value=""
        onChange={event => {
          if (event.currentTarget.value) control.add(event.currentTarget.value);
        }}
      >
        <option value="">Add</option>
        {control.options.map(([value, name]) => (
          <option value={value}>{name}</option>
        ))}
      </select>
    )}
  </span>
);
/* a palette: each colour a button in that colour, of which the one that is picked stays pressed; none is where the
   things it is of differ, which it says */
const Swatches = ({ control, label }: { control: PropSwatches; label: string }): VNode => (
  <span
    class="pswatch"
    data-f={label}
    role="group"
    aria-label={control.differs ? `${label}: ${DIFFERS.toLowerCase()}` : label}
    title={control.differs ? DIFFERS : undefined}
    data-differs={control.differs ? '' : undefined}
  >
    {control.swatches.map(([value, name, css]) => (
      <button
        class={'sw' + (!control.differs && control.swatch === value ? ' on' : '')}
        data-sw={value}
        title={name}
        aria-label={name}
        aria-pressed={!control.differs && control.swatch === value}
        disabled={control.lock}
        style={`--sw:${css}`}
        onClick={() => control.set(value)}
      />
    ))}
  </span>
);
/* a number between two bounds: the slider shows what it holds while it is dragged, and tells it once it is let go */
const Slider = ({ control, label }: { control: PropSlider; label: string }): VNode => {
  const [held, hold] = useState<number | null>(null);
  const shown = held ?? control.slider.value;
  const said =
    control.slider.unset && held === null
      ? 'Not set'
      : (control.slider.step < 1 ? shown.toFixed(2) : String(shown)) + (control.slider.unit ?? '');
  return (
    <span class="pslider" data-f={label}>
      <input
        type="range"
        aria-label={label}
        min={control.slider.min}
        max={control.slider.max}
        step={control.slider.step}
        value={shown}
        disabled={control.lock}
        onInput={event => hold(Number(event.currentTarget.value))}
        onChange={event => {
          hold(null);
          control.slider.set(Number(event.currentTarget.value));
        }}
      />
      <output>{said}</output>
    </span>
  );
};
/* a value stepped through a list: − at the left of the value it holds and + at its right */
const Stepper = ({ control, label }: { control: PropStepper; label: string }): VNode => {
  const at = control.among.indexOf(control.stepper);
  const go = (by: number): void => {
    const to =
      at < 0 ? (by > 0 ? 0 : control.among.length - 1) : Math.min(control.among.length - 1, Math.max(0, at + by));
    if (to !== at && control.among[to] !== undefined) control.set(control.among[to]);
  };
  return (
    <span class="pstep" data-f={label}>
      <button
        class="ib"
        title="Less"
        aria-label={`Less ${label}`}
        disabled={control.lock || at <= 0}
        onClick={() => go(-1)}
      >
        −
      </button>
      <output>{control.say ?? control.stepper}</output>
      <button
        class="ib"
        title="More"
        aria-label={`More ${label}`}
        disabled={control.lock || at >= control.among.length - 1}
        onClick={() => go(1)}
      >
        +
      </button>
    </span>
  );
};
const Action = ({ control }: { control: PropAction }): VNode => (
  <span>
    <button class="btn" data-act={control.action} onClick={control.run}>
      {ico(control.icon)}
      {control.action}
    </button>
  </span>
);

/* a control in place of a text, for the rows of an item or of a part of a tool that can be changed */
const Control = ({
  control,
  label,
  item,
  on,
}: {
  control: PropControl;
  label: string;
  item: Item;
  on: PropActions;
}): VNode => {
  if ('field' in control)
    return control.seek && control.options && !control.tick ? (
      <Seek control={control} label={label} />
    ) : (
      <Field control={control} label={label} />
    );
  if ('many' in control) return <Many control={control} label={label} />;
  if ('swatch' in control) return <Swatches control={control} label={label} />;
  if ('slider' in control) return <Slider control={control} label={label} />;
  if ('stepper' in control) return <Stepper control={control} label={label} />;
  if ('action' in control) return <Action control={control} />;
  if ('name' in control)
    return (
      <span>
        <input
          class="in"
          id="p-name"
          value={item.name}
          aria-label="Name"
          disabled={control.lock}
          onChange={event => on.rename(event.currentTarget)}
        />
      </span>
    );
  if ('icon' in control)
    return (
      <span>
        <button
          class="tbtn"
          id="p-icon"
          style="height:22px;margin-left:-8px"
          disabled={control.lock}
          onClick={event => on.icon(event.currentTarget)}
        >
          {ico(item.icon || page()!.kinds.of[item.kind].icon, 'c-' + page()!.kinds.colour(item))}
          {item.icon ? 'Custom' : 'Default'}
        </button>
      </span>
    );
  if ('mode' in control)
    return (
      <span>
        <select
          class="in"
          id="p-mode"
          aria-label="View as"
          value={page()!.properties.modeOf(item)}
          onChange={event => on.mode(event.currentTarget.value as ViewMode)}
        >
          <option value="logical">Logical Structure</option>
          <option value="files">File System</option>
        </select>
      </span>
    );
  if ('all' in control)
    return (
      <span>
        <input
          type="checkbox"
          id="p-all"
          aria-label="Show all files"
          checked={page()!.properties.showAll(item)}
          disabled={page()!.properties.modeOf(item) !== 'files'}
          onChange={event => on.all(event.currentTarget.checked)}
        />
      </span>
    );
  return (
    <span>
      <select
        class="in mono"
        id="p-ref"
        aria-label="Branch or tag"
        value={item.link?.ref}
        onChange={event => on.ref(event.currentTarget.value)}
      >
        {page()!
          .properties.refsOf(item)
          .map(ref => (ref ? <option>{ref}</option> : <option value="">{page()!.properties.asCheckedOut}</option>))}
      </select>
    </span>
  );
};

/* a text; an id wraps, and a path or a commit hash is set in the monospaced font */
const Text = ({ text, red }: { text: string; red?: boolean | number }): VNode => (
  <span>
    <span
      class={
        'v' +
        (red ? ' red' : '') +
        (/^[0-9a-z]{25}$/.test(text) ? ' mono wrap' : /[\/@]|^[a-f0-9]{7}$/.test(text) ? ' mono' : '')
      }
      title={text}
    >
      {text}
    </span>
  </span>
);

/* item is the selected item, which the controls of a sheet are about */
export const Properties = ({ sheet, item, on }: { sheet: PropSheet; item: Item; on: PropActions }): VNode => (
  <>
    <div class="pg-head">
      {ico(sheet.icon, 'c-' + (sheet.colour || 'muted'))}
      <b>{sheet.title}</b>
      <small>{sheet.subtitle}</small>
    </div>
    <div class="pgrid">
      {sheet.groups
        .filter((group): group is PropGroup => !!group)
        .map(([title, rows]) => (
          /* each group and row by its title and label, so that a field stays the element it is while the sheet is
             drawn again, also where rows come and go around it (FR-020) */
          <Fragment key={title}>
            <div class="pc">{title}</div>
            {rows.map(([label, value, red, back]) => {
              const shown =
                typeof value === 'string' ? (
                  <Text text={value} red={red} />
                ) : (
                  <Control control={value} label={label} item={item} on={on} />
                );
              return (
                <div class="pr" key={label}>
                  <span>
                    <span class="v" title={label}>
                      {label}
                    </span>
                  </span>
                  {back ? (
                    <span class="pback">
                      {shown}
                      <button class="ib" title="Take back" aria-label={`Take back ${label}`} onClick={back}>
                        {ico('undo')}
                      </button>
                    </span>
                  ) : (
                    shown
                  )}
                </div>
              );
            })}
          </Fragment>
        ))}
    </div>
  </>
);

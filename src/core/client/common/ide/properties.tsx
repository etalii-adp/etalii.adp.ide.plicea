/* What the Properties tool window looks like: a head that says what the sheet is of, and groups of rows, each a label
   with a text or a control. */
import { Fragment, type VNode } from 'preact';
import { useState } from 'preact/hooks';
import { ico } from '../icons.tsx';
import { iconColour, KINDS } from './kinds';
import { AS_CHECKED_OUT, modeOf, refsOf, showAll } from './model';
import type {
  Item,
  PropAction,
  PropControl,
  PropField,
  PropGroup,
  PropMany,
  PropSheet,
  PropSlider,
  PropStepper,
  PropSwatches,
  ViewMode,
} from './types';

/* what the controls of a sheet ask for; the name and the icon get their element, for what was typed and for where the
   icon picker goes */
export interface PropActions {
  rename: (field: HTMLInputElement) => void;
  icon: (button: HTMLElement) => void;
  mode: (mode: ViewMode) => void;
  all: (on: boolean) => void;
  ref: (ref: string) => void;
}

/* what a field says where the things it is of do not have the same */
const DIFFERS = 'Differs';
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
    ) : (
      <input
        class="in"
        data-f={label}
        aria-label={label}
        value={control.differs ? '' : control.field}
        placeholder={control.differs ? DIFFERS : undefined}
        data-differs={control.differs ? '' : undefined}
        disabled={control.lock}
        onChange={event => control.set(event.currentTarget.value.trim())}
      />
    )}
  </span>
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
  const said = control.slider.step < 1 ? shown.toFixed(2) : String(shown);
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
  if ('field' in control) return <Field control={control} label={label} />;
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
          {ico(item.icon || KINDS[item.kind].icon, 'c-' + iconColour(item))}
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
          value={modeOf(item)}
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
          checked={showAll(item)}
          disabled={modeOf(item) !== 'files'}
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
        {refsOf(item).map(ref => (ref ? <option>{ref}</option> : <option value="">{AS_CHECKED_OUT}</option>))}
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

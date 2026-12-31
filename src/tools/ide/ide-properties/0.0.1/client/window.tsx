/* What the Properties tool window looks like: a head that says what the sheet is of, and groups of rows, each a label
   with a text or a control. */
import { Dropdown } from '../../../../../core/client/portal/tool/kit';
import type {
  Item,
  PropAction,
  PropActions,
  PropControl,
  PropGroup,
  PropSheet,
  PropSlider,
  PropStepper,
  PropSwatches,
  ViewMode,
} from '../../../../../core/client/portal/tool/kit';
import { Fragment, type VNode } from 'preact';
import { DIFFERS, useSlider, useStepper } from './window-shared';
import { ico } from '../../../ide-symbols/0.0.1/client/public';
import { Field, Many, Seek } from './seek.tsx';
import { nonEmpty, present } from '../../../../../core/platform/present';
import { page } from './reach';

/* a palette: each color a button in that color, of which the one that is picked stays pressed; none is where the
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
        onClick={() => {
          control.set(value);
        }}
      />
    ))}
  </span>
);

/* a number between two bounds: the slider shows what it holds while it is dragged, and tells it once it is let go */
const Slider = (props: { control: PropSlider; label: string }): VNode => {
  const { hold, shown, said, control, label } = useSlider(props);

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
        onInput={event => {
          hold(Number(event.currentTarget.value));
        }}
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
const Stepper = (props: { control: PropStepper; label: string }): VNode => {
  const { at, go, control, label } = useStepper(props);

  return (
    <span class="pstep" data-f={label}>
      <button
        class="ib"
        title="Less"
        aria-label={`Less ${label}`}
        disabled={control.lock || at <= 0}
        onClick={() => {
          go(-1);
        }}
      >
        −
      </button>
      <output>{control.say ?? control.stepper}</output>
      <button
        class="ib"
        title="More"
        aria-label={`More ${label}`}
        disabled={control.lock || at >= control.among.length - 1}
        onClick={() => {
          go(1);
        }}
      >
        +
      </button>
    </span>
  );
};

const Action = ({ control }: { control: PropAction }): VNode => (
  <span>
    <button
      class="btn"
      data-act={control.action}
      onClick={event => {
        control.run(event.currentTarget);
      }}
    >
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
  if ('field' in control) {
    return control.seek && control.options && !control.tick ? (
      <Seek control={control} label={label} />
    ) : (
      <Field control={control} label={label} />
    );
  }
  if ('many' in control) {
    return <Many control={control} label={label} />;
  }
  if ('swatch' in control) {
    return <Swatches control={control} label={label} />;
  }
  if ('slider' in control) {
    return <Slider control={control} label={label} />;
  }
  if ('stepper' in control) {
    return <Stepper control={control} label={label} />;
  }
  if ('action' in control) {
    return <Action control={control} />;
  }
  if ('name' in control) {
    return (
      <span>
        <input
          class="in"
          id="p-name"
          value={item.name}
          aria-label="Name"
          disabled={control.lock}
          onChange={event => {
            on.rename(event.currentTarget);
          }}
        />
      </span>
    );
  }
  if ('icon' in control) {
    return (
      <span>
        <button
          class="tbtn"
          id="p-icon"
          style="height:22px;margin-left:-8px"
          disabled={control.lock}
          onClick={event => {
            on.icon(event.currentTarget);
          }}
        >
          {ico(
            nonEmpty(item.icon) ??
              present(present(page(), 'page()').kinds.of[item.kind], "present(page(), 'page()').kinds.of[item.kind]")
                .icon,
            'c-' + present(page(), 'page()').kinds.colour(item),
          )}
          {item.icon ? 'Custom' : 'Default'}
        </button>
      </span>
    );
  }
  if ('mode' in control) {
    return (
      <span>
        <Dropdown
          id="p-mode"
          aria-label="View as"
          value={present(page(), 'page()').properties.modeOf(item)}
          onChange={event => {
            on.mode(event.currentTarget.value as ViewMode);
          }}
        >
          <option value="logical">Logical Structure</option>
          <option value="files">File System</option>
        </Dropdown>
      </span>
    );
  }
  if ('all' in control) {
    return (
      <span>
        <input
          type="checkbox"
          id="p-all"
          aria-label="Show all files"
          checked={present(page(), 'page()').properties.showAll(item)}
          disabled={present(page(), 'page()').properties.modeOf(item) !== 'files'}
          onChange={event => {
            on.all(event.currentTarget.checked);
          }}
        />
      </span>
    );
  }
  return (
    <span>
      <Dropdown
        class="mono"
        id="p-ref"
        aria-label="Branch or tag"
        value={item.link?.ref}
        onChange={event => {
          on.ref(event.currentTarget.value);
        }}
      >
        {present(page(), 'page()')
          .properties.refsOf(item)
          .map(ref =>
            ref ? (
              <option>{ref}</option>
            ) : (
              <option value="">{present(page(), 'page()').properties.asCheckedOut}</option>
            ),
          )}
      </Dropdown>
    </span>
  );
};

/* a text; an id wraps, and a path or a commit hash is set in the monospaced font */
const Text = ({ text, red }: { text: string; red?: boolean | number | undefined }): VNode => (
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
      {ico(sheet.icon, 'c-' + (nonEmpty(sheet.colour) ?? 'muted'))}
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

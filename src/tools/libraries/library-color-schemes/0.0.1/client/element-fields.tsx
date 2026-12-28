/* The fields of the look of one element of a color scheme. */
import { Dropdown } from '../../../../../core/client/portal/tool/kit';
import { EFFECTS, type Effect } from '../scheme';
import type { VNode } from 'preact';
import { colorIn } from '../icls';
import type { SchemeColors } from './colors';

const EFFECT_LABELS: Readonly<Record<Effect, string>> = {
  boxed: 'Bordered',
  underscored: 'Underscored',
  underwaved: 'Underwaved',
  strikeout: 'Strikeout',
  bold: 'Bold underscored',
  dotted: 'Dotted line',
};

/* a color: the field of the browser that chooses one, and its six digits, which can be typed or pasted */
const ColorField = ({
  label,
  color,
  off,
  change,
}: {
  label: string;
  color: string;
  off: boolean;
  change: (color: string) => void;
}): VNode => (
  <span class="cs-color">
    <input
      type="color"
      value={`#${color.slice(0, 6)}`}
      aria-label={label}
      title={label}
      disabled={off}
      onChange={event => {
        change(event.currentTarget.value.slice(1));
      }}
    />
    <input
      class="in mono"
      value={color.toUpperCase()}
      aria-label={`${label}, as hexadecimal digits`}
      disabled={off}
      autocomplete="off"
      spellcheck={false}
      onChange={event => {
        const typed = colorIn(event.currentTarget.value);
        if (typed) {
          change(typed);
        } else {
          event.currentTarget.value = color.toUpperCase();
        }
      }}
    />
  </span>
);

const Tick = ({
  label,
  on,
  off,
  change,
}: {
  label: string;
  on: boolean;
  off: boolean;
  change: (on: boolean) => void;
}): VNode => (
  <label class="cs-tick">
    <input
      type="checkbox"
      checked={on}
      disabled={off}
      onChange={event => {
        change(event.currentTarget.checked);
      }}
    />
    {label}
  </label>
);

/* how the element that is chosen looks */
export const ElementFields = ({ colors }: { colors: SchemeColors }): VNode => {
  const { editor, element, looks, inherits, change, textColors } = colors;
  const label = element?.label ?? '';
  if (editor) {
    return (
      <div class="cs-fields" role="group" aria-label={label}>
        <strong>{label}</strong>
        <ColorField label={label} color={editor.color} off={colors.locked} change={colors.recolor} />
      </div>
    );
  }
  const off = colors.locked || !!inherits?.on;
  const { fg, bg, effect, effectColor, ...font } = looks;
  const effects = effect && effectColor ? { effect, effectColor } : {};
  return (
    <div class="cs-fields" role="group" aria-label={label}>
      <strong>{label}</strong>
      <div class="cs-line">
        <Tick
          label="Bold"
          on={!!looks.bold}
          off={off}
          change={on => {
            const { bold: _bold, ...rest } = looks;
            change(on ? { ...rest, bold: true } : rest);
          }}
        />
        <Tick
          label="Italic"
          on={!!looks.italic}
          off={off}
          change={on => {
            const { italic: _italic, ...rest } = looks;
            change(on ? { ...rest, italic: true } : rest);
          }}
        />
      </div>
      <div class="cs-line">
        <Tick
          label="Foreground"
          on={!!fg}
          off={off}
          change={on => {
            change({ ...font, ...effects, ...(bg ? { bg } : {}), ...(on ? { fg: textColors.fg } : {}) });
          }}
        />
        {fg ? (
          <ColorField
            label="Foreground color"
            color={fg}
            off={off}
            change={now => {
              change({ ...looks, fg: now });
            }}
          />
        ) : null}
      </div>
      <div class="cs-line">
        <Tick
          label="Background"
          on={!!bg}
          off={off}
          change={on => {
            change({ ...font, ...effects, ...(fg ? { fg } : {}), ...(on ? { bg: textColors.bg } : {}) });
          }}
        />
        {bg ? (
          <ColorField
            label="Background color"
            color={bg}
            off={off}
            change={now => {
              change({ ...looks, bg: now });
            }}
          />
        ) : null}
      </div>
      <div class="cs-line">
        <Tick
          label="Effects"
          on={!!effect}
          off={off}
          change={on => {
            change({
              ...font,
              ...(fg ? { fg } : {}),
              ...(bg ? { bg } : {}),
              ...(on ? { effect: 'underscored', effectColor: fg ?? textColors.fg } : {}),
            });
          }}
        />
        {effect && effectColor ? (
          <>
            <Dropdown
              value={effect}
              aria-label="Effect"
              disabled={off}
              onChange={event => {
                const now = EFFECTS.find(one => one === event.currentTarget.value);
                if (now) {
                  change({ ...looks, effect: now });
                }
              }}
            >
              {EFFECTS.map(one => (
                <option value={one}>{EFFECT_LABELS[one]}</option>
              ))}
            </Dropdown>
            <ColorField
              label="Effect color"
              color={effectColor}
              off={off}
              change={now => {
                change({ ...looks, effectColor: now });
              }}
            />
          </>
        ) : null}
      </div>
      {inherits ? (
        <Tick
          label={`Inherit values from ${inherits.from}`}
          on={inherits.on}
          off={colors.locked}
          change={colors.inherit}
        />
      ) : null}
    </div>
  );
};

/* The color schemes of a language in its settings panel (Settings > Tools, under the row of its tool), as the Color
   Scheme page of IntelliJ IDEA has them: the scheme its texts have in each theme; the schemes there are, which a person
   copies, renames, takes away, imports and exports; and of the one that is looked at the elements of the language, how
   each looks, and a text that shows them. Its style is view.css. */
import type { ComponentType, VNode } from 'preact';
import type { DrawnSetting } from '../../../../../core/client/common/tool/kit';
import type { LanguageColors } from '../language';
import { EFFECTS, type Effect } from '../scheme';
import { colorIn } from '../icls';
import { useColors } from './colors';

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
const ElementFields = ({ colors }: { colors: ReturnType<typeof useColors> }): VNode => {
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
            <select
              class="in"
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
            </select>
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

/* what is done to the scheme that is looked at */
const SchemeActions = ({ colors }: { colors: ReturnType<typeof useColors> }): VNode => {
  const { locked, naming } = colors;
  if (naming !== undefined) {
    return (
      <div class="cs-line">
        <input
          class="in"
          value={naming}
          aria-label="New name of the scheme"
          autocomplete="off"
          spellcheck={false}
          ref={field => {
            field?.focus();
          }}
          onInput={event => {
            colors.typeName(event.currentTarget.value);
          }}
          onKeyDown={event => {
            /* the keys of the field, not of the dialog it is in */
            if (event.key === 'Enter' || event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              (event.key === 'Enter' ? colors.rename : colors.stopNaming)();
            }
          }}
        />
        <button type="button" class="btn" onClick={colors.rename}>
          Rename
        </button>
        <button type="button" class="btn" onClick={colors.stopNaming}>
          Cancel
        </button>
      </div>
    );
  }
  return (
    <div class="cs-line">
      <button type="button" class="btn" disabled={locked} onClick={colors.copy}>
        Duplicate
      </button>
      {colors.ships ? (
        <button
          type="button"
          class="btn"
          disabled={locked || !colors.own}
          title="Takes back what was changed of this scheme"
          onClick={colors.remove}
        >
          Restore Defaults
        </button>
      ) : (
        <>
          <button type="button" class="btn" disabled={locked} onClick={colors.startNaming}>
            Rename
          </button>
          <button type="button" class="btn" disabled={locked} onClick={colors.remove}>
            Delete
          </button>
        </>
      )}
      <button
        type="button"
        class="btn"
        disabled={locked}
        title="Reads a color scheme of IntelliJ IDEA from an .icls file"
        onClick={() => colors.file.current?.click()}
      >
        Import
      </button>
      <button
        type="button"
        class="btn"
        title="Writes this scheme to an .icls file, which IntelliJ IDEA imports"
        onClick={colors.write}
      >
        Export
      </button>
      <input
        type="file"
        class="cs-file"
        accept=".icls,.xml"
        aria-label="Color scheme file (.icls)"
        tabindex={-1}
        ref={colors.file}
        onChange={event => {
          const [chosen] = event.currentTarget.files ?? [];
          void colors.read(chosen);
          event.currentTarget.value = '';
        }}
      />
    </div>
  );
};

const SchemeChoice = ({
  label,
  value,
  colors,
  off,
  change,
}: {
  label: string;
  value: string;
  colors: ReturnType<typeof useColors>;
  off: boolean;
  change: (name: string) => void;
}): VNode => (
  <label class="cs-choice">
    <span>{label}</span>
    <select
      class="in"
      value={value}
      disabled={off}
      onChange={event => {
        change(event.currentTarget.value);
      }}
    >
      {colors.names.map(one => (
        <option value={one.name}>{one.label}</option>
      ))}
    </select>
  </label>
);

const Colors = ({ language, ...props }: DrawnSetting & { language: LanguageColors }): VNode => {
  const colors = useColors(props, language);
  const { kept, key, page } = colors;
  return (
    <div class="cs">
      <div class="cs-themes">
        {(['light', 'dark'] as const).map(theme => (
          <SchemeChoice
            label={theme === 'light' ? 'In the light theme' : 'In the dark theme'}
            value={kept[theme]}
            colors={colors}
            off={colors.locked}
            change={name => {
              colors.useFor(theme, name);
            }}
          />
        ))}
      </div>
      <div class="cs-scheme">
        <SchemeChoice label="Scheme to edit" value={colors.name} colors={colors} off={false} change={colors.see} />
        <SchemeActions colors={colors} />
      </div>
      {colors.fault ? (
        <small class="st-clash" role="alert">
          {colors.fault}
        </small>
      ) : null}
      <div class="cs-edit">
        <div class="cs-list" role="listbox" aria-label={`Elements of ${props.label}`} style={page}>
          {colors.groups.map(group => (
            <div role="group" aria-label={group.title}>
              <small>{group.title}</small>
              {group.elements.map(one => (
                <button
                  type="button"
                  role="option"
                  aria-selected={one.key === key}
                  data-key={one.key}
                  onClick={() => {
                    colors.choose(one.key);
                  }}
                >
                  <span style={colors.css(one.key)}>{one.label}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
        <ElementFields colors={colors} />
      </div>
      {/* a click on a piece of the sample chooses its element, as in IntelliJ IDEA; the list does so from the keys */}
      <pre
        class="cs-sample"
        style={page}
        title="Choose an element with a click"
        onClick={event => {
          const at = event.target instanceof HTMLElement ? event.target.dataset.as : undefined;
          if (at) {
            colors.choose(at);
          }
        }}
      >
        {colors.pieces.map(piece =>
          piece.as ? (
            <span data-as={piece.as} class={piece.as === key ? 'on' : undefined} style={colors.css(piece.as)}>
              {piece.text}
            </span>
          ) : (
            piece.text
          ),
        )}
      </pre>
    </div>
  );
};

/** What draws the color schemes of a language in its settings panel (ToolSetting.draws). */
export const colorsOf =
  (language: LanguageColors): ComponentType<DrawnSetting> =>
  props => <Colors language={language} {...props} />;

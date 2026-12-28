/* The color schemes of a language in its settings panel (Settings > Tools, under the row of its tool), as the Color
   Scheme page of IntelliJ IDEA has them: the scheme its texts have in each theme; the schemes there are, which a person
   copies, renames, takes away, imports and exports; and of the one that is looked at the elements of the language, how
   each looks, and a text that shows them. Its style is view.css. */
import { Dropdown } from '../../../../../core/client/portal/tool/kit';
import { type SchemeColors, useColors } from './colors';
import type { ComponentType, VNode } from 'preact';
import type { DrawnSetting } from '../../../../../core/client/portal/tool/kit';
import type { LanguageColors } from '../language';
import { ElementFields } from './element-fields.tsx';

/* what is done to the scheme that is looked at */
const SchemeActions = ({ colors }: { colors: SchemeColors }): VNode => {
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
  colors: SchemeColors;
  off: boolean;
  change: (name: string) => void;
}): VNode => (
  <label class="cs-choice">
    <span>{label}</span>
    <Dropdown
      value={value}
      disabled={off}
      onChange={event => {
        change(event.currentTarget.value);
      }}
    >
      {colors.names.map(one => (
        <option value={one.name}>{one.label}</option>
      ))}
    </Dropdown>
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

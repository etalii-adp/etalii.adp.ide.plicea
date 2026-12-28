/* The small parts the form of the Tool builder is made of: a line that is typed in, one of a few, a list of texts, and a
   box that is ticked. */
import type { ComponentChildren, VNode } from 'preact';
import { useState } from 'preact/hooks';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { useTyped, withOne } from './parts';

/** A section of the form. */
export const Section = ({
  title,
  about,
  children,
}: {
  title: string;
  about?: string;
  children: ComponentChildren;
}): VNode => (
  <section class="tool-builder-section" aria-label={title}>
    <h3>{title}</h3>
    {about ? <p class="tool-builder-about">{about}</p> : null}
    {children}
  </section>
);
/** The fields of a section, beside each other where there is room. */
export const Fields = ({ children }: { children: ComponentChildren }): VNode => (
  <div class="tool-builder-fields">{children}</div>
);
/** A field of the form, with what it is called above it: over the whole width of the section, half or a third of it. */
export const Row = ({
  label,
  hint,
  takes = 'all',
  children,
}: {
  label: string;
  hint?: string;
  takes?: 'all' | 'half' | 'third';
  children: ComponentChildren;
}): VNode => (
  <div class={`tool-builder-field ${takes}`}>
    <span class="tool-builder-label">{label}</span>
    {children}
    {hint ? <span class="tool-builder-hint">{hint}</span> : null}
  </div>
);
/** Things that are so or not, beside each other. */
export const Ticks = ({ children }: { children: ComponentChildren }): VNode => (
  <div class="tool-builder-ticks">{children}</div>
);
/** A line that is typed in, taken when it is left. */
export const Line = ({
  value,
  commit,
  label,
  hint,
  locked,
  long,
}: {
  value: string;
  commit: (value: string) => void;
  label: string;
  hint?: string;
  locked: boolean;
  long?: boolean;
}): VNode => {
  const field = useTyped(value, commit);
  const same = {
    class: 'in',
    'aria-label': label,
    placeholder: hint,
    autocomplete: 'off',
    disabled: locked,
    ...field,
  } as const;
  return long ? <textarea rows={2} {...same} /> : <input type="text" spellcheck={false} {...same} />;
};
/** One of a few. */
export const Choose = <T extends string>({
  value,
  among,
  choose,
  label,
  locked,
}: {
  value: T;
  among: ReadonlyArray<readonly [value: T, label: string]>;
  choose: (value: T) => void;
  label: string;
  locked: boolean;
}): VNode => (
  <select
    class="in"
    aria-label={label}
    value={value}
    disabled={locked}
    onChange={event => {
      choose(event.currentTarget.value as T);
    }}
  >
    {among.map(([one, called]) => (
      <option key={one} value={one}>
        {called}
      </option>
    ))}
  </select>
);
/** One of a few that are each said in a sentence, as cards beside each other. */
export const Cards = <T extends string>({
  value,
  among,
  choose,
  label,
  locked,
}: {
  value: T;
  among: ReadonlyArray<readonly [value: T, label: string, about: string]>;
  choose: (value: T) => void;
  label: string;
  locked: boolean;
}): VNode => (
  <div class="tool-builder-cards" role="group" aria-label={label}>
    {among.map(([one, called, about]) => (
      <button
        key={one}
        type="button"
        class={'tool-builder-card' + (one === value ? ' on' : '')}
        aria-pressed={one === value}
        disabled={locked}
        onClick={() => {
          choose(one);
        }}
      >
        <b>{called}</b>
        <span>{about}</span>
      </button>
    ))}
  </div>
);
/** A list of texts: each with a cross, and a field that adds one. */
export const Texts = ({
  among,
  set,
  label,
  hint,
  locked,
  offered = [],
  id,
}: {
  among: readonly string[];
  set: (texts: string[]) => void;
  label: string;
  hint: string;
  locked: boolean;
  offered?: readonly string[];
  id: string;
}): VNode => {
  const [typed, setTyped] = useState('');
  const add = (text: string): void => {
    const now = withOne(among, text);
    setTyped('');
    if (now) {
      set(now);
    }
  };
  return (
    <div class="tool-builder-texts">
      {among.map(one => (
        <span key={one} class="tool-builder-text">
          {one}
          {locked ? null : (
            <button
              type="button"
              aria-label={`Remove ${one}`}
              title={`Remove ${one}`}
              onClick={() => {
                set(among.filter(each => each !== one));
              }}
            >
              {ico('x')}
            </button>
          )}
        </span>
      ))}
      {locked ? null : (
        <input
          class="in"
          type="text"
          aria-label={`Add to ${label}`}
          placeholder={hint}
          autocomplete="off"
          spellcheck={false}
          list={offered.length ? id : undefined}
          value={typed}
          onInput={event => {
            setTyped(event.currentTarget.value);
          }}
          onChange={event => {
            add(event.currentTarget.value);
          }}
        />
      )}
      {offered.length ? (
        <datalist id={id}>
          {offered.map(one => (
            <option key={one} value={one} />
          ))}
        </datalist>
      ) : null}
    </div>
  );
};
/** Something that is so or not. */
export const Tick = ({
  on,
  set,
  label,
  locked,
}: {
  on: boolean;
  set: (on: boolean) => void;
  label: string;
  locked: boolean;
}): VNode => (
  <label class="tool-builder-tick">
    <input
      type="checkbox"
      checked={on}
      disabled={locked}
      onChange={event => {
        set(event.currentTarget.checked);
      }}
    />
    {label}
  </label>
);

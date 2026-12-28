/* What the help of a language looks like in the text editor (etalii.adp spec 126, contracts/page-language.md): what
   stands at a place, what can be written there, and where a name is used. Each is a popup of the page beside the
   place; the field keeps the focus, so nothing here takes a key. */
import type { VNode } from 'preact';

/** What was found at a place, every finding of it with the rule that found it, the ways to put it right, and what the
    language service says of the place: as a JetBrains IDE says it, the first fix can be pressed and the others are a
    press away. */
export const HelpSaid = ({
  found,
  text,
  fix,
  more,
}: {
  found: ReadonlyArray<{ readonly severity: string; readonly message: string; readonly code?: string }>;
  text: string;
  /* the first fix of what was found here, and the list of every way there is */
  fix?: { readonly title: string; readonly key: string; readonly apply: () => void };
  more?: { readonly key: string; readonly show: () => void };
}): VNode => (
  <div class="menu code-help said" role="tooltip">
    {found.map(one => (
      <p class={`found ${one.severity}`}>
        {one.message}
        {one.code ? <span class="rule"> {one.code}</span> : null}
      </p>
    ))}
    {fix || more ? (
      <p class="ways">
        {fix ? (
          <button type="button" class="way" onClick={fix.apply}>
            {fix.title} <kbd>{fix.key}</kbd>
          </button>
        ) : null}
        {more ? (
          <button type="button" class="way" onClick={more.show}>
            More actions <kbd>{more.key}</kbd>
          </button>
        ) : null}
      </p>
    ) : null}
    {text ? <pre>{text}</pre> : null}
  </div>
);

/** What can be written at a place, with the one Enter puts in marked. */
export const HelpOffered = ({
  items,
  chosen,
  more,
  choose,
}: {
  items: ReadonlyArray<{ readonly label: string; readonly detail?: string }>;
  chosen: number;
  more: boolean;
  choose: (at: number) => void;
}): VNode => (
  <div class="menu code-help offered" role="listbox" aria-label="Completions">
    {items.map((item, at) => (
      <div
        role="option"
        tabindex={-1}
        aria-selected={at === chosen}
        class={at === chosen ? 'on' : ''}
        data-at={at}
        /* the field keeps the focus: a press here chooses without taking it */
        onMouseDown={event => {
          event.preventDefault();
          choose(at);
        }}
      >
        <b>{item.label}</b>
        {item.detail ? <span>{item.detail}</span> : null}
      </div>
    ))}
    {more ? <p class="more">Type on to see more.</p> : null}
  </div>
);

/** Places in the project: where a name is used, or its definitions where it has more than one. */
export const HelpPlaces = ({
  title,
  places,
  chosen,
  open,
}: {
  title: string;
  places: ReadonlyArray<{ readonly file: string; readonly line: number; readonly text?: string }>;
  chosen: number;
  open: (at: number) => void;
}): VNode => (
  <div class="menu code-help places" role="listbox" aria-label={title}>
    <p class="title">{title}</p>
    {places.map((place, at) => (
      <div
        role="option"
        tabindex={-1}
        aria-selected={at === chosen}
        class={at === chosen ? 'on' : ''}
        data-at={at}
        onMouseDown={event => {
          event.preventDefault();
          open(at);
        }}
      >
        <b>
          {place.file}:{place.line}
        </b>
        {place.text ? <span>{place.text}</span> : null}
      </div>
    ))}
  </div>
);

/** What a rename asks: the new name, beside the one it takes the place of. */
export const RenameName = ({ name }: { name: string }): VNode => (
  <>
    <label htmlFor="rn-n">New name for {name}</label>
    <input class="in mono" id="rn-n" value={name} spellcheck={false} />
  </>
);

/** The files a rename changes, before it changes them. */
export const RenameFiles = ({
  files,
}: {
  files: ReadonlyArray<{ readonly file: string; readonly changes: number }>;
}): VNode => (
  <>
    <p>{files.length === 1 ? 'One file changes.' : `${files.length} files change.`} One Undo takes all of it back.</p>
    <ul class="rename-files mono">
      {files.map(one => (
        <li>
          <b>{one.file}</b> <span>{one.changes === 1 ? '1 place' : `${one.changes} places`}</span>
        </li>
      ))}
    </ul>
  </>
);

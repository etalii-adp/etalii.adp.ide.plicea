/* What a popup that lists kinds of items looks like: a heading, a field that filters them, the kinds in groups, each
   drawn as the popup that shows them says, and a note under them. The accepted tools of a level (accepts.tsx) and the
   Search of the New menu (explorer/search-new.tsx) are both one, so they look and work the same. */
import type { ComponentChild, VNode } from 'preact';
import type { KindInfo } from '../types';

export const KindPicker = ({
  heading,
  placeholder,
  groups,
  line,
  note,
  filter,
  enter,
}: {
  heading: string;
  placeholder: string;
  groups: ReadonlyArray<readonly [title: string, kinds: readonly KindInfo[]]>;
  line: (kind: KindInfo) => ComponentChild;
  note: string;
  filter: (text: string) => void;
  /* what Enter does in the field, where it does anything */
  enter?: () => void;
}): VNode => (
  <div
    class="menu apick"
    role="presentation"
    onKeyDown={event => {
      if (event.key === 'Enter' && enter && event.target instanceof HTMLInputElement) {
        event.preventDefault();
        enter();
        return;
      }
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
        return;
      }
      const stops = [...event.currentTarget.querySelectorAll<HTMLElement>('input, button:not(:disabled)')];
      const at = stops.indexOf(document.activeElement as HTMLElement);
      stops[Math.max(0, Math.min(stops.length - 1, at + (event.key === 'ArrowDown' ? 1 : -1)))]?.focus();
      event.preventDefault();
    }}
  >
    <div class="mhead">{heading}</div>
    <div class="ip-top">
      <input
        class="in"
        id="ap-q"
        placeholder={placeholder}
        aria-label={placeholder}
        autocomplete="off"
        onInput={event => {
          filter(event.currentTarget.value);
        }}
      />
    </div>
    <div class="ap-list">
      {groups.map(([title, kinds]) => (
        <section key={title}>
          <h6>{title}</h6>
          {kinds.map(line)}
        </section>
      ))}
    </div>
    {note && <div class="ap-note">{note}</div>}
  </div>
);

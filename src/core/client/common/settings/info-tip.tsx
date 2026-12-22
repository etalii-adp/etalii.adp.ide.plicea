/* What a page, a section or a setting of the Settings dialog is about, said where it is asked for rather than always: an
   info icon that shows the text as a tooltip while the pointer rests on it or while it has the keyboard's focus, and
   hides it again when the pointer leaves, the focus moves on or Escape is pressed. The tooltip is placed on the page
   itself (fixed), beside the icon, so that no part of the dialog that scrolls cuts it off. Its style is settings.css. */
import type { VNode } from 'preact';
import { ico } from '../symbols';
import { styleOf, useInfoTip } from './info-tip';

/* warn draws a warning sign in place of the info icon, for what cannot be done rather than what something is for; why
   keeps the info icon but says why the setting it stands by cannot be changed; tag draws a word in a
   frame in place of the icon, as how far a tool is */
export const InfoTip = (props: { text: string; label: string; warn?: boolean; why?: boolean; tag?: string }): VNode => {
  const { id, icon, place, show, hide, text, warn, tag, named } = useInfoTip(props);

  return (
    <span class="st-info-at">
      <button
        type="button"
        class={'st-info' + (warn ? ' st-warn' : tag ? ' st-tag' : '')}
        ref={icon}
        aria-label={named}
        data-warn={warn ? '' : undefined}
        aria-describedby={id}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        onKeyDown={event => {
          /* Escape hides the tooltip, and closes the dialog only where no tooltip shows */
          if (event.key !== 'Escape' || !place) {
            return;
          }
          event.preventDefault();
          event.stopPropagation();
          hide();
        }}
      >
        {tag ?? ico(warn ? 'warning' : 'info')}
      </button>
      <span
        class={'st-tip' + (place?.above ? ' above' : '')}
        id={id}
        role="tooltip"
        hidden={!place}
        style={styleOf(place)}
      >
        {text}
      </span>
    </span>
  );
};

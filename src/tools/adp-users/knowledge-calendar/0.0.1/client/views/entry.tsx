/* An entry as it is drawn in every view: its icon, its time and its title in its colour, with the field its title is
   typed in while it is named, and the end it is dragged longer by. */
import type { VNode } from 'preact';
import { NameField } from '../../../../../../core/client/portal/tool/kit';
import { ico } from '../../../../../ide/ide-symbols/0.0.1/client/public';
import { ItemLabel } from '../../../../../ide/ide-links/0.0.1/client/public';
import { ruleOf, type Occurrence } from '../../format/occurrences';
import { type Drawing, colourOf, hoursSaid, startSaid } from '../drawing';

export const EntryBox = ({
  of: { shown, state, gestures },
  one,
  look,
  style,
  on,
  ends,
}: {
  of: Drawing;
  one: Occurrence;
  /* how it is drawn: a bar over days, a line of a day, or a block of its hours */
  look: string;
  style: string;
  /* the first day it is drawn on here */
  on: number;
  /* whether its end is drawn here, by which it is made longer */
  ends: boolean;
}): VNode => {
  const { entry } = one;
  const { host, item, locked } = shown;
  const { selecting, renaming, named, findingOf, theirs, draft } = state;
  const block = look.startsWith('block');
  const time = block ? hoursSaid(one) : startSaid(one);
  const names = !!entry.id && renaming === entry.id && named?.day === one.day && named.on === on;
  const who = theirs.get(entry.id);
  const classes = [
    'cal-entry',
    look,
    entry.icon ? '' : 'plain',
    selecting.on(entry.id) ? 'on' : '',
    findingOf.has(entry.id) ? 'wrong' : '',
    who ? 'theirs' : '',
    draft && draft.id === (entry.id || undefined) ? 'dragged' : '',
  ];
  return (
    <div
      class={classes.filter(Boolean).join(' ')}
      style={`${style};--c:${colourOf(entry)}${who ? `;--av:${who}` : ''}`}
      data-el={entry.id}
      data-item={entry.id}
      data-of={one.day}
      title={[entry.title, hoursSaid(one), entry.repeats, entry.tags?.map(tag => `#${tag}`).join(' ')]
        .filter(Boolean)
        .join('\n')}
      onPointerDown={event => {
        gestures.press(event, one);
      }}
    >
      {entry.icon ? ico(entry.icon) : ''}
      {time && !block ? <span class="cal-time">{time}</span> : ''}
      {names ? (
        <NameField
          naming={state}
          element={entry.id}
          name={entry.title}
          typed={gestures.typed}
          label="Title"
          look="cal-edit"
        />
      ) : (
        <span class="cal-title">
          <ItemLabel host={host} item={item} linkKey={entry.id || undefined} name={entry.title || 'Untitled'} />
        </span>
      )}
      {time && block ? <span class="cal-time">{time}</span> : ''}
      {ruleOf(entry) && !look.startsWith('line') ? ico('cycle', 'cal-again') : ''}
      {ends && !locked && !look.startsWith('line') ? (
        <span
          class="cal-end"
          onPointerDown={event => {
            gestures.press(event, one, true);
          }}
        />
      ) : (
        ''
      )}
    </div>
  );
};

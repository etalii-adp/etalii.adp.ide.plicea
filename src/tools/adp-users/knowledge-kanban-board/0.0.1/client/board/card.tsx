/* An item as its card: its title, as much of its description as three lines hold, its tags and who it is assigned to. */
import type { VNode } from 'preact';
import { Leads, NameField } from '../../../../../../core/client/portal/tool/kit';
import { ItemLabel } from '../../../../../ide/ide-links/0.0.1/client/public';
import type { Item } from '../../format/board';
import { type Mark, isSought, toggledMark } from '../../format/search';
import { type Drawing, colorOfPerson, cssOf, initialsOf } from '../drawing';
import { useFlat } from '../flat';

/* a tag or a person, which is searched for by a click */
const MarkButton = ({ of: { state }, word, look }: { of: Drawing; word: string; look?: VNode }): VNode => {
  const mark: Mark = { word, count: 0 };
  const on = isSought(state.words, mark);
  const called = word.slice(1);
  return (
    <button
      type="button"
      class={`${look ? 'kb-who' : 'kb-tag'}${on ? ' on' : ''}`}
      aria-pressed={on}
      title={
        on
          ? `Search for ${called} no more`
          : look
            ? `${called}. Click to find what is assigned to them`
            : `Find what is tagged ${called}`
      }
      onClick={() => {
        state.search(toggledMark(state.words, mark));
      }}
    >
      {look ?? called}
    </button>
  );
};
export const Person = ({ name }: { name: string }): VNode => (
  <span class="kb-face" style={`--c:${colorOfPerson(name)}`} aria-label={name}>
    {initialsOf(name)}
  </span>
);

export const Card = ({ of, item, flies }: { of: Drawing; item: Item; flies?: boolean }): VNode => {
  const { shown, state, gestures } = of;
  const { selecting, renaming, findingOf, theirs, drag } = state;
  const text = useFlat(item.text);
  const who = theirs.get(item.id);
  const classes = [
    'kb-card',
    flies ? 'flies' : '',
    !flies && selecting.on(item.id) ? 'on' : '',
    !flies && drag?.ids.includes(item.id) ? 'dragged' : '',
    findingOf.has(item.id) ? 'wrong' : '',
    who ? 'theirs' : '',
    item.color ? 'colored' : '',
  ];
  return (
    <div
      class={classes.filter(Boolean).join(' ')}
      style={`--c:${cssOf(item.color)}${who ? `;--av:${who}` : ''}`}
      {...(flies ? {} : { 'data-el': item.id, 'data-item': item.id, 'data-card': item.id })}
      onPointerDown={event => {
        gestures.press(event, item.id);
      }}
    >
      {!flies && renaming === item.id ? (
        <NameField
          naming={state}
          element={item.id}
          name={item.title}
          typed={gestures.typed}
          label="Title"
          look="kb-edit in"
        />
      ) : (
        <div class="kb-title">
          <ItemLabel host={shown.host} item={shown.item} linkKey={item.id} name={item.title} />
        </div>
      )}
      {text ? <p class="kb-text">{text}</p> : ''}
      {item.tags?.length || item.assignee || item.link ? (
        <div class="kb-foot">
          {item.tags?.map(tag => (
            <MarkButton key={tag} of={of} word={`#${tag}`} />
          ))}
          <span class="kb-end">
            <Leads host={shown.host} to={shown.named(item.link)} open={shown.open} short />
            {item.assignee ? (
              <MarkButton of={of} word={`@${item.assignee}`} look={<Person name={item.assignee} />} />
            ) : (
              ''
            )}
          </span>
        </div>
      ) : (
        ''
      )}
    </div>
  );
};

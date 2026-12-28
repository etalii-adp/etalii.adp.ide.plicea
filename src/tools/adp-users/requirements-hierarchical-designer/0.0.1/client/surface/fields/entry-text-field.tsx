import type { VNode } from 'preact';
import { ReferenceLookup } from '../boxes/reference-lookup.tsx';
import { type EntryTextFieldProps, useEntryTextField } from './entry-text-field';

/**
 * The field a node's title or description is typed in, in place on the page (spec 029 R11). What it holds is the one
 * thing on the page that can be unsaved: a gesture is written as soon as it is made, a field only when it is committed.
 *
 * Typing `#` where references are offered opens the lookup in place of the `#`; the pick is written as its bracketed
 * number, which the page then shows as a box. While the lookup is open the field is not left: the text is committed
 * only once the focus is outside both.
 *
 * It stands where the text stood, in its font, and is as high as its text wraps to, so a title or description opened
 * for typing keeps the size of what it replaced. A title is one line however it wraps: a line break typed or pasted
 * into it is taken out.
 */
export function EntryTextField(props: EntryTextFieldProps): VNode {
  const { text, onChange, references } = props;
  const { lookupAt, setLookupAt, caret, leave, change, shared } = useEntryTextField(props);
  const lookup = lookupAt !== null && references !== undefined && (
    <ReferenceLookup
      candidates={references}
      onPick={number => {
        // The `#` becomes the reference.
        const written = `[${number}]`;
        caret.current = lookupAt + written.length;
        setLookupAt(null);
        onChange(text.slice(0, lookupAt) + written + text.slice(lookupAt + 1));
      }}
      onClose={() => {
        caret.current = lookupAt + 1;
        setLookupAt(null);
      }}
      onLeave={leave}
    />
  );

  return (
    <>
      <textarea
        {...shared}
        rows={1}
        onInput={event => {
          change(event.currentTarget.value, event.currentTarget.selectionStart);
        }}
      />
      {lookup}
    </>
  );
}

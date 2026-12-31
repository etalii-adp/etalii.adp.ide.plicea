/* What is drawn on the plane of every diagram: what the others who share the document do there (spec 102), and the
   field the name of an element is typed in, in the place of its name. */
import type { VNode } from 'preact';
import type { Presence } from '../../../../contract/contract';
import { PointerMark, SelectionFrame } from '../../presence.tsx';
import { useNoteBox } from '../notes/held-notes';
import type { Renaming } from '../writing/renaming';

/** Where something is on the plane. */
export interface PlaneBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** What the others who share the document do on its plane: a frame round what each has selected, and their pointers;
    boxOf says where what has an id shows. Nothing where the document is not shared. */
export const Others = ({
  shared,
  boxOf,
}: {
  shared: Presence | null;
  boxOf: (id: string) => PlaneBox | undefined;
}): VNode | null => {
  const noteBox = useNoteBox();
  return (
    shared && (
      <svg class="co-others" id="co-others">
        {shared.others.map(who => {
          const box = who.selection.map(id => boxOf(id) ?? noteBox(id)).find(found => found);
          return box ? <SelectionFrame who={who} box={box} k={1} /> : null;
        })}
        {shared.others.map(who => (
          <PointerMark who={who} k={1} />
        ))}
      </svg>
    )
  );
};

/** The field the name of an element is typed in: Enter and leaving it give the name, Escape leaves it as it was, and
    no key of the canvas is heard meanwhile. */
export const NameField = ({
  naming,
  element,
  name,
  typed,
  label = 'Name',
  look,
}: {
  naming: Pick<Renaming, 'rename' | 'renamingNow'>;
  element: string;
  name: string;
  typed: (element: string, text: string) => void;
  /* what a screen reader calls it */
  label?: string;
  /* the class it is drawn with */
  look: string;
}): VNode => (
  <input
    class={look}
    /* the name it starts with, not a value it is held to: the diagram is drawn again whenever another person changes
       something, and a value would put back the name the person is typing over */
    defaultValue={name}
    aria-label={label}
    onPointerDown={event => {
      event.stopPropagation();
    }}
    onKeyDown={event => {
      event.stopPropagation();
      if (event.key === 'Enter') {
        event.preventDefault();
        typed(element, event.currentTarget.value);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        naming.rename(null);
      }
    }}
    onBlur={event => {
      if (naming.renamingNow.current === element) {
        typed(element, event.currentTarget.value);
      }
    }}
  />
);

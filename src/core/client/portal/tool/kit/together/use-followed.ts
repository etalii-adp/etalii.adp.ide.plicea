/* What a tool remembers of elements of its document while it shows it: the text that is typed in place, what is dragged,
   the group that is worked in. */
import { useRef, useState } from 'preact/hooks';
import type { DeepReadonly } from '../../../../contract/types';
import type { Followed, Moves } from '../../../../contract/contract';

/* Something remembered of a document, by what the tool calls its elements, as the document that is drawn has them: where
   somebody else changed it, it is made anew by where they went. What sets it says it of the document that was drawn when
   it was handed out, so a gesture that began before a change goes on with the element it began on. */
export function useFollowed<T, V>(
  { doc, follow, first }: { doc: DeepReadonly<T> | null | undefined; follow: Followed<T>; first: V },
  moved: (value: V, at: Moves['at']) => V,
): [V, (value: V) => void] {
  const [, again] = useState(0);
  const kept = useRef<{ value: V; of: DeepReadonly<T> | null | undefined }>({ value: first, of: doc });
  const { value, of } = kept.current;
  if (doc && of !== doc) {
    kept.current = { value: of && value !== first ? moved(value, follow(of, doc).at) : value, of: doc };
  }
  return [
    kept.current.value,
    to => {
      kept.current = { value: to, of: doc };
      again(times => times + 1);
    },
  ];
}

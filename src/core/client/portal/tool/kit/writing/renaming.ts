/* The element of a canvas whose name is typed in place. */
import { useRef, useState } from 'preact/hooks';
import type { Shown } from '../../parts';

export interface Renaming {
  /* the element that is being named, where it is in the document that is drawn */
  renaming: string | null;
  /* starts naming an element, or ends it */
  rename: (element: string | null) => void;
  /* the same as it is this moment: Enter and Escape end a rename before the page is drawn again, and the blur of the
     field that follows then names nothing, so that a name is not given twice, nor given at all after Escape */
  renamingNow: { current: string | null };
}

/* Which element is being named is kept by the document area (Shown.renaming), which follows it when somebody else's
   change gave it another place, so that what is typed names the element it was typed for. One that is gone is being
   named no more. */
export function useRenaming(shown: Pick<Shown<unknown>, 'renaming' | 'rename'>): Renaming {
  const [, again] = useState(0);
  const renaming = shown.renaming();
  const renamingNow = useRef(renaming);
  renamingNow.current = renaming;
  return {
    renaming,
    rename: element => {
      renamingNow.current = element;
      shown.rename(element);
      again(times => times + 1);
    },
    renamingNow,
  };
}

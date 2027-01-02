/* A field beside what a tool draws, whose text is kept in the document once the field is left. */
import { useEffect, useRef, useState } from 'preact/hooks';

export interface Written {
  readonly text: string;
  readonly typing: (text: string) => void;
  readonly done: () => void;
  readonly leave: () => void;
}
/** What is typed in a field beside what a tool draws: kept on the page until the field is left, so that nobody else's change takes
    it away, and kept in the document as well where the field goes because something else is selected. */
export function useWritten(kept: string, keep: (text: string) => Promise<void> | undefined): Written {
  const [shown, setShown] = useState<string | null>(null);
  const draft = useRef<string | null>(null);
  const typing = (text: string | null): void => {
    draft.current = text;
    setShown(text);
  };
  const done = (): void => {
    const said = draft.current;
    draft.current = null;
    if (said === null || said.trim() === kept) {
      setShown(null);
      return;
    }
    void Promise.resolve(keep(said)).finally(() => {
      /* unless typing went on meanwhile */
      if (draft.current === null) {
        setShown(null);
      }
    });
  };
  const last = useRef(done);
  last.current = done;
  useEffect(
    () => () => {
      last.current();
    },
    [],
  );
  return {
    text: shown ?? kept,
    typing,
    done,
    leave: () => {
      typing(null);
    },
  };
}

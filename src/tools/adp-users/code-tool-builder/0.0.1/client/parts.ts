/* What the small parts of the page work out: what is being typed in a field. */
import { useEffect, useRef, useState } from 'preact/hooks';

type Typing = (event: { currentTarget: { value: string } }) => void;

/** What a person types in a field, which is theirs until they leave it: a page that is drawn again meanwhile, as when
    the agent changes something else, leaves it as it is. */
export function useTyped(
  value: string,
  commit: (value: string) => void,
): { value: string; onInput: Typing; onChange: Typing } {
  const [typed, setTyped] = useState<string | undefined>();
  const last = useRef(value);
  useEffect(() => {
    if (last.current !== value) {
      last.current = value;
      setTyped(undefined);
    }
  }, [value]);
  return {
    value: typed ?? value,
    onInput: event => {
      setTyped(event.currentTarget.value);
    },
    onChange: event => {
      if (event.currentTarget.value !== value) {
        commit(event.currentTarget.value);
      }
    },
  };
}
/** The texts of a list with one more, or none where it is there already or says nothing. */
export const withOne = (among: readonly string[], one: string): string[] | undefined => {
  const text = one.trim();
  return text && !among.includes(text) ? [...among, text] : undefined;
};

/** The text that is typed to be added to a list of texts, and adding it, which empties its field. */
export function useTexts(
  among: readonly string[],
  set: (texts: string[]) => void,
): { typed: string; setTyped: (text: string) => void; add: (text: string) => void } {
  const [typed, setTyped] = useState('');
  return {
    typed,
    setTyped,
    add: text => {
      const now = withOne(among, text);
      setTyped('');
      if (now) {
        set(now);
      }
    },
  };
}

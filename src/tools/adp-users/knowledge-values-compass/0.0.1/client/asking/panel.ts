/* What the panel above a values compass keeps and does: what is being written of a virtue, and which virtues there are. */
import { useState } from 'preact/hooks';
import type { CompassDocument, CompassValue } from '../../document';
import type { CompassText } from '../../disk/values';
import type { DeepReadonly } from '../../../../../../core/client/portal/tool/kit';
import { elementOfId, placeOf, setReflect, setText } from '../../format/operations';
import type { Drawing } from '../drawing';

/* what is asked of a virtue, in the order it is thought through, with what helps to answer it */
export const QUESTIONS: ReadonlyArray<readonly [what: CompassText, label: string, hint: string]> = [
  ['lacking', 'Too little of it', 'What do you see where it is missing?'],
  ['excess', 'Too much of it', 'What does it turn into where nothing holds it back?'],
  ['situation', 'Situation', 'Where does it come down to this for you?'],
  ['example', 'Example', 'What would you do there that is just right?'],
];

/** What is typed of a virtue: kept on the page until the field is left, so that nobody else's change takes it away. */
export function useWritten(
  { shown }: Drawing,
  value: DeepReadonly<CompassValue>,
  what: CompassText,
): { text: string; typing: (text: string) => void; done: () => void } {
  const [draft, setDraft] = useState<string | null>(null);
  const done = (): void => {
    if (draft === null || draft.trim() === (value[what] ?? '')) {
      setDraft(null);
      return;
    }
    void shown
      .change((d: CompassDocument) => {
        const place = placeOf(elementOfId(d, value.id) ?? '');
        if (place) {
          setText(d, place.at, what, draft);
        }
      })
      .finally(() => {
        setDraft(null);
      });
  };
  return { text: draft ?? value[what] ?? '', typing: setDraft, done };
}
/** Sets how many of the most valued are thought through. */
export const reflectOn = ({ shown }: Drawing, count: number): void => {
  void shown.change((d: CompassDocument) => {
    setReflect(d, count);
  });
};
/** Asks with or without by how much. */
export const askHowMuch = ({ shown }: Drawing, howMuch: boolean): void => {
  void shown.change((d: CompassDocument) => {
    d.scale = howMuch ? 'degrees' : 'choice';
  });
};

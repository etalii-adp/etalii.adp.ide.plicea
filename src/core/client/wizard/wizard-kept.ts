/* What the browser keeps of the New Project wizard for the person who is signed in (etalii.adp spec 125,
   contracts/kept-answers.md): read with suspicion, written whole, forgotten in one act. What is kept and the rules it
   is held to are plain values of wizard-answers.ts; this is the one place that reads and writes them. */
import { wizardKept } from '../../storage/local/session-kept';
import { entryOf, KEPT_VERSION, type KeptEntry } from './wizard-answers';

export interface Kept {
  /* what is kept; what cannot be read as it is removed, and is nothing */
  read: (now: Date) => KeptEntry;
  /* keeps it, or nothing where there is nothing in it */
  write: (entry: KeptEntry) => void;
  forget: () => void;
}

/* What is kept for a person, by the id the storage gives who is signed in; nothing typed where it has no accounts. */
export function keptFor(person: string): Kept {
  return {
    read(now) {
      const text = wizardKept.get(person);
      const entry = text === null ? undefined : entryOf(text, now);
      if (text !== null && !entry) {
        wizardKept.remove(person);
      }
      return entry ?? { version: KEPT_VERSION };
    },
    write(entry) {
      if (entry.left || entry.last) {
        wizardKept.set(person, JSON.stringify(entry));
      } else {
        wizardKept.remove(person);
      }
    },
    forget() {
      wizardKept.remove(person);
    },
  };
}

/* How a change of a score is saved (etalii.adp spec 120, FR-035 to FR-039): music is often written in one file and
   included by another, so one edit can change the score's own text and files it includes beside it at once. They are
   saved as one command over the versions they were read as, one step of Undo, and refused whole, with nothing
   written, where any of them changed meanwhile. An edit that cannot be written is said in the Problems, never
   elsewhere, as is one made while the score is no whole text of LilyPond. */
import { KEYS, type Item, type ToolHost } from '../../../../../core/client/portal/tool/kit';
import { addDot, alterBy, makeChord, splitVoices, typedAfter } from '../format/edit';
import { addStaff, removeStaff } from '../format/staves';
import {
  addMark,
  addSlur,
  removeMarks,
  setDuration,
  toRests,
  transpose,
} from '../format/reading/pitches-and-durations';
import { durationText, type Edited, type Texts } from '../format/reading/settled';
import { readLily } from '../format/reading/syntax';
import { ownerOf, scoreOf, showAhead } from './shared';
import { nth, present } from '../../../../../core/platform/present';

/* a file beside the score that a change rewrites: the level whose folder it is in, its path from there, its new text
   and the version it was read as */
export interface BesideText {
  readonly owner: Item;
  readonly path: string;
  readonly text: string;
  readonly version: string;
}

/* saves the score's own text (where it changed) and the files beside it, as one command; answers their versions in that
   order */
export const saveScore = (
  host: ToolHost,
  item: Item,
  own: { readonly text: string; readonly version: string } | undefined,
  beside: readonly BesideText[],
  label: string,
): Promise<readonly string[]> => host.hierarchy.saveFiles([...(own ? [{ item, ...own }] : []), ...beside], label);

/* Makes an edit of the score of an item, as the page has its texts now, and saves what it changed as one command. What
   is refused is said in the Problems with why; answers where the music it was of is written now, which stays
   selected, or undefined where nothing was saved. */
/* the writing of each item's last edit, while it is on its way */
const saving = new Map<string, Promise<void>>();

/* Edits the LilyPond text of an item as one command that Undo takes back, showing the change at once. */
export function edit(
  host: ToolHost,
  item: Item,
  text: string,
  label: string,
  by: (texts: Texts) => Edited,
  /* told where the music is written now as soon as the edit is made, before it is written */
  made?: (picked: readonly string[]) => void,
): Promise<readonly string[] | undefined> {
  /* An edit made while the one before is still being written waits for it, and is made on what it wrote: the score
     shows that already, so the edit was meant on it, and it is written on the versions that writing leaves. Undo
     waits for both, so that it takes back the last edit rather than the one before it. */
  const before = saving.get(item.id);
  const edited = (async () => {
    if (before) {
      await before;
    }
    /* what is selected was told where it is written as soon as the edit before was made, which can be before the score
       is drawn again: the edit is made on the text as it is kept, which is the one that selection is in */
    /* a store that has not read the file again since the last edits wrote it still holds the text before them: on a
       busy computer two or more edits behind, as when notes are typed one after the other right after an instrument
       was added (the edit was then made on a text without the note before it, and refused) */
    text = writtenSince(item.id, host.hierarchy.doc<{ text: string }>(item)?.text ?? text);
    return editNow(host, item, text, label, by, made);
  })();
  const done = edited.then(
    () => undefined,
    () => undefined,
  );
  saving.set(item.id, done);
  host.hierarchy.onItsWay(done);
  void done.then(() => {
    if (saving.get(item.id) === done) {
      saving.delete(item.id);
    }
  });
  return edited;
}

/* the texts each item's last edits were made on, each with the text it wrote, oldest first */
const lastWritten = new Map<string, Array<{ from: string; to: string }>>();
/* how many of an item's last edits are kept: more than a store falls behind */
const KEPT_EDITS = 16;
/* the text the last edits made of a text a store holds: followed from edit to edit, from the first that was made on it;
   a text no edit was made on (a store that read the file anew, or a change from elsewhere) as it is */
function writtenSince(id: string, kept: string): string {
  const edits = lastWritten.get(id) ?? [];
  let text = kept;
  for (let at = edits.findIndex(one => one.from === text); at >= 0 && at < edits.length; at++) {
    if (nth(edits, at).from === text) {
      text = nth(edits, at).to;
    }
  }
  return text;
}

async function editNow(
  host: ToolHost,
  item: Item,
  text: string,
  label: string,
  by: (texts: Texts) => Edited,
  made?: (picked: readonly string[]) => void,
): Promise<readonly string[] | undefined> {
  const read = scoreOf(host, item, text);
  if (read.waiting) {
    host.problems.failed(item, `${label} was not made: the files the score includes are still being read.`);
    return undefined;
  }
  const fault = readLily(text).fault;
  if (fault) {
    host.problems.failed(item, `${label} was not made: the score is no whole text of LilyPond (line ${fault.line}).`);
    return undefined;
  }
  const edited = by(read.texts);
  if (edited.refused !== undefined) {
    host.problems.failed(item, `${label} was not made: ${edited.refused}`);
    return undefined;
  }
  if (!edited.changed.length) {
    return edited.picked ?? [];
  }
  const owner = ownerOf(item);
  const ownVersion = host.hierarchy.held(item)?.version ?? '';
  const own = edited.changed.includes('')
    ? { text: present(edited.texts.get(''), "edited.texts.get('')"), version: ownVersion }
    : undefined;
  const beside: BesideText[] = [];
  for (const path of edited.changed.filter(path => path !== '')) {
    const file = owner ? host.hierarchy.file(owner, path, true) : undefined;
    if (!owner || !file || file.notText) {
      host.problems.failed(item, `${label} was not made: ${path} cannot be written.`);
      return undefined;
    }
    if (!file.editable || file.readOnly) {
      host.problems.failed(item, `${label} was not made: ${path} is read only.`);
      return undefined;
    }
    beside.push({
      owner,
      path,
      text: present(edited.texts.get(path), 'edited.texts.get(path)'),
      version: file.version,
    });
  }
  showAhead(item, edited.texts);
  if (edited.picked?.length) {
    made?.(edited.picked);
  }
  try {
    await saveScore(host, item, own, beside, label);
    if (own) {
      lastWritten.set(item.id, [...(lastWritten.get(item.id) ?? []), { from: text, to: own.text }].slice(-KEPT_EDITS));
    }
    return edited.picked ?? [];
  } catch (error) {
    host.hierarchy.refused(error);
    return undefined;
  } finally {
    showAhead(item, undefined);
  }
}

/* What can be done to what is selected (etalii.adp spec 120, FR-033, FR-034): by the context menu, the keys and the
   Toolbox alike, each one command. froms are where the selected notes, chords and rests are written. */
export interface Command {
  readonly label: string;
  readonly shortcut?: string;
  /* whether it takes several notes, as a slur does, or one, as a note added after it */
  readonly needs?: 'two' | 'one';
  /* that it is made with nothing selected too */
  readonly always?: boolean;
  readonly by: (texts: Texts, froms: readonly string[]) => Edited;
}
const step =
  (steps: number, octaves = 0) =>
  (texts: Texts, froms: readonly string[]) =>
    transpose(texts, froms, steps, octaves);
export const COMMANDS = {
  /* the keys are the Keymap's, read when a menu or a key asks for them */
  up: {
    label: 'Up a Step',
    get shortcut() {
      return KEYS.stepUp;
    },
    by: step(1),
  },
  down: {
    label: 'Down a Step',
    get shortcut() {
      return KEYS.stepDown;
    },
    by: step(-1),
  },
  octaveUp: {
    label: 'Up an Octave',
    get shortcut() {
      return KEYS.stepUpFar;
    },
    by: step(0, 1),
  },
  octaveDown: {
    label: 'Down an Octave',
    get shortcut() {
      return KEYS.stepDownFar;
    },
    by: step(0, -1),
  },
  tie: { label: 'Add Tie', by: (texts, froms) => addMark(texts, froms, '~') },
  slur: { label: 'Add Slur', needs: 'two', by: addSlur },
  chord: { label: 'Make Chord', needs: 'two', by: makeChord },
  voices: { label: 'Split into Voices', by: splitVoices },
  rest: {
    label: 'Make Rest',
    get shortcut() {
      return KEYS.remove;
    },
    by: toRests,
  },
  unmark: { label: 'Remove Marks', by: (texts, froms) => removeMarks(texts, froms) },
} satisfies Record<string, Command>;
/* the instruments Add Instrument offers, each with the clef it is written in; the name is changed in the Properties of
   any bar of its staff */
export const INSTRUMENTS: ReadonlyArray<readonly [name: string, clef: string]> = [
  ['Flute', 'treble'],
  ['Oboe', 'treble'],
  ['Clarinet', 'treble'],
  ['Bassoon', 'bass'],
  ['Horn', 'treble'],
  ['Trumpet', 'treble'],
  ['Trombone', 'bass'],
  ['Violin', 'treble'],
  ['Viola', 'alto'],
  ['Cello', 'bass'],
  ['Double Bass', 'bass_8'],
  ['Soprano', 'treble'],
  ['Alto', 'treble'],
  ['Tenor', 'treble_8'],
  ['Bass', 'bass'],
  ['Acoustic Guitar', 'treble_8'],
  ['Electric Guitar', 'treble_8'],
  ['Bass Guitar', 'bass_8'],
  ['Drums', 'percussion'],
  ['Instrument', 'treble'],
];
/* a staff for an instrument, after the staff of what is selected or after the last; it may run with nothing selected */
export const instrumentCommand = (name: string, clef: string): Command => ({
  label: name,
  always: true,
  by: (texts, froms) => addStaff(texts, froms.at(-1), name, clef),
});
export const REMOVE_INSTRUMENT: Command = {
  label: 'Remove Instrument',
  needs: 'one',
  by: (texts, froms) => removeStaff(texts, present(froms.at(-1), 'froms.at(-1)')),
};
/* a duration as a command: the keys 1, 2, 4, 8, 6 (a sixteenth) and 3 (a thirty-second), with Shift for a dotted one */
export const durationCommand = (log: number, dots: number): Command => ({
  label: `${dots ? 'Dotted ' : ''}${DURATION_WORDS[log] ?? durationText(log, 0)}`,
  by: (texts, froms) => setDuration(texts, froms, log, dots),
});
const DURATION_WORDS: Record<number, string> = {
  0: 'Whole',
  1: 'Half',
  2: 'Quarter',
  3: 'Eighth',
  4: 'Sixteenth',
  5: 'Thirty-second',
};
/* keyboard entry (research R7): a note name typed adds that note after what is selected, r a rest, . a dot, + and - a
   sharp or a flat more */
const STEP_KEYS = 'cdefgab';
export const typedCommand = (key: string): Command | undefined => {
  const step = STEP_KEYS.indexOf(key);
  if (step >= 0 || key === 'r') {
    return {
      label: step >= 0 ? 'Type Note' : 'Type Rest',
      needs: 'one',
      by: (texts, froms) => typedAfter(texts, present(froms.at(-1), 'froms.at(-1)'), step >= 0 ? step : null),
    };
  }
  if (key === '.') {
    return { label: 'Add Dot', needs: 'one', by: addDot };
  }
  if (key === '+' || key === '=') {
    return { label: 'Sharpen', needs: 'one', by: (texts, froms) => alterBy(texts, froms, 1) };
  }
  if (key === '-') {
    return { label: 'Flatten', needs: 'one', by: (texts, froms) => alterBy(texts, froms, -1) };
  }
  return undefined;
};
/* the keys of the durations, as Frescobaldi and most note entry programs have them */
export const DURATION_KEYS: Readonly<Record<string, number>> = { '1': 0, '2': 1, '4': 2, '8': 3, '6': 4, '3': 5 };

/* runs a command on what is selected, as one step of Undo */
export const run = async (
  host: ToolHost,
  item: Item,
  text: string,
  command: Command,
  froms: readonly string[],
  made?: (picked: readonly string[]) => void,
): Promise<readonly string[] | undefined> =>
  froms.length || command.always
    ? edit(host, item, text, command.label, texts => command.by(texts, froms), made)
    : undefined;

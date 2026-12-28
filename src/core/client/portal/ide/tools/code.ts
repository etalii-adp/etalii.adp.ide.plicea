/* Editor: plain text with light highlighting. It shows the stored form of an item, and the files of the File System
   view. The languages it knows are those the tools say (language.ts in the folder of a tool), and it highlights
   them as the code designer does (src/tools/base/library-designers/0.0.1/code/), which tools show their text in. */
import type { Language } from '../../../../platform/client/language';
import { pagePortal } from '../window/portal';
import { escapeHtml } from '../../dom';
import { lookedAs } from '../documents/looks';
import { type FileNamed, type FileState, type Item, type LineBy, Refused, mergedText } from '../../../../storage';
import { disk, ownerOf } from '../model';
import { fileOf } from '../model/shown-items';
import { sharing } from '../sharing';
import { openedProject, refused } from '../storage';
import { nth, present } from '../../../../platform/present';
import type { Blame, BlameLine } from './code-shared';
import { toolChanged } from '../state';
import { gitPart } from '../window/given-parts';
import { compared } from '../../../../git/diff/difference';
import { inFull } from '../../../../storage/text';
import { helpMenu } from './code-help';
import { menu } from '../../dialogs/popups';
import { KEYS } from '../../keys/default-keys';
import { diffLocal } from './compare/diff';
import { ignored } from '../../../../log';

/* a text highlighted as its language, by what the page was handed, or plain where it was handed nothing */
export const highlight = (source: string, language?: Language): string =>
  pagePortal().highlight?.(source, language) ?? escapeHtml(source);

/* a file of settings such as a project file, which is of no tool: it has no keywords, and its comments start with # */
const SETTINGS: Language = { endings: [], words: '', comment: /^(.*?)(?<!\S)(#.*)$/ };

/* what a file is highlighted as: the language its name ends as, or else as the storage says of the file */
export const languageOf = (name: string, said = ''): Language | undefined => {
  /* the languages come the first time a file is highlighted, and the page is drawn again once they are here */
  void pagePortal().languagesReady?.()?.catch(ignored('ide/code'));
  return (
    lookedAs(name) ??
    pagePortal().languages.find(language => language.endings.some(ending => name.endsWith(ending))) ??
    (said === 'settings' ? SETTINGS : undefined)
  );
};

/* ---- typing in a file (spec 096, FR-018, FR-020) ----------------------------------------------------------------- */

/* A text somebody is typing in. It is saved by itself a moment after the last key, as an IDE of JetBrains saves, over
   the version of the file it was made from. Where the file is another version by then, nothing is written: the text
   stays here, and the person is asked what to do with the two. */
interface Typed {
  text: string;
  /* the text as it was last read or saved, and the version of the file that holds it */
  saved: string;
  base: string;
  /* the file as it is on disk now, where that is another than the text here was made from */
  onDisk?: { text: string; version: string; shown: boolean } | undefined;
  timer?: ReturnType<typeof setTimeout> | undefined;
  saving?: Promise<void> | undefined;
  /* the text followed its file since it was drawn last */
  followed?: boolean;
  /* draws it again, where it shows */
  draw?: () => void;
}
const typing = new Map<string, Typed>();
/* every document that is typed in, by its item */
export const everyTyped = (): Iterable<[string, Typed]> => typing.entries();
/* a document is typed in no more */
export const typedNoMore = (key: string): boolean => typing.delete(key);
/* how long after the last key a text is saved */
export const PAUSE = 600;

/* which file an item is, to the storage: an item's own document, or a file beside the items */
const fileAt = (item: Item): { owner: Item; path: string } | undefined =>
  item.pseudo ? { owner: ownerOf(item), path: fileOf(item) } : undefined;

/* whether a text is worked on with others now: as one who hosts it, or as a guest */
const together = (item: Item): boolean => !!pagePortal().guest || sharing().shares(item);
/* A text that others changed while it was typed in, as theirs in a collaboration: what was typed is kept in theirs, and
   nobody is asked, since both are at work on it. */
function keepBoth(typed: Typed, theirs: { text: string; version: string }): void {
  typed.text = mergedText(typed.saved, theirs.text, typed.text);
  [typed.saved, typed.base] = [theirs.text, theirs.version];
  typed.onDisk = undefined;
  typed.followed = true;
}

/* where the cursor of a field is in the text it is given: at the same place of it, whether what changed is before it or
   after it */
export function cursorIn(field: HTMLTextAreaElement, text: string): number {
  const at = field.selectionStart;
  const after = field.value.slice(at);
  return !text.startsWith(field.value.slice(0, at)) && text.endsWith(after)
    ? text.length - after.length
    : Math.min(at, text.length);
}

/* Saves what was typed, unless it is saved already or waits for the person to choose. What was typed while the text
   before it is being saved is saved as soon as that is answered: whoever asks for it by then, the pause after the
   last key or the person going elsewhere, has waited, and a pause more would leave the file without its end for as
   long, with nobody typing a key that ends it. */
export function save(item: Item, typed: Typed): Promise<void> {
  clearTimeout(typed.timer);
  typed.timer = undefined;
  if (typed.saving) {
    return typed.saving.then(() => save(item, typed));
  }
  if (typed.onDisk || typed.text === typed.saved) {
    return Promise.resolve();
  }
  const text = typed.text;
  typed.saving = openedProject()
    .content.save(item, text, typed.base, fileAt(item))
    .then(
      version => {
        typed.base = version;
        typed.saved = text;
        /* A text that is saved can be what was wrong with its file, or what is wrong now, and can say that its item
           is another: an .adp that is put right is the table again. The stores tell of that, the page's own change as
           well, and the parts that read them are drawn again. */
      },
      async (error: unknown) => {
        if (!(error instanceof Refused) || error.code !== 'conflict') {
          refused(error);
          return;
        }
        /* the file is another by now: it is read as it is, and both are kept */
        const now = await openedProject().content.again(item, fileAt(item));
        if (now.text === typed.text) {
          [typed.base, typed.saved] = [now.version, now.text];
        } else if (together(item)) {
          keepBoth(typed, now);
        } else {
          typed.onDisk = { ...now, shown: false };
        }
      },
    )
    .catch(refused)
    .finally(() => {
      typed.saving = undefined;
      /* what was typed while it was saved is saved next */
      if (typed.text !== typed.saved && !typed.onDisk) {
        typed.timer = setTimeout(() => void save(item, typed), PAUSE);
      }
      typed.draw?.();
    });
  return typed.saving;
}
/* Saves every text that was typed in and not saved yet, as when the person goes elsewhere. What was typed while the
   text before it was being saved waits for that save, and is saved then: or Undo right after it would take back the
   save and leave what was typed since. */
export const saveTyped = (): Promise<unknown> =>
  Promise.all(
    [...typing].map(async ([id, typed]) => {
      /* a save that somebody asked for meanwhile starts when the one before it is answered, so it is waited for too */
      for (;;) {
        if (typed.saving) {
          await typed.saving;
        } else if (typed.timer) {
          await save(present(itemOfTyped.get(id), 'itemOfTyped.get(id)'), typed);
        } else {
          break;
        }
      }
    }),
  );
const itemOfTyped = new Map<string, Item>();
/* the item of a document that was typed in is let go */
export const forgetsTyped = (key: string): boolean => itemOfTyped.delete(key);

/* The text of a file that can be saved, as it is typed in. stored is the file as the storage has it, or nothing while
   that is on its way: the text here does not wait for it. */
export function typedIn(item: Item, stored: (FileState & { text: string }) | undefined): Typed | undefined {
  let typed = typing.get(item.id);
  if (!stored) {
    return typed;
  }
  if (!typed) {
    if (!stored.editable) {
      return undefined;
    }
    typed = { text: stored.text, saved: stored.text, base: stored.version };
    typing.set(item.id, typed);
    itemOfTyped.set(item.id, item);
  } else if (stored.version !== typed.base && !typed.saving) {
    /* the file changed on disk. A text nobody typed in follows it; one that is the same already is no other; and one
       that was typed in is kept beside it */
    if (typed.text === typed.saved || stored.text === typed.text) {
      typed.followed = typed.text !== stored.text;
      typed.text = typed.saved = stored.text;
      typed.base = stored.version;
      typed.onDisk = undefined;
    } else if (together(item)) {
      keepBoth(typed, stored);
      typed.timer ??= setTimeout(() => void save(item, present(typing.get(item.id), 'typing.get(item.id)')), PAUSE);
    } else if (typed.onDisk?.version !== stored.version) {
      typed.onDisk = { ...stored, shown: !!typed.onDisk?.shown };
    }
  }
  return typed;
}

/* a text as git is asked for it: an item's own file, or a file beside the items */
export const gitFile = (item: Item): FileNamed =>
  item.pseudo ? { item: ownerOf(item), file: fileOf(item) } : { item, file: '' };
const fileName = (item: Item): string => (item.pseudo ? item.name : disk(item));

/* "Annotate with Git Blame": the texts that show, beside each line, the commit that last changed it. What git says is
   of the file as it was committed last, so that text is read with it, and the annotations stand beside the lines of
   the text here that are lines of it. */
interface Annotations {
  /* the state of the repository they were asked for */
  asked: string;
  lines?: readonly LineBy[];
  head?: string;
  /* the annotations beside the text they were last put beside */
  beside?: { text: string; lines: Array<BlameLine | null> };
}
const annotations = new Map<string, Annotations>();
export const annotated = (item: Item): boolean => annotations.has(item.id);
/* shows the annotations of a text where it shows, or takes them away: "Close Annotations" */
export function annotate(item: Item, on = true): void {
  if (on) {
    annotations.set(item.id, { asked: '' });
  } else {
    annotations.delete(item.id);
  }
  toolChanged();
}
const linesOf = (text: string): string[] => text.split('\n').map(line => line.replace(/\r$/, ''));
/* the annotations of a text as they stand beside it, or nothing where it has none; they are read where they were not
   read for the repository as it is */
export function blameOf(item: Item, text: string | undefined): Blame | null {
  const notes = annotations.get(item.id);
  if (!notes) {
    return null;
  }
  const asked = String(openedProject().git.revision);
  if (notes.asked !== asked) {
    notes.asked = asked;
    const file = gitFile(item);
    Promise.all([openedProject().git.annotate(file), openedProject().git.diff(file)]).then(
      ([lines, both]) => {
        if (annotations.get(item.id) !== notes || notes.asked !== asked) {
          return;
        }
        [notes.lines, notes.head] = [lines, both.before ?? ''];
        delete notes.beside;
        toolChanged();
      },
      (error: unknown) => {
        /* a file that was never committed has no line a commit changed: it is said, and nothing is annotated */
        if (annotations.get(item.id) !== notes) {
          return;
        }
        annotations.delete(item.id);
        refused(error);
        toolChanged();
      },
    );
  }
  const show = (hash: string): void => gitPart()?.commitShown(hash);
  if (!notes.lines || notes.head === undefined || text === undefined) {
    return { lines: [], show };
  }
  if (notes.beside?.text !== text) {
    const lines: Array<BlameLine | null> = [];
    let at = 0;
    for (const line of compared(linesOf(notes.head), linesOf(text))) {
      if (line.mark === '-') {
        at++;
      } else if (line.mark === '+') {
        lines.push(null);
      } else {
        const by = notes.lines[at++];
        lines.push(
          by
            ? {
                hash: by.hash,
                date: nth(inFull(by.at).split(','), 0),
                author: by.author,
                message: `${by.hash} ${by.message}`,
              }
            : null,
        );
      }
    }
    notes.beside = { text, lines };
  }
  return { lines: notes.beside.lines, show };
}
/* What a right click beside a text offers: its annotations, its difference and its history. A right click in the
   field a text is typed in is the field's own. */
export function beside(item: Item, event: MouseEvent): void {
  if (event.target instanceof HTMLTextAreaElement) {
    helpMenu(event);
    return;
  }
  event.preventDefault();
  const on = annotated(item);
  const [file, name] = [gitFile(item), fileName(item)];
  menu(
    [
      {
        label: on ? 'Close Annotations' : 'Annotate with Git Blame',
        action: () => {
          annotate(item, !on);
        },
      },
      '-',
      {
        label: 'Show Diff',
        shortcut: KEYS.diff,
        icon: 'diff',
        action: () => {
          diffLocal(file, name);
        },
      },
      { label: 'Show History', icon: 'clock', action: () => gitPart()?.history(file, name) },
    ],
    event.clientX,
    event.clientY,
  );
}

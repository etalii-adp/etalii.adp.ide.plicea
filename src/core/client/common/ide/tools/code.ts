/* Editor: plain text with light highlighting. It shows the stored form of an item, and the files of the File System
   view. The languages it knows are those the tools say (language.ts in the folder of a tool), and it highlights
   them as the code designer does (src/tools/base/library-designers/0.0.1/code/), which tools show their text in. */
import { h } from 'preact';
import { draw, escapeHtml } from '../../dom';
import type { Language } from '../../../../platform/client/language';
import { menu } from '../../popups';
import { mergedText, Refused, type FileNamed, type FileState, type Item, type LineBy } from '../../../../storage';
import { inFull } from '../../../../storage/text';
import { debugPart, gitPart, languagePart } from '../given-parts';
import { KEYS } from '../../keys';
import { binary, disk, fileOf, ownerOf, pathIn } from '../model';
import { pagePortal } from '../portal';
import { sharing } from '../sharing';
import { state as shownNow, toolChanged } from '../state';
import { openedProject, refused } from '../storage';
import { Code, CodeEditor } from './code.tsx';
import { helpIn, helpMenu, helpPressed } from './code-help';
import { underlinesOf } from './code-marks';
import type { Blame, BlameLine } from './code-shared';
import { diffLocal } from './diff';
import { compared, difference } from '../../../../git/diff/difference';
import type { PageTool } from './shared';
import type { PageLanguage } from '../../tool/kit';
import { lookedAs, lookOf } from '../looks';
import { offsetOf, textPlaceOf } from '../text-place';
import { present } from '../../../../platform/present';

/* a text highlighted as its language, by what the page was handed, or plain where it was handed nothing */
const highlight = (source: string, language?: Language): string =>
  pagePortal().highlight?.(source, language) ?? escapeHtml(source);

/* a file of settings such as a project file, which is of no tool: it has no keywords, and its comments start with # */
const SETTINGS: Language = { endings: [], words: '', comment: /^(.*?)(?<!\S)(#.*)$/ };

/* what a file is highlighted as: the language its name ends as, or else as the storage says of the file */
const languageOf = (name: string, said = ''): Language | undefined => {
  /* the languages come the first time a file is highlighted, and the page is drawn again once they are here */
  void pagePortal()
    .languagesReady?.()
    ?.catch(() => undefined);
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
  onDisk?: { text: string; version: string; shown: boolean };
  timer?: ReturnType<typeof setTimeout>;
  saving?: Promise<void>;
  /* the text followed its file since it was drawn last */
  followed?: boolean;
  /* draws it again, where it shows */
  draw?: () => void;
}
const typing = new Map<string, Typed>();
/* how long after the last key a text is saved */
const PAUSE = 600;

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
function cursorIn(field: HTMLTextAreaElement, text: string): number {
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
function save(item: Item, typed: Typed): Promise<void> {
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

/* The text of a file that can be saved, as it is typed in. stored is the file as the storage has it, or nothing while
   that is on its way: the text here does not wait for it. */
function typedIn(item: Item, stored: (FileState & { text: string }) | undefined): Typed | undefined {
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
function blameOf(item: Item, text: string | undefined): Blame | null {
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
        [notes.lines, notes.head, notes.beside] = [lines, both.before ?? '', undefined];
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
                date: inFull(by.at).split(',')[0],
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
function beside(item: Item, event: MouseEvent): void {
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

/* what the Tab key types: a tab where the lines of the text start with tabs, and two spaces otherwise */
const indentOf = (text: string): string => (/^\t/m.test(text) ? '\t' : '  ');

/* A document that is kept as no real file, as a real file holds it: one thing to a line. What is no document is as it
   is. */
function laidOut(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

/* The editor of a kind. The text of an item is of the language of the kind, where its tool says one, and else of the
   language the name it has on disk ends as; a file of the File System view is of the language of its own name. With
   laid, what shows is the document of an item whose tool shows it in another way as well. */
export const codeTool =
  (of?: Language, laid = false): PageTool =>
  (area, item) => {
    show(area, item, item, of, laid);
  };
/* A file an item has, shown as that item in the way that is its text: the .adp of a level. It is the file the File
   System view shows, typed in and saved as there. */
export const fileTool = (area: HTMLElement, file: Item, as: Item): void => {
  show(area, file, as, undefined, false);
};

/* whether an area shows a text that is typed in, or what is asked of one that changed on disk */
const typedShows = (area: HTMLElement): boolean => !!area.querySelector('textarea.typed, .on-disk');

/* shows the text of an item, or of a file, in the tab of an item (as) */
function show(area: HTMLElement, item: Item, as: Item, of: Language | undefined, laid: boolean): void {
  const isBinary = binary(item);
  /* a binary file has no text to ask for; of anything else the text may still be on its way */
  const file = item.pseudo && !isBinary ? openedProject().content.file(ownerOf(item), fileOf(item)) : undefined;
  /* a file that is not text, is too large or could not be read says so, and nothing of it is shown */
  const state = item.pseudo ? file : openedProject().content.state(item);
  const kept = isBinary ? '' : item.pseudo ? file?.text : openedProject().content.text(item);
  const text = laid && kept && !state?.version ? laidOut(kept) : kept;
  const why = isBinary ? '' : state?.notText;
  /* the colors of a language are those of its tool, by the endings of its files, also where the tool of the item names
     the language */
  const language = item.pseudo
    ? languageOf(item.name, file?.syntax)
    : of
      ? (lookedAs(disk(item), of.endings) ?? of)
      : languageOf(disk(item));
  const look = lookOf(language);
  /* a text that showed before and is saved is no longer held here: it is read from the storage when it shows again */
  for (const [id, other] of typing) {
    if (id !== item.id && !other.timer && !other.saving && !other.onDisk) {
      typing.delete(id);
      itemOfTyped.delete(id);
    }
  }
  const typed =
    isBinary || why ? undefined : typedIn(item, state && text !== undefined ? { ...state, text } : undefined);
  if (typed) {
    /* not over another tab, and not over another way the item shows in: a text can be saved after the person went
         elsewhere */
    const again = (): void => {
      if (area.isConnected && shownNow.document.id === as.id && typedShows(area)) {
        show(area, item, as, of, laid);
      }
    };
    typed.draw = again;
    const onDisk = typed.onDisk;
    draw(
      area,
      h(CodeEditor, {
        key: item.id,
        text: typed.text,
        lines: highlight(typed.text || ' ', language),
        look,
        blame: blameOf(item, typed.text),
        marks: underlinesOf(typed.text, foundIn(item)),
        menu: (event: MouseEvent) => {
          beside(item, event);
        },
        onDisk: onDisk
          ? {
              name: item.pseudo ? item.name : disk(item),
              difference: onDisk.shown ? difference(onDisk.text, typed.text) : null,
              show: () => {
                onDisk.shown = !onDisk.shown;
                again();
              },
              load: () => {
                typed.text = typed.saved = onDisk.text;
                typed.base = onDisk.version;
                typed.onDisk = undefined;
                again();
              },
              keep: () => {
                typed.base = onDisk.version;
                typed.onDisk = undefined;
                void save(item, typed);
                again();
              },
            }
          : null,
        type: (now: string) => {
          typed.text = now;
          clearTimeout(typed.timer);
          typed.timer = setTimeout(() => void save(item, typed), PAUSE);
          again();
        },
        press: (event: KeyboardEvent) => {
          if (helpPressed(event)) {
            return;
          }
          if (event.key !== 'Tab' || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) {
            return;
          }
          event.preventDefault();
          /* typed as a key types it, so that the field's own undo takes it back */
          document.execCommand('insertText', false, indentOf(typed.text));
        },
        leave: () => void save(item, typed),
      }),
    );
    /* A field somebody typed in keeps what it holds while it is drawn again (common/dom.ts). Where the text followed
         its file meanwhile, as after Undo, the field is given the text: or the next key would bring back what the
         file no longer holds. */
    const field = typed.followed ? area.querySelector<HTMLTextAreaElement>('textarea.typed') : null;
    typed.followed = false;
    if (field && field.value !== typed.text) {
      const at = cursorIn(field, typed.text);
      field.value = typed.text;
      field.setSelectionRange(at, at);
    }
    breakpointsIn(area, item);
    languageOfShown(item, typed.text);
    helpIn(area, item);
    placed(area, item, typed.text);
    return;
  }
  draw(
    area,
    h(Code, {
      key: item.id,
      unshown: isBinary
        ? `${item.name} is a binary file, so there is no text to show.`
        : why
          ? `${item.pseudo ? item.name : disk(item)} is not opened. ${why}`
          : null,
      lines: isBinary || why || text === undefined ? undefined : highlight(text || ' ', language),
      look,
      blame: isBinary || why ? null : blameOf(item, text),
      menu: (event: MouseEvent) => {
        beside(item, event);
      },
    }),
  );
  breakpointsIn(area, item);
  if (text !== undefined && !isBinary && !why) {
    languageOfShown(item, text);
    placed(area, item, text);
  }
}

/* Tells the part for languages (ide-language) the text of a file as it shows, where the page was given the part: a
   language tool that serves the file's ending has its language service look at it. */
function languageOfShown(item: Item, text: string): void {
  const address = pathIn(item);
  if (address) {
    languagePart()?.shown(item, address, text);
  }
}

/* what the language service of a file found in it, where the page was given the part: what the editor underlines */
const foundIn = (item: Item): ReturnType<PageLanguage['marks']> => {
  const address = pathIn(item);
  return (address && languagePart()?.marks(address)) || [];
};

/* ---- breakpoints (ide-debug) ------------------------------------------------------------------------------------- */

/* how wide the numbers beside the lines are, where a click sets or takes away a breakpoint (tools.css, .code div::before) */
const GUTTER = 58;
/* the item each area shows the text of now, for the one click handler an area is given */
const shownIn = new WeakMap<HTMLElement, Item>();

/* the lines of a text as the page drew them: under the field a text is typed in, beside the annotations, or as they are */
const drawnLines = (code: HTMLElement): HTMLElement[] => {
  const under = [...code.querySelectorAll<HTMLElement>('.lines > div')];
  return under.length ? under : [...code.querySelectorAll<HTMLElement>(':scope > div')];
};

/* Marks the lines of a file a tool debugs: a red dot beside each line that holds a breakpoint (hollow where the program
   that is debugged cannot stop there), and the line a program stopped at, as a JetBrains IDE marks them. A click
   beside a line's number sets a breakpoint there, or takes it away. Which files take breakpoints is the tools' to say
   (ToolKind.debugs); everything else is debugging's own (ide-debug). */
function breakpointsIn(area: HTMLElement, item: Item): void {
  const debug = debugPart();
  const code = area.querySelector<HTMLElement>('.code');
  if (!code) {
    return;
  }
  const address = pathIn(item);
  const takes = !!debug && !!address && !binary(item) && debug.takes(address);
  code.classList.toggle('debugs', takes);
  shownIn.set(area, item);
  if (!area.dataset.breakpoints) {
    area.dataset.breakpoints = 'on';
    area.addEventListener('click', event => clickedBeside(area, event));
  }
  const marks = takes ? debug.marks(address) : { breakpoints: [] };
  const on = new Map(marks.breakpoints.map(one => [one.line, one.verified]));
  drawnLines(code).forEach((line, at) => {
    const verified = on.get(at + 1);
    line.classList.toggle('bp', verified !== undefined);
    line.classList.toggle('bp-off', verified === false);
    line.classList.toggle('bp-at', marks.stopped === at + 1);
  });
}

function clickedBeside(area: HTMLElement, event: MouseEvent): void {
  const item = shownIn.get(area);
  const code = area.querySelector<HTMLElement>('.code.debugs');
  const line = event.target instanceof HTMLElement ? event.target : null;
  if (!item || !code || !line || event.offsetX >= GUTTER) {
    return;
  }
  const at = drawnLines(code).indexOf(line);
  if (at < 0) {
    return;
  }
  event.preventDefault();
  debugPart()?.toggle(pathIn(item), at + 1);
}

/* Shows a text at the place it was opened at, where it was opened at one (text-place.ts): the cursor there where the
   text is typed in, and its line in sight either way. */
function placed(area: HTMLElement, item: Item, text: string): void {
  const at = textPlaceOf(item.id);
  if (!at) {
    return;
  }
  const field = area.querySelector<HTMLTextAreaElement>('textarea.typed');
  const scroller = area.querySelector<HTMLElement>('.code');
  if (field) {
    const offset = offsetOf(text, at);
    field.focus();
    field.setSelectionRange(offset, offset);
  }
  if (!scroller) {
    return;
  }
  const height = Number.parseFloat(getComputedStyle(field ?? scroller).lineHeight) || 18;
  scroller.scrollTop = Math.max(0, (at.line - 1) * height - scroller.clientHeight / 3);
}

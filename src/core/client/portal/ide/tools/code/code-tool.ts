/* Draws a file as text: its lines, its marks and its breakpoints. */
import type { Language } from '../../../../../platform/client/language';
import type { PageTool } from '../tool-parts';
import type { Item } from '../../../../../storage';
import { binary, fileOf } from '../../model/shown-items';
import { openedProject } from '../../storage';
import { disk, ownerOf, pathIn } from '../../model';
import {
  PAUSE,
  beside,
  blameOf,
  cursorIn,
  everyTyped,
  forgetsTyped,
  highlight,
  languageOf,
  save,
  typedIn,
  typedNoMore,
} from '../code';
import { lookOf, lookedAs } from '../../documents/looks';
import { state as shownNow } from '../../state';
import { draw } from '../../../dom';
import { h } from 'preact';
import { Code, CodeEditor } from '../code.tsx';
import { underlinesOf } from '../code-marks';
import { difference } from '../../../../../git/diff/difference';
import { helpIn, helpPressed } from '../code-help/help-pressed';
import { debugPart, languagePart } from '../../window/given-parts';
import type { PageLanguage } from '../../../tool/kit';
import { offsetOf, textPlaceOf } from '../../documents/text-place';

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
  for (const [id, other] of everyTyped()) {
    if (id !== item.id && !other.timer && !other.saving && !other.onDisk) {
      typedNoMore(id);
      forgetsTyped(id);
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
    /* A field somebody typed in keeps what it holds while it is drawn again (portal/dom.ts). Where the text followed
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
  return address ? (languagePart()?.marks(address) ?? []) : [];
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
    area.addEventListener('click', event => {
      clickedBeside(area, event);
    });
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

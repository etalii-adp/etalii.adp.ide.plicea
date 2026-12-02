/* Editor: plain text with light highlighting. It shows the stored form of an item, and the files of the File System
   view. The languages it knows are those the tools say (tools-language.ts in the folder of a tool). */
import { h } from 'preact';
import { draw, escapeHtml } from '../../common/dom';
import { LANGUAGES } from '../../tools/adp/tools-languages';
import type { Language } from '../../tools/language';
import { Refused, type FileState, type Item } from '../../storage';
import { binary, disk, fileOf, ownerOf } from '../model';
import { project, refused } from '../storage';
import { Code, CodeEditor } from './code.tsx';
import { difference } from './difference';
import type { Tool } from './shared';

/* the keywords of a language, as what marks them in a line that has its strings and numbers marked already */
const keywordsOf = (language: Language): RegExp =>
  new RegExp(`(<span[^>]*>.*?</span>)|\\b(${language.words})\\b`, language.anyCase ? 'gi' : 'g');
/* the comment a line ends with, in a text of no language */
const COMMENT = /^(.*?)((?:--|#|\/\/) .*|#$)$/;
/* a file of settings such as a project file, which is of no tool: it has no keywords, and its comments start with # */
const SETTINGS: Language = { endings: [], words: '', comment: /^(|.*?\s)(#.*)$/ };

/* a text as highlighted lines: strings, numbers and comments, the keywords of its language, and without a language the
   keys of a .adp file */
export function highlight(source: string, language?: Language): string {
  const plain = !language || !!language.keys;
  const keywords = language?.words ? keywordsOf(language) : undefined;
  const marks = plain
    ? /(&quot;[^&]*?&quot;|'[^']*')|\b(\d+(?:\.\d+)?)\b|^(\s*-?\s*)([\w.@-]+)(:)(?=\s|$)/g
    : /(&quot;(?:(?!&quot;).)*&quot;|'[^']*')|(?<![\w.])(\d+(?:\.\d+)?)\b/g;
  return source
    .split('\n')
    .map(line => {
      const match = line.match(language?.comment ?? COMMENT);
      const comment = match ? match[2] : '';
      let code = escapeHtml(match ? match[1] : line).replace(
        marks,
        (_all, quoted?: string, numeral?: string, lead?: string, key?: string, colon?: string) =>
          quoted
            ? `<span class="s">${quoted}</span>`
            : numeral
              ? `<span class="nu">${numeral}</span>`
              : `${lead}<span class="ky">${key}</span>${colon}`,
      );
      if (keywords)
        code = code.replace(
          keywords,
          (_all, span?: string, word?: string) => span || `<span class="kw">${word}</span>`,
        );
      return `<div>${code}${comment ? `<span class="cm">${escapeHtml(comment)}</span>` : ''}</div>`;
    })
    .join('');
}

/* what a file is highlighted as: the language its name ends as, or else as the storage says of the file */
const languageOf = (name: string, said = ''): Language | undefined =>
  LANGUAGES.find(language => language.endings.some(ending => name.endsWith(ending))) ??
  (said === 'settings' ? SETTINGS : undefined);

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
  /* draws it again, where it shows */
  draw?: () => void;
}
const typing = new Map<string, Typed>();
/* how long after the last key a text is saved */
const PAUSE = 600;

/* which file an item is, to the storage: an item's own document, or a file beside the items */
const fileAt = (item: Item): { owner: Item; path: string } | undefined =>
  item.pseudo ? { owner: ownerOf(item), path: fileOf(item) } : undefined;

/* saves what was typed, unless it is saved already, is being saved, or waits for the person to choose */
function save(item: Item, typed: Typed): Promise<void> {
  clearTimeout(typed.timer);
  typed.timer = undefined;
  if (typed.saving) return typed.saving;
  if (typed.onDisk || typed.text === typed.saved) return Promise.resolve();
  const text = typed.text;
  typed.saving = project.content
    .save(item, text, typed.base, fileAt(item))
    .then(
      version => {
        typed.base = version;
        typed.saved = text;
      },
      async (error: unknown) => {
        if (!(error instanceof Refused) || error.code !== 'conflict') return refused(error);
        /* the file is another by now: it is read as it is, and both are kept */
        const now = await project.content.again(item, fileAt(item));
        if (now.text === typed.text) [typed.base, typed.saved] = [now.version, now.text];
        else typed.onDisk = { ...now, shown: false };
      },
    )
    .catch(refused)
    .finally(() => {
      typed.saving = undefined;
      /* what was typed while it was saved is saved next */
      if (typed.text !== typed.saved && !typed.onDisk) typed.timer = setTimeout(() => void save(item, typed), PAUSE);
      typed.draw?.();
    });
  return typed.saving;
}
/* saves every text that was typed in and not saved yet, as when the person goes elsewhere */
export const saveTyped = (): Promise<unknown> =>
  Promise.all([...typing].map(([id, typed]) => (typed.timer ? save(itemOfTyped.get(id)!, typed) : typed.saving)));
const itemOfTyped = new Map<string, Item>();

/* The text of a file that can be saved, as it is typed in. stored is the file as the storage has it, or nothing while
   that is on its way: the text here does not wait for it. */
function typedIn(item: Item, stored: (FileState & { text: string }) | undefined): Typed | undefined {
  let typed = typing.get(item.id);
  if (!stored) return typed;
  if (!typed) {
    if (!stored.editable) return undefined;
    typed = { text: stored.text, saved: stored.text, base: stored.version };
    typing.set(item.id, typed);
    itemOfTyped.set(item.id, item);
  } else if (stored.version !== typed.base && !typed.saving) {
    /* the file changed on disk. A text nobody typed in follows it; one that is the same already is no other; and one
       that was typed in is kept beside it */
    if (typed.text === typed.saved || stored.text === typed.text) {
      typed.text = typed.saved = stored.text;
      typed.base = stored.version;
      typed.onDisk = undefined;
    } else if (typed.onDisk?.version !== stored.version) typed.onDisk = { ...stored, shown: !!typed.onDisk?.shown };
  }
  return typed;
}

/* what the Tab key types: a tab where the lines of the text start with tabs, and two spaces otherwise */
const indentOf = (text: string): string => (/^\t/m.test(text) ? '\t' : '  ');

/* The editor of a kind. The text of an item is of the language of the kind, where its tool says one, and else of the
   language the name it has on disk ends as; a file of the File System view is of the language of its own name. */
export const codeTool =
  (of?: Language): Tool =>
  (area, item) => {
    const isBinary = binary(item);
    /* a binary file has no text to ask for; of anything else the text may still be on its way */
    const file = item.pseudo && !isBinary ? project.content.file(ownerOf(item), fileOf(item)) : undefined;
    const text = isBinary ? '' : item.pseudo ? file?.text : project.content.text(item);
    /* a file that is not text, is too large or could not be read says so, and nothing of it is shown */
    const state = item.pseudo ? file : project.content.state(item);
    const why = isBinary ? '' : state?.notText;
    const language = item.pseudo ? languageOf(item.name, file?.syntax) : (of ?? languageOf(disk(item)));
    /* a text that showed before and is saved is no longer held here: it is read from the storage when it shows again */
    for (const [id, other] of typing)
      if (id !== item.id && !other.timer && !other.saving && !other.onDisk) {
        typing.delete(id);
        itemOfTyped.delete(id);
      }
    const typed =
      isBinary || why ? undefined : typedIn(item, state && text !== undefined ? { ...state, text } : undefined);
    if (typed) {
      const again = (): void => {
        if (area.isConnected) codeTool(of)(area, item);
      };
      typed.draw = again;
      const onDisk = typed.onDisk;
      draw(
        area,
        h(CodeEditor, {
          key: item.id,
          text: typed.text,
          lines: highlight(typed.text || ' ', language),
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
            if (event.key !== 'Tab' || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
            event.preventDefault();
            /* typed as a key types it, so that the field's own undo takes it back */
            document.execCommand('insertText', false, indentOf(typed.text));
          },
          leave: () => void save(item, typed),
        }),
      );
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
      }),
    );
  };

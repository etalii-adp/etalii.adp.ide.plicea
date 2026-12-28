/* The colors a text is shown in, as the tool of its language says them (ToolClient.look): which language a file has, by
   what its name ends as, and the style sheet of every language, which follows what the settings of the tools hold. The
   text editor asks here, and the page adds nothing of any language itself. */
import { lookClass, type Language } from '../../../../platform/client/language';
import type { ServedLook } from '../../../contract/page-parts';
import { onSettingsChanged, toolSettingsHeld } from '../dialogs/layered/apply-layered';
import { TOOL_SETTING_KEY } from '../dialogs/layered';
import { pagePortal } from '../window/portal';

const looks = (): readonly ServedLook[] => pagePortal().views.looks?.() ?? [];

/* a look as a language the texts are marked by, once for each, and the class the texts of it have */
const languages = new WeakMap<ServedLook['look'], Language>();
const classes = new WeakMap<Language, string>();
function languageOf({ name, serves, look }: ServedLook): Language {
  let language = languages.get(look);
  if (!language) {
    language = { endings: serves, words: '', comment: /(?!)/, grammar: look.grammar };
    languages.set(look, language);
    classes.set(language, lookClass(name));
  }
  return language;
}

/** The language whose tool says how a file is colored: the one with the longest ending its name has, or else the one
    that serves an ending of the language the file is said to be of. */
export function lookedAs(name: string, endings: readonly string[] = []): Language | undefined {
  const here = looks();
  const [best] = here
    .flatMap(one => one.serves.filter(ending => name.endsWith(ending)).map(ending => ({ one, ending })))
    .sort((one, other) => other.ending.length - one.ending.length);
  const found = best?.one ?? here.find(one => one.serves.some(ending => endings.includes(ending)));
  return found && languageOf(found);
}
/** The class a text of a language has on the page, by which its colors hold; none where its tool says no colors. */
export const lookOf = (language: Language | undefined): string => (language && classes.get(language)) ?? '';

/* the style sheet of the languages, and what it holds: it is made anew only where that changed */
let sheet: CSSStyleSheet | undefined;
let styled = '';
function restyle(): void {
  const here = looks();
  if (!here.length) {
    return;
  }
  const held = toolSettingsHeld();
  const style = here
    .map(({ name, look }) => look.style(key => held.get(`${TOOL_SETTING_KEY}${name}.${key}`)))
    .join('\n');
  if (style === styled) {
    return;
  }
  styled = style;
  if (!sheet) {
    sheet = new CSSStyleSheet();
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }
  sheet.replaceSync(style);
}
/** Keeps the colors of the languages as their settings say, from the moment a project is open. */
export function followLooks(): void {
  onSettingsChanged(restyle);
  pagePortal().onToolArrived?.(restyle);
  restyle();
}

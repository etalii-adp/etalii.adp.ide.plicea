/* What the template colors.tsx works out without markup: which scheme of a language is looked at and which element of
   it, what is changed of them, and the files they are read from and written to. */
import type { RefObject } from 'preact';
import { useMemo, useRef, useState } from 'preact/hooks';
import type { DrawnSetting } from '../../../../../core/client/common/tool/kit';
import { piecesOf, type Piece } from '../../../../base/library-designers/0.0.1/client/public';
import { bundled, shownName, type Theme } from '../bundled';
import { readIcls, writeIcls } from '../icls';
import {
  freeName,
  keptIn,
  keptText,
  lineNamed,
  namesIn,
  ownNamed,
  toExport,
  withAttribute,
  withColor,
  withCopy,
  withImported,
  withName,
  without,
  type Kept,
} from '../kept';
import { fallbacksOf, keysFor, labelOf, type LanguageColors } from '../language';
import {
  EDITOR_COLOR_KEYS,
  EDITOR_COLORS,
  editorColor,
  fallbackOf,
  INHERITS,
  resolve,
  TEXT,
  type EditorColor,
  type Look,
} from '../scheme';
import { cssOf, editorCss } from '../style';

/* an element as the list shows it: under the heading of its group, or under the language's own */
export interface ListedElement {
  readonly key: string;
  readonly label: string;
}
export interface ElementGroup {
  readonly title: string;
  readonly elements: readonly ListedElement[];
}
/** The elements of a language in their groups, those of the text as a whole first. */
export function groupsOf(language: LanguageColors): ElementGroup[] {
  const groups = new Map<string, ListedElement[]>([
    [
      'General',
      [{ key: TEXT, label: 'Default text' }, ...EDITOR_COLOR_KEYS.map(key => ({ key, label: EDITOR_COLORS[key] }))],
    ],
  ]);
  for (const [key, said] of language.elements) {
    const [first = '', ...rest] = said.split('//');
    const title = rest.length ? first : 'Language';
    groups.set(title, [...(groups.get(title) ?? []), { key, label: rest.join(': ') || first }]);
  }
  return [...groups].map(([title, elements]) => ({ title, elements }));
}

const isEditorColor = (key: string): key is EditorColor => Object.hasOwn(EDITOR_COLORS, key);
/* whether the page is dark now (src/core/client/common/css/tokens.css) */
const themeNow = (): Theme => {
  const said = document.documentElement.dataset.theme;
  return said === 'light' || (said !== 'dark' && matchMedia('(prefers-color-scheme: light)').matches)
    ? 'light'
    : 'dark';
};

/* hands a text to the browser as a file it downloads */
function download(text: string, name: string): void {
  const link = document.createElement('a');
  const url = URL.createObjectURL(new Blob([text], { type: 'application/xml' }));
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}
/** The name of the file of a scheme: its own, without what a file's name cannot hold. */
export const fileNameOf = (name: string): string => `${name.replace(/[\\/:*?"<>|]/g, '_')}.icls`;

/** The scheme that is looked at, and what a person does to it. */
export interface SchemeColors {
  readonly kept: Kept;
  readonly groups: readonly ElementGroup[];
  readonly pieces: readonly Piece[];
  readonly locked: boolean;
  /* the schemes there are, each by its name and as it is called in a list */
  readonly names: ReadonlyArray<{ readonly name: string; readonly label: string }>;
  readonly name: string;
  /* whether something of it is kept: it was changed, copied or imported */
  readonly own: boolean;
  /* whether it comes with IntelliJ IDEA, so that it has its name and cannot be taken away */
  readonly ships: boolean;
  readonly see: (name: string) => void;
  readonly useFor: (theme: Theme, name: string) => void;
  readonly copy: () => void;
  /* the name that is typed for it, while it is renamed */
  readonly naming: string | undefined;
  readonly startNaming: () => void;
  readonly typeName: (name: string) => void;
  readonly stopNaming: () => void;
  readonly rename: () => void;
  readonly remove: () => void;
  readonly file: RefObject<HTMLInputElement | null>;
  readonly fault: string;
  readonly read: (chosen: File | undefined) => Promise<void>;
  readonly write: () => void;
  /* the element that is chosen, and how it looks */
  readonly key: string;
  readonly choose: (key: string) => void;
  readonly element: ListedElement | undefined;
  readonly editor: { readonly key: EditorColor; readonly color: string } | undefined;
  readonly recolor: (color: string) => void;
  readonly looks: Look;
  /* the color a field starts with where the element has none of its own */
  readonly textColors: { readonly fg: string; readonly bg: string };
  readonly inherits: { readonly on: boolean; readonly from: string } | undefined;
  readonly inherit: (on: boolean) => void;
  readonly change: (look: Look) => void;
  /* what an element looks like in the list and in the sample */
  readonly css: (key: string) => Record<string, string>;
  readonly page: Record<string, string>;
}
/** Works out the scheme that is looked at from the value of the setting, and keeps what a person changes of it. */
export function useColors(props: DrawnSetting, language: LanguageColors): SchemeColors {
  const { value, locked } = props;
  const kept = useMemo(() => keptIn(value), [value]);
  const fallbacks = useMemo(() => fallbacksOf(language), [language]);
  const groups = useMemo(() => groupsOf(language), [language]);
  const pieces = useMemo(() => piecesOf(language.sample, language.grammar), [language]);
  const [looked, look] = useState('');
  const [key, choose] = useState(language.elements[0]?.[0] ?? TEXT);
  /* the name that is typed for a scheme, while it is renamed */
  const [naming, setNaming] = useState<string>();
  const [fault, setFault] = useState('');
  const file = useRef<HTMLInputElement>(null);

  const names = namesIn(kept);
  const name = names.includes(looked) ? looked : kept[themeNow()];
  const own = !!ownNamed(kept, name);
  const line = lineNamed(kept, name);
  const set = (now: Kept): void => {
    setFault('');
    props.change(keptText(now) ?? '');
  };
  const see = (now: string): void => {
    setNaming(undefined);
    setFault('');
    look(now);
  };

  const editor = isEditorColor(key) ? { key, color: editorColor(line, key) ?? '000000' } : undefined;
  const resolved = resolve(line, key, fallbacks);
  const fallback = editor ? undefined : fallbackOf(key, fallbacks);
  /* what the default text is where a scheme says nothing of it, as of any other key */
  const text = resolve(line, TEXT, fallbacks).look;
  const element = groups.flatMap(one => one.elements).find(one => one.key === key);

  const change = (now: Look): void => {
    set(withAttribute(kept, name, key, now));
  };

  return {
    kept,
    groups,
    pieces,
    locked,
    names: names.map(one => ({
      name: one,
      label: shownName(one) + (bundled(one) && ownNamed(kept, one) ? ' (changed)' : ''),
    })),
    name,
    own,
    /* whether it comes with IntelliJ IDEA, so that it has its name and cannot be taken away */
    ships: !!bundled(name),
    see,
    useFor: (theme: Theme, now: string): void => {
      set({ ...kept, [theme]: now });
      see(now);
    },
    copy: (): void => {
      const made = withCopy(kept, name);
      set(made.kept);
      see(made.name);
    },
    naming,
    startNaming: (): void => {
      setNaming(name);
    },
    typeName: setNaming,
    stopNaming: (): void => {
      setNaming(undefined);
    },
    rename: (): void => {
      const typed = naming?.trim() ?? '';
      if (typed && typed !== name) {
        const now = freeName(kept, typed);
        set(withName(kept, name, now));
        see(now);
      } else {
        setNaming(undefined);
      }
    },
    remove: (): void => {
      set(without(kept, name));
      see(bundled(name) ? name : '');
    },
    file,
    fault,
    read: async (chosen: File | undefined): Promise<void> => {
      if (!chosen) {
        return;
      }
      const keys = keysFor(language);
      const scheme = readIcls(await chosen.text(), one => keys.has(one));
      if (typeof scheme === 'string') {
        setFault(`${chosen.name} was not imported: ${scheme}`);
        return;
      }
      const made = withImported(kept, scheme);
      set(made.kept);
      see(made.name);
    },
    write: (): void => {
      const scheme = toExport(kept, name);
      download(
        writeIcls(scheme, one => fallbackOf(one, fallbacks)),
        fileNameOf(scheme.name),
      );
    },
    key,
    choose,
    element,
    editor,
    recolor: (color: string): void => {
      if (editor) {
        set(withColor(kept, name, editor.key, color));
      }
    },
    looks: resolved.look,
    /* the color a field starts with where the element has none of its own */
    textColors: { fg: text.fg ?? '000000', bg: text.bg ?? 'ffffff' },
    inherits: fallback ? { on: !!resolved.from, from: labelOf(language, resolved.from ?? fallback) } : undefined,
    inherit: (on: boolean): void => {
      set(withAttribute(kept, name, key, on ? INHERITS : resolved.look));
    },
    change,
    /* what an element looks like in the list and in the sample */
    css: (one: string): Record<string, string> =>
      isEditorColor(one) || one === TEXT ? {} : cssOf(resolve(line, one, fallbacks).look),
    page: editorCss(line),
  };
}

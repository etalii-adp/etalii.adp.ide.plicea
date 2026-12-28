/* The files of a template of the New Project wizard as elements of a recipe. A template is a folder of a tool
   (disk/templates/<template>/), each of its files kept as <name>.txt, so that nothing that checks, builds or tests Plicea
   takes it for code of Plicea; it reaches the tool's disk/wizard.ts with an import of folder-texts: (scripts/folder-texts.mjs).

   What a file says may depend on what was chosen in the wizard, and only what it says: which files there are never does,
   so that the wizard shows the hierarchy it makes. A line that holds only {{#postgres}} (or {{#postgres|mongodb}}, any of
   them) starts lines that are there where that option was chosen, {{^postgres}} lines that are there where none of them
   was, and {{/}} ends them; they are not nested. {{,}} at the end of a line is a comma, but before a
   line that closes what it is in: JSON takes none there. {{word}} is one of the words below. */
import type { KindName } from '../../platform/shapes';
import type { ToolKind, WizardElement, WizardTemplate } from '../../platform/kind';
import { GROUP } from '../../loader/system';
import { nth } from '../../platform/present';
import type { WizardLanguage } from '../../platform/kind/wizard';

/* what a word stands for: the service of each language is reached at the port of that language, and the one a client asks
   is that of the first language that was chosen */
type Ported = Pick<WizardLanguage, 'id' | 'port'>;
function wordsOf(chosen: ReadonlySet<string>, languages: readonly Ported[]): Partial<Record<string, string>> {
  const first = languages.find(language => chosen.has(language.id)) ?? languages.at(0);
  return {
    ...(first ? { language: first.id, api: String(first.port) } : {}),
    ...Object.fromEntries(languages.map(language => [`port-${language.id}`, String(language.port)])),
  };
}

const STARTS = /^\s*\{\{([#^])([\w|-]+)\}\}\s*$/;
const COMMA = '{{,}}';
const ENDS = /^\s*\{\{\/\}\}\s*$/;
/** The text of a file of a template for what was chosen, among the languages of the build. */
export function filled(text: string, chosen: ReadonlySet<string>, languages: readonly Ported[]): string {
  const words = wordsOf(chosen, languages);
  const lines: string[] = [];
  let shown = true;
  for (const line of text.split('\n')) {
    const starts = STARTS.exec(line);
    if (starts) {
      shown =
        nth(starts, 2)
          .split('|')
          .some(option => chosen.has(option)) ===
        (starts[1] === '#');
    } else if (ENDS.test(line)) {
      shown = true;
    } else if (shown) {
      lines.push(
        line.replace(
          /\{\{([\w-]+)\}\}/g,
          (all, word: string) => (Object.hasOwn(words, word) ? words[word] : undefined) ?? all,
        ),
      );
    }
  }
  return lines
    .map((line, at) =>
      line.endsWith(COMMA) ? line.slice(0, -COMMA.length) + (/^\s*[}\]]/.test(lines[at + 1] ?? '') ? '' : ',') : line,
    )
    .join('\n');
}

/* what a file or a folder of a template is, by the endings and names the kinds of the build are kept as */
interface Reading {
  /* the kind of a folder that holds a file of one of these names, with that file as its document */
  readonly folderKind: (files: readonly string[]) => { readonly kind: KindName; readonly document: string } | undefined;
  readonly fileKind: (file: string) => KindName;
}
function readingOf(kinds: readonly ToolKind[], other: KindName): Reading {
  const files = kinds.filter(kind => kind.files && typeof kind.stored === 'string' && kind.stored.startsWith('.'));
  const folders = kinds.flatMap(kind =>
    Array.isArray(kind.stored) && kind.stored.length === 1 && (kind.text ?? false)
      ? [{ kind: kind.name, stored: String(kind.stored[0]) }]
      : [],
  );
  const named = (stored: string, file: string): boolean =>
    stored.startsWith('.') ? file === stored.slice(2) : stored.startsWith('*') && file.endsWith(stored.slice(1));
  return {
    folderKind: held => {
      for (const { kind, stored } of folders) {
        const document = held.find(file => named(stored, file));
        if (document) {
          return { kind, document };
        }
      }
      return undefined;
    },
    fileKind: file =>
      files
        .filter(kind => file.endsWith(String(kind.stored)))
        .sort((a, b) => String(b.stored).length - String(a.stored).length)[0]?.name ?? other,
  };
}

/** The elements of the files of a template, by their folders: a folder that holds the file of a project or a solution is
    one, any other is a group, and a file is of the kind its ending says, or else a source file (other). */
export function elementsOf(
  kinds: readonly ToolKind[],
  other: KindName,
  texts: Readonly<Record<string, string>>,
  template: WizardTemplate,
): WizardElement {
  const reading = readingOf(kinds, other);
  const takes = new Map(kinds.map(kind => [kind.name, kind.takes ?? []]));
  /* a kind the template names, where the build has its tool; else its name says what it is */
  const known = (kind: KindName | undefined): KindName | undefined =>
    kind && (kind === GROUP || takes.has(kind)) ? kind : undefined;
  const root = template.from + '/';
  const mine = Object.entries(texts)
    .filter(([path]) => path.startsWith(root))
    .map(([path, text]) => [path.slice(root.length), text] as const);
  if (!mine.length) {
    throw new Error(`No template is called ${template.from}`);
  }
  const folder = (at: string, name: string, file: string): WizardElement => {
    const inside = mine
      .filter(([path]) => path.startsWith(at))
      .map(([path, text]) => [path.slice(at.length), text] as const);
    const held = inside.filter(([path]) => !path.includes('/'));
    const names = held.map(([path]) => path);
    const said = known(template.kinds?.[at.slice(0, -1)]);
    const found = reading.folderKind(names);
    const kind = said ?? found?.kind ?? GROUP;
    const document = found && kind !== GROUP ? held.find(([path]) => path === found.document) : undefined;
    const children = [
      ...[...new Set(inside.filter(([path]) => path.includes('/')).map(([path]) => nth(path.split('/'), 0)))].map(one =>
        folder(`${at}${one}/`, one, one),
      ),
      ...held
        .filter(one => one !== document)
        .map(([path, text]): WizardElement => ({
          name: path,
          kind: known(template.kinds?.[at + path]) ?? reading.fileKind(path),
          file: path,
          text,
          ...(template.tools?.[at + path] ? { tools: template.tools[at + path] } : {}),
        })),
    ];
    return {
      name,
      kind,
      file,
      accepts: [...new Set<KindName>([...(takes.get(kind) ?? []), ...children.map(child => child.kind), GROUP])],
      children,
      ...(document ? { text: document[1] } : {}),
      ...(template.tools?.[at.slice(0, -1)] ? { tools: template.tools[at.slice(0, -1)] } : {}),
    };
  };
  return { ...folder('', template.name, template.folder), ...(template.ignores ? { ignores: template.ignores } : {}) };
}

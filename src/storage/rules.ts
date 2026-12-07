/* The rules of the hierarchy that a page and the storage in the page both go by, each written once: the name an element
   has on disk and its path, the linked repository it is in, a setting a level has from the level above, how a kind
   reads inside a sentence, and what the New Project wizard offers and was told. Each side has its own form of an item,
   so a rule is handed how to read one. Nothing here keeps anything or knows a backend. */

/* the files a folder has beside its elements: its settings, what a person set for themselves, and what a tool keeps to
   show it faster */
export const SETTINGS_FILE = '.adp';
export const USER_SETTINGS_FILE = '.user.adp';
export const PREVIEW_FILE = 'preview.cache';
/* the colours an icon is drawn in: every kind has one of them, and an element can be given another */
export const ICON_COLOURS = ['blue', 'green', 'red', 'yellow', 'purple', 'orange', 'teal', 'muted'] as const;
/* A document that is an .adp of its own (project-format.md, section 11): a file with a name before that ending, which
   holds what identifies it beside what it is. The file that is named by the ending alone is the settings of a folder,
   and .user.adp what a person set for themselves. */
export const isAdpDocument = (name: string): boolean =>
  name.endsWith(SETTINGS_FILE) && name !== SETTINGS_FILE && name !== USER_SETTINGS_FILE;

/* a name made into a file name */
export const slug = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/* a folder in a folder, as the computer that names the outer one writes it */
export const folderIn = (folder: string, name: string): string =>
  folder + (folder.includes('\\') && !folder.includes('/') ? '\\' : '/') + name;

/* What the folder of a clone is called where the person names none: the last name of the address, without the ".git"
   a repository on a server ends with and without what no folder's name can hold, or the host where the address names
   nothing after it. */
export function cloneFolderName(address: string): string {
  const last =
    address
      .trim()
      .split(/[\\/:]+/)
      .filter(Boolean)
      .at(-1) ?? '';
  const name = last
    .replace(/\.git$/i, '')
    .replace(/[<>"|?*\0-\x1f]+/g, ' ')
    .trim()
    .replace(/[. ]+$/, '');
  return name || 'repository';
}

/* how a kind keeps its elements: with an ending when it is one file, as the files of a folder, or inside the file of
   its parent */
export interface Kept {
  readonly suffix: string;
  readonly files: readonly string[];
  readonly inside: boolean;
}
/* an element as these rules read it: its name, the name it was given on disk, whether it holds elements, how its kind
   is kept, and the repository it is linked in from, with the folder in that repository where it names one */
export interface Element {
  readonly name: string;
  readonly file?: string;
  readonly folder: boolean;
  readonly kept: Kept;
  readonly repository?: string;
  readonly root?: string;
}
/* what a link names the repository its project is in by */
export const OWN_REPOSITORY = '.';
/* the way from one folder of a repository to another, each given from the repository's root */
export function wayTo(from: string, to: string): string {
  const a = from.split('/').filter(Boolean);
  const b = to.split('/').filter(Boolean);
  let same = 0;
  while (same < a.length && same < b.length && a[same] === b[same]) same++;
  return [...a.slice(same).map(() => '..'), ...b.slice(same)].join('/') || '.';
}
/* the name an element has on disk: the one it was given, or one made from its name */
export const diskOf = (element: Element): string =>
  element.file ||
  (element.folder || element.kept.files.length ? slug(element.name) : slug(element.name) + element.kept.suffix);

/* one form of an item, as a rule needs it: how its parent is found, how it reads as an element, where its root is,
   and where that root is in its repository, when that is known */
export interface Form<T> {
  parentOf(item: T): T | null | undefined;
  read(item: T): Element;
  root(): string;
  rootIn?(): string;
}
/* where an item is on disk; a linked repository is beside the project, and what is kept inside a file is named after
   it */
export const pathOf = <T>(item: T, form: Form<T>): string => {
  const parent = form.parentOf(item);
  if (!parent) return form.root();
  const element = form.read(item);
  if (element.kept.inside)
    return pathOf(parent, form) + '/' + (form.read(parent).kept.files[0] ?? '') + '#' + element.name;
  /* what is linked from the project's own repository is where its root folder is, as seen from the project's folder;
     another repository is drawn as a clone beside the project */
  if (element.repository === OWN_REPOSITORY) {
    const way = wayTo(form.rootIn?.() ?? '', element.root ?? '');
    return way.startsWith('..') ? way : way === '.' ? form.root() : form.root() + '/' + way;
  }
  if (element.repository) return '../shared/' + element.repository.split('/').pop()!.replace('.git', '');
  return pathOf(parent, form) + '/' + diskOf(element);
};
/* the linked repository an item is, or is in. What makes an item read-only is the one its parent is, or is in: not one
   it is itself */
export const linkOf = <T>(
  item: T | null | undefined,
  parentOf: (item: T) => T | null | undefined,
  linked: (item: T) => boolean,
): T | undefined => (!item ? undefined : linked(item) ? item : linkOf(parentOf(item), parentOf, linked));

/* a setting of a level: its own, or else that of the level above, or else what every level starts with */
export const inherited = <T, V>(
  item: T | null | undefined,
  parentOf: (item: T) => T | null | undefined,
  own: (item: T) => V | undefined,
  otherwise: V,
): V => (!item ? otherwise : (own(item) ?? inherited(parentOf(item), parentOf, own, otherwise)));

/* a kind's label as it reads inside a sentence: without its capital, unless it starts with a name */
export const inSentence = (label: string): string =>
  /^(?:[A-Z][A-Z0-9#]+|Gartner|Markdown|Python|TypeScript|Wardley) /.test(label)
    ? label
    : label[0].toLowerCase() + label.slice(1);

/* whether the New Project wizard offers a recipe for a size and the options that were chosen */
export const fits = (
  recipe: { readonly sizes: readonly string[]; readonly needs: readonly string[] },
  sizeId: string,
  chosen: ReadonlySet<string>,
): boolean => (!recipe.sizes.length || recipe.sizes.includes(sizeId)) && recipe.needs.every(id => chosen.has(id));
/* what the wizard was told: every question that has an answer, with the options that were chosen for it */
export const answersOf = (
  questions: readonly {
    readonly title: string;
    readonly options: readonly { readonly id: string; readonly label: string }[];
  }[],
  chosen: ReadonlySet<string>,
): (readonly [title: string, labels: string[]])[] =>
  questions
    .map(
      question =>
        [question.title, question.options.filter(option => chosen.has(option.id)).map(option => option.label)] as const,
    )
    .filter(([, labels]) => labels.length);

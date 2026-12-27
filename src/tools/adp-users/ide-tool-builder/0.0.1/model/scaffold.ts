/* The code a tool starts with, by what its .adpt file says it is and what it is applied to: a tool that is whole and
   works, with its page, its form on disk, its checks, its sharing, its functions of the agent, tests and a page of
   documentation. Every one of them is checked, tested and built by the tests of the Tool builder. */
import { type BuilderDocument, shortOf } from '../document';
import type { Texts } from './work';
import { quoted } from './literal';
import { ADDED } from './scaffold/added';
import { COMMON, DOCS, OF_TEXT, SHOWN } from './scaffold/common';
import { DESIGNER } from './scaffold/designer';
import { DIAGRAM } from './scaffold/diagram';
import { DIAGRAM_SERVICE } from './scaffold/diagram-service';
import { EDITOR } from './scaffold/editor';
import { EXAMPLES } from './scaffold/examples';
import { LIBRARY } from './scaffold/library';
import { writtenFiles } from './statement';

/** Whether the document of a tool is the text of its file, as that of an editor is. */
export const isText = (doc: BuilderDocument): boolean =>
  doc.applies.to === 'file' && (doc.is === 'editor' || doc.applies.text === true);

/* what the starting code can do, for the page of documentation it starts with */
function canDo(doc: BuilderDocument): string {
  if (doc.applies.to === 'items') {
    return '- See what is in the folder of the item, and look again.\n- Let the agent look into it for you.';
  }
  if (doc.applies.to === 'nothing') {
    return '- Take its code in another tool, by its `public.ts`.\n- Let the agent count the words of a text.';
  }
  if (isText(doc)) {
    return '- Write the text, with its colours, search and Undo.\n- Let the agent read and change it.';
  }
  return doc.is === 'diagram'
    ? '- Add things from the Toolbox, move them, and relate one to another.\n- Change what is chosen in the Properties.\n- Let the agent add, change and remove them.'
    : '- Add entries from the Toolbox or with Add Entry.\n- Change the chosen entry in the Properties.\n- Let the agent add, change, move and remove them.';
}

const without = (texts: Texts, isLeft: (path: string) => boolean): Texts =>
  Object.fromEntries(Object.entries(texts).filter(([path]) => !isLeft(path)));

function chosen(doc: BuilderDocument): Texts {
  if (doc.applies.to === 'items') {
    return ADDED;
  }
  if (doc.applies.to === 'nothing') {
    return LIBRARY;
  }
  if (isText(doc)) {
    return { ...OF_TEXT, ...EDITOR };
  }
  if (doc.is === 'diagram') {
    return { ...COMMON, ...SHOWN, ...DIAGRAM, ...DIAGRAM_SERVICE };
  }
  const designer = { ...COMMON, ...SHOWN, ...DESIGNER };
  /* a file of a kind without a tool opens as text, and has no page of its own */
  return doc.is === 'none'
    ? without(designer, path => path.startsWith('client/') && path !== 'client/reads.ts')
    : designer;
}

/* An example of a file of the tool, which its tests read: what a new item starts with. */
function example(doc: BuilderDocument): Texts {
  const { applies } = doc;
  const file = applies.to === 'file' ? applies.file : applies.holds?.[0];
  if (!file || applies.to === 'items' || applies.to === 'nothing') {
    return {};
  }
  const path =
    applies.to === 'folder' ? `examples/first/${file}` : `examples/${/^[.@]/.test(file) ? `first${file}` : file}`;
  const text = isText(doc) ? EXAMPLES.editor : doc.is === 'diagram' ? EXAMPLES.diagram : EXAMPLES.designer;
  return { [path]: (file.endsWith('.adp') && !isText(doc) ? EXAMPLES.identity : '') + text };
}

const kept = ({ applies, name }: BuilderDocument): string => {
  switch (applies.to) {
    case 'file':
      return `One file whose name ends in \`${applies.file ?? ''}\`.`;
    case 'folder':
      return `A folder with ${(applies.holds ?? []).map(one => `\`${one}\``).join(', ')} in it.`;
    case 'items':
      return `${name} keeps nothing of its own: it shows what the item it was added to holds.`;
    case 'nothing':
      return `${name} is a library, and keeps nothing.`;
  }
};

/** The files a new tool starts with, by their paths in the folder of its code; the names of the kinds it is added to
    are by their types. */
export function startFiles(doc: BuilderDocument, kindNames: ReadonlyMap<string, string> = new Map()): Texts {
  const about = doc.about.trim() || `${doc.name}, a tool of Plicea.`;
  const { applies } = doc;
  const words: Readonly<Record<string, string>> = {
    /* in a comment as it is, where nothing of it may end the comment */
    NAME: doc.name.replace(/\*\//g, '* /').replace(/\s+/g, ' '),
    ABOUT: about,
    KEPT: kept(doc),
    CAN: canDo(doc),
    Q_NAME: quoted(doc.name),
    Q_ABOUT: quoted(about),
    TOOL: doc.tool,
    VERSION: doc.version,
    SHORT: shortOf(doc),
    ICON: doc.icon,
    COLOUR: doc.colour,
    /* an .adp says first what identifies it, and a file with an ending of its own does not */
    IDENTIFIED: String([applies.file ?? '', ...(applies.holds ?? [])].some(one => one.endsWith('.adp'))),
    WAY: doc.is === 'diagram' ? 'diagram' : 'designer',
    ENDINGS: `[${[applies.file, ...(applies.also ?? [])].map(one => quoted(one ?? '')).join(', ')}]`,
    KINDS: `[${(applies.kinds ?? []).map(one => quoted(kindNames.get(one) ?? one)).join(', ')}]`,
  };
  /* what an import takes is written with an @ before it in the texts, so that nothing that reads the imports of this
     tool's own code takes it for one */
  const filled = (text: string): string =>
    text.replace(/\b(from |import\()@'/g, "$1'").replace(/@([A-Z_]+)@/g, (found, word: string) => words[word] ?? found);
  return {
    ...Object.fromEntries(
      Object.entries({ ...chosen(doc), ...DOCS, ...example(doc) }).map(([path, text]) => [filled(path), filled(text)]),
    ),
    ...writtenFiles(doc),
  };
}

/* What the agent is told of the structure of a project, and how it names an element and a relation. */
import type { StructureDocument, StructureElement, StructureRelation } from '../../document';
import { namedIn, numberArg, textArg } from '../../../../../../core/platform/service/agent-kit';
import { type End, NOTE_COLORS, calledOf, findingsOf, placeForNew } from '../../operations';
import { FIGURES, figureName, figureOf } from '../../figures/figures';
import { type StructureLanguage, isSourcePath } from '../../language';
import type { SourceDeclaration } from '../../source';
import type { AgentFiles } from '../../../../../../core/platform/service/agent';
import { nth } from '../../../../../../core/platform/present';

export type Doc = StructureDocument;
type Args = Readonly<Record<string, unknown>>;

export const elementNamed = (doc: Doc, named: string): StructureElement =>
  nth(
    doc.elements,
    namedIn(
      doc.elements,
      named,
      'element',
      one => one.id,
      one => calledOf(one),
    ),
  );
export const nameOf = (doc: Doc, id: string): string => {
  const one = doc.elements.find(each => each.id === id);
  return one ? calledOf(one) : `${id} (no such element)`;
};
/* an arrow: by its id, or by the two elements it joins */
export function relationNamed(doc: Doc, args: Args): StructureRelation {
  const id = textArg(args, 'relation', true);
  const [from, to] = [textArg(args, 'from', true), textArg(args, 'to', true)];
  if (!id && !(from && to)) {
    throw new Error('Name a relation by its id (relation), or by its two elements (from and to).');
  }
  const found = id
    ? doc.relations.filter(one => one.id === id)
    : doc.relations.filter(one => one.from === elementNamed(doc, from).id && one.to === elementNamed(doc, to).id);
  if (found.length !== 1) {
    throw new Error(
      found.length
        ? `Several relations lead from "${from}" to "${to}": name one by its id, ${found.map(one => one.id).join(', ')}.`
        : id
          ? `No relation has the id "${id}".`
          : `No relation leads from "${from}" to "${to}".`,
    );
  }
  return nth(found, 0);
}
/* a visual by its name, where one is given */
export function visualArg(args: Args, name: string): string | undefined {
  const value = textArg(args, name, true);
  if (value && !figureOf(value)) {
    throw new Error(`No visual is called "${value}": list_visuals says which there are.`);
  }
  return value || undefined;
}
/* An argument of the agent that is a color. */
export function colorArg(args: Args): string | undefined {
  const value = textArg(args, 'colour', true);
  if (value && !(NOTE_COLORS as readonly string[]).includes(value)) {
    throw new Error(`color is one of ${NOTE_COLORS.join(', ')}.`);
  }
  return value || undefined;
}
/* an end of an arrow: the element that is named, at an anchor of it where one is given */
export function endArg(doc: Doc, args: Args, name: 'from' | 'to'): End {
  const { id } = elementNamed(doc, textArg(args, name));
  const anchor = textArg(args, `${name}_anchor`, true);
  return anchor ? { id, anchor } : { id };
}

/* a path as the canvas keeps it: from its own folder, and never out of it */
export function pathOf(language: StructureLanguage, value: string): string {
  const path = value.replace(/\\/g, '/').replace(/^\.\//, '');
  if (
    !isSourcePath(language, path) ||
    path.startsWith('/') ||
    /^[a-z]:/i.test(path) ||
    path.split('/').includes('..')
  ) {
    throw new Error(
      `"${value}" is no ${language.name} file at or below the folder of the canvas: give its path from that folder.`,
    );
  }
  return path;
}
/* the types the files declare, by their paths; one that could not be read says why in their place */
type Declared = ReadonlyMap<string, readonly SourceDeclaration[] | string>;
/* What a file of the project declares. */
export async function declaredIn(
  language: StructureLanguage,
  files: AgentFiles,
  paths: Iterable<string>,
): Promise<Declared> {
  const found = new Map<string, readonly SourceDeclaration[] | string>();
  for (const path of new Set(paths)) {
    try {
      found.set(path, language.typesIn(new TextDecoder().decode(await files.bytes(path)).replace(/^\uFEFF/, ''), path));
    } catch (error) {
      found.set(path, `${path} could not be read: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return found;
}
/* the type of a name a file declares: by its full name, or by its own where the file declares one of it */
export function typeIn(declared: Declared, path: string, named: string): SourceDeclaration {
  const types = declared.get(path);
  if (types === undefined || typeof types === 'string') {
    throw new Error(types ?? `${path} was not read.`);
  }
  const exact = types.find(type => type.fullName === named);
  const like = types.filter(type => type.name === named || type.name.split('<')[0] === named);
  const found = exact ?? (like.length === 1 ? like[0] : undefined);
  if (!found) {
    throw new Error(
      `${path} declares ${like.length ? 'several types called' : 'no type'} "${named}": it declares ${types.map(type => type.fullName).join(', ') || 'none'}.`,
    );
  }
  return found;
}
/* what was made ready before the function ran */
export const preparedOf = (context: { readonly prepared?: unknown } | undefined): Declared => {
  if (!(context?.prepared instanceof Map)) {
    throw new Error('The source files could not be read here.');
  }
  return context.prepared as Declared;
};

/* the canvas in words: its elements, where each is and what it is shown as, its arrows, and what is wrong with it */
export function describe(doc: Doc): string {
  const lines: string[] = [
    `Elements (${doc.elements.length}), each with its id, its place (x and y of its top left corner) and its size:`,
  ];
  if (!doc.elements.length) {
    lines.push('- none yet');
  }
  for (const one of doc.elements) {
    const place = `id ${one.id}, at ${one.x}, ${one.y}, ${one.width} by ${one.height}`;
    if (one.is === 'type') {
      lines.push(
        `- ${one.form} "${calledOf(one)}" (${place}): ${one.type} of ${one.file}${one.figure ? `, shown as ${one.figure}` : ''}`,
      );
    } else if (one.is === 'figure') {
      lines.push(`- ${one.figure} "${one.label}" (${place})`);
    } else {
      lines.push(
        `- note (${place}, ${one.colour}): ${one.of ? `shows the Markdown document ${one.of}` : JSON.stringify(one.text)}`,
      );
    }
  }
  lines.push('', `Relations (${doc.relations.length}), each an arrow from one element to another:`);
  if (!doc.relations.length) {
    lines.push('- none yet');
  }
  for (const one of doc.relations) {
    lines.push(
      `- "${nameOf(doc, one.from)}"${one.fromAnchor ? ` (at ${one.fromAnchor})` : ''} to "${nameOf(doc, one.to)}"${one.toAnchor ? ` (at ${one.toAnchor})` : ''}${one.label ? `, ${JSON.stringify(one.label)}` : ''} (relation ${one.id})`,
    );
  }
  const findings = findingsOf(doc);
  if (findings.length) {
    lines.push('', 'What is wrong with it:', ...findings.map(finding => `- ${finding.message}`));
  }
  return lines.join('\n');
}

const VISUALS = FIGURES.map(figureName);
export const ELEMENT = {
  type: 'string',
  description: 'An element: its id, or what it is called where no other is called so.',
} as const;
export const VISUAL = { type: 'string', enum: VISUALS } as const;
export const COLOR = { type: 'string', enum: [...NOTE_COLORS], description: 'The color of the note.' } as const;
export const X = {
  type: 'number',
  description: 'Its left edge; an element beside another needs about 280 between them.',
} as const;
export const Y = { type: 'number', description: 'Its top edge; larger is further down.' } as const;
export const ANCHOR =
  'an id list_visuals says: top, right, bottom and left on every element, and more on a design pattern. Without one the arrow takes the side that faces the other element.';

/* where something goes that is given its place in part, or not at all */
export function placeArgs(doc: Doc, args: Args): { x: number; y: number } {
  const free = placeForNew(doc);
  return { x: numberArg(args, 'x') ?? free.x, y: numberArg(args, 'y') ?? free.y };
}
/* the types of an import that were given no place: in rows of five under everything, each row as high as its highest */
export function layOut(doc: Doc, ids: readonly string[], top: number): void {
  let y = top;
  for (let from = 0; from < ids.length; from += 5) {
    const row = ids.slice(from, from + 5).flatMap(id => doc.elements.find(one => one.id === id) ?? []);
    row.forEach((one, at) => {
      one.x = at * 280;
      one.y = y;
    });
    y += Math.max(...row.map(one => one.height)) + 80;
  }
}

/* what add_types reads before it runs: each file of its list that is one */
export const filesNamed = (language: StructureLanguage, args: Args): string[] =>
  Array.isArray(args.types)
    ? args.types.flatMap(entry => {
        try {
          return [pathOf(language, textArg(entry as Args, 'file'))];
        } catch {
          /* the entry is refused with why when the function runs */
          return [];
        }
      })
    : [];

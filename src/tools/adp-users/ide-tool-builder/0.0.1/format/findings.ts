/* What is wrong with an .adpt file: what keeps the Tool builder from reading it (client/reads.ts), and what a tool that
   is made from it could not be, each in a sentence for the person who puts it right. The code of the tool is checked by
   the compiler (worker/check.ts), when it is asked for. */
import type { Finding } from '../../../../../core/platform/service/statement';
import {
  document as documentOf,
  first,
  isObject,
  needed,
  object,
  text,
} from '../../../../../core/platform/client/reading';
import { type BuilderDocument, COLOURS, PLACES, shortOf, TOOL_IS, whole } from '../document';
import { PURPOSES } from '../../../../../core/platform/kind/wizard';

/** What keeps the tool from reading a document, or nothing: whatever else is missing is read as what it usually is. */
export const readsBuilder = documentOf(held =>
  first(
    needed(held.name, 'name', text),
    needed(held.tool, 'tool', text),
    held.applies === undefined ? undefined : object(() => undefined)(held.applies, 'applies'),
  ),
);
export const isBuilderDocument = (value: unknown): value is BuilderDocument => isObject(value) && !readsBuilder(value);

const TOOL = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const VERSION = /^\d+\.\d+\.\d+$/;
/* the ranges of versions npm knows that are written for a tool: '>=0.0.1 <1.0.0', '^1.2.0', '1.x' or '*' */
const PART = String.raw`(?:(?:[<>]=?|[=^~])?\s*\d+(?:\.(?:\d+|[x*])){0,2}|\*)`;
const RANGES = new RegExp(String.raw`^${PART}(?:\s+${PART})*(?:\s*\|\|\s*${PART}(?:\s+${PART})*)*$`);
export const isToolId = (tool: string): boolean => TOOL.test(tool);
/** Whether a new tool can have an id: what it keeps goes by it, which a word alone does not tell from any other. */
export const isOwnId = (tool: string): boolean => isToolId(tool) && tool.includes('-');
export const isVersion = (version: string): boolean => VERSION.test(version);
export const isRange = (range: string): boolean => RANGES.test(range.trim());

const oneOf = (words: readonly string[]): string => words.join(', ');
/* a path a tool names is the name of a file in a folder and nothing more */
const isName = (name: string): boolean => !!name.trim() && !/[\\/]/.test(name);

function appliesFindings({ applies, is }: BuilderDocument): string[] {
  switch (applies.to) {
    case 'file':
      return [applies.file ?? '', ...(applies.also ?? [])].flatMap((one, at) =>
        isName(one)
          ? []
          : [
              at
                ? `"${one}" is no ending of a file.`
                : 'It is applied to a file, and does not say how the name of such a file ends, as .recipe.yaml.',
            ],
      );
    case 'folder':
      return (applies.holds ?? [])
        .filter(one => !isName(one))
        .map(one => `"${one}" is no name of a file in the folder.`);
    case 'items':
      return [
        ...(applies.kinds?.length ? [] : ['It is added to items of other kinds, and does not say to which kinds.']),
        ...(is === 'editor' ? ['An editor writes a file of its own: apply it to a file.'] : []),
      ];
    case 'nothing':
      return is === 'none' ? [] : [`It is a ${is}, and is applied to nothing: say which file or folder it is for.`];
  }
}
function needFindings({ needs, tool }: BuilderDocument): string[] {
  const seen = new Set<string>();
  return needs.flatMap(one => {
    const found = [
      ...(isToolId(one.tool) ? [] : [`"${one.tool}" is no id of a tool it can need.`]),
      ...(one.tool === tool ? ['It needs itself.'] : []),
      ...(seen.has(one.tool) ? [`It needs ${one.tool} twice.`] : []),
      ...(isRange(one.range) ? [] : [`"${one.range}" is no range of versions of ${one.tool}, as >=0.0.1 <1.0.0.`]),
    ];
    seen.add(one.tool);
    return found;
  });
}

/** What is wrong with a document that can be read, each in a sentence: an error where no tool can be made of it. */
export function findingsOf(read: unknown): Finding[] {
  const doc = whole(read);
  const given = isObject(read) ? read : {};
  const errors = [
    ...(doc.name.trim() ? [] : ['The tool has no name.']),
    ...(isOwnId(doc.tool)
      ? []
      : [
          `"${doc.tool}" is no id of a new tool: it is two or more words in lower case with dashes between them, as recipe-book.`,
        ]),
    ...(isVersion(doc.version) ? [] : [`"${doc.version}" is no version, as 0.0.1.`]),
    ...(given.is === undefined || TOOL_IS.some(one => one === given.is)
      ? []
      : [
          `A tool is one of ${oneOf(TOOL_IS)}, not "${typeof given.is === 'string' ? given.is : JSON.stringify(given.is)}".`,
        ]),
    ...(/^[a-z][a-z0-9]*$/.test(shortOf(doc))
      ? []
      : [
          `"${shortOf(doc)}" is nothing the names of functions can begin with: it is letters in lower case and digits.`,
        ]),
    ...(Object.hasOwn(PURPOSES, doc.purpose)
      ? []
      : [`"${doc.purpose}" is no purpose a tool is listed under, which are ${oneOf(Object.keys(PURPOSES))}.`]),
    ...(COLOURS.some(one => one === doc.colour)
      ? []
      : [`"${doc.colour}" is no colour of an icon, which are ${oneOf(COLOURS)}.`]),
    ...(doc.runsOn.length ? [] : [`It does not say where it runs: ${oneOf(PLACES)}, or both.`]),
    ...appliesFindings(doc),
    ...needFindings(doc),
  ];
  return [
    ...errors.map((message): Finding => ({ message, severity: 'error' })),
    ...(doc.about.trim()
      ? []
      : [
          {
            message: 'It does not say what the tool is for, which is what a person and the agent find it by.',
            severity: 'warning',
          } as const,
        ]),
  ];
}

/* What changes an .adpt file: the page and the agent make every change with these, so that both do the same. A document
   a person wrote by hand may leave parts out, which the first change puts in (whole). */
import { isObject } from '../../../../../core/platform/client/reading';
import { namesIn } from '../../../../../core/platform/fields';
import {
  type Applies,
  type BuilderDocument,
  type NeededTool,
  RANGE,
  type Reaches,
  idOf,
  usualNeeds,
  whole,
} from '../document';

export type Details = Partial<
  Pick<
    BuilderDocument,
    | 'name'
    | 'tool'
    | 'version'
    | 'is'
    | 'about'
    | 'purpose'
    | 'keywords'
    | 'tag'
    | 'icon'
    | 'colour'
    | 'runsOn'
    | 'short'
    | 'at'
  >
>;

/* sets the members that are given, and takes out those that are given as nothing */
function put<T extends object>(into: T, change: { [K in keyof T]?: T[K] | undefined }): void {
  for (const key of namesIn(change)) {
    const value: T[typeof key] | undefined = change[key];
    if (value === undefined || value === '' || (Array.isArray(value) && !value.length)) {
      // oxlint-disable-next-line typescript/no-dynamic-delete -- the member is one of the type's own
      delete into[key];
    } else {
      into[key] = value;
    }
  }
}
const mended = (doc: BuilderDocument): BuilderDocument => Object.assign(doc, whole(doc));
/* the lists of texts a person writes, without what is empty or there twice */
const cleaned = (texts: readonly string[]): string[] => [...new Set(texts.map(one => one.trim()).filter(Boolean))];

/** Says what the tool is called, what it is and where it runs. A tool whose id was made of its name gets one of its new
    name, and so does the file it is applied to, until code was made for it (kept). */
export function setDetails(doc: BuilderDocument, change: Details, kept = true): void {
  mended(doc);
  const was = idOf(doc.name);
  const now = change.name === undefined ? was : idOf(change.name);
  const follows = !kept && change.tool === undefined && doc.tool === was && now !== was;
  const { name, tool, version, is, about, purpose, icon, colour, keywords, runsOn, ...rest } = change;
  Object.assign(
    doc,
    Object.fromEntries(
      Object.entries({ name, tool, version, is, purpose, icon, colour }).flatMap(([key, value]) =>
        value === undefined ? [] : [[key, value.trim()]],
      ),
    ),
  );
  if (about !== undefined) {
    doc.about = about.trim();
  }
  if (keywords) {
    doc.keywords = cleaned(keywords);
  }
  if (runsOn) {
    doc.runsOn = [...new Set(runsOn)];
  }
  if (follows) {
    doc.tool = now;
    if (doc.applies.file === `.${was}.yaml`) {
      doc.applies.file = `.${now}.yaml`;
    }
  }
  put(doc, rest);
}

const LISTS = ['also', 'holds', 'kinds', 'takes'] as const;
/** Says what the tool is applied to. What only another way of applying it says is taken out. */
export function setApplies(doc: BuilderDocument, change: Partial<Applies>): void {
  mended(doc);
  const { applies } = doc;
  const { to = applies.to, ...rest } = change;
  if (to !== applies.to) {
    const own = `${doc.tool}.yaml`;
    doc.applies = {
      to,
      ...(to === 'file' ? { file: `.${own}`, everywhere: true, adopts: true } : {}),
      ...(to === 'folder' ? { holds: [own], everywhere: true } : {}),
      ...(to === 'items' ? { kinds: ['adp/structure-group'] } : {}),
    };
  }
  for (const list of LISTS) {
    const given = rest[list];
    if (given) {
      rest[list] = cleaned(given);
    }
  }
  /* a flag that is off is not said */
  put(
    doc.applies,
    Object.fromEntries(Object.entries(rest).map(([key, value]) => [key, value === false ? undefined : value])),
  );
}

/** Says what the service of the tool reaches beyond the files of the project. */
export function setReaches(doc: BuilderDocument, change: Partial<Reaches>): void {
  mended(doc);
  const reaches: Reaches = { ...doc.reaches };
  put(
    reaches,
    Object.fromEntries(
      Object.entries(change).map(([key, value]) => [
        key,
        value === false ? undefined : Array.isArray(value) ? cleaned(value) : value,
      ]),
    ),
  );
  put(doc, { reaches: Object.keys(reaches).length ? reaches : undefined });
}

/** Has the tool be made with another tool, at the versions of it that fit, or says otherwise of one it is made with. */
export function setNeed(
  doc: BuilderDocument,
  tool: string,
  change: { range?: string; optional?: boolean } = {},
): NeededTool {
  mended(doc);
  const was = doc.needs.find(one => one.tool === tool);
  const optional = change.optional ?? was?.optional ?? false;
  const need: NeededTool = {
    tool,
    range: (change.range ?? '').trim() || (was?.range ?? RANGE),
    ...(optional ? { optional: true } : {}),
  };
  doc.needs = was ? doc.needs.map(one => (one === was ? need : one)) : [...doc.needs, need];
  return need;
}
/** Takes a tool out of what it is made with. */
export function removeNeed(doc: BuilderDocument, tool: string): void {
  mended(doc);
  doc.needs = doc.needs.filter(one => one.tool !== tool);
}
/** Adds the tools nearly every tool is made with that it does not name yet. */
export function addUsualNeeds(doc: BuilderDocument): void {
  mended(doc);
  for (const one of usualNeeds()) {
    if (!doc.needs.some(need => need.tool === one.tool)) {
      doc.needs.push(one);
    }
  }
}

/** What a member of an object the form has no field for says, as the page shows it. */
export const others = (doc: BuilderDocument): string[] =>
  [doc.kind, doc.more].flatMap(one => (isObject(one) ? Object.keys(one) : []));

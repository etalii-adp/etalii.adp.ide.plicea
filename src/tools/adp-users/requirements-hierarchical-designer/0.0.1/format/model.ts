/* What one page of nested boxes shows of a requirement document: the read model of DESL's hierarchy surface (section
   7.7), made whole from the texts of the Markdown file and its registration. A level is an item, an entry a
   requirement, a label a tag, a category or a state, and a note an assessment. Nothing here knows a page or a disk. */
import { type Body, type Entry, REFERENCE } from './body';
import { readBody } from './read-body';
import { FILTER_ID, WIDTH_ID } from './operations';
import { membersOf } from './members-of';
import { blockOf, entryOf, readRegistration, type Registration } from './registration';
import { nth } from '../../../../../core/platform/present';

export type SurfaceRole = 'level' | 'entry';

export interface SurfaceReference {
  start: number;
  length: number;
  /* the node it names, or empty where it names none */
  targetId: string;
}
export interface SurfaceLabelValues {
  label: string;
  values: readonly string[];
}
export interface SurfaceNode {
  /* what a gesture names it by: its number where usable, otherwise line/<n>, for this model only */
  id: string;
  number: string;
  role: SurfaceRole;
  type: string;
  parentId: string;
  title: string;
  description: string;
  labels: readonly SurfaceLabelValues[];
  references: readonly SurfaceReference[];
  collapsed: boolean;
  /* the id it shares with items of other documents where it is linked (Plicea), or empty */
  link: string;
}
export interface SurfaceOption {
  id: string;
  name: string;
  colour: string;
  implicit: boolean;
}
export interface SurfaceOptionList {
  label: string;
  options: readonly SurfaceOption[];
}
export interface SurfaceFilter {
  id: string;
  name: string;
  query: string;
}
export interface SurfaceNote {
  id: string;
  kind: string;
  about: string;
  aboutId: string;
  text: string;
  detail: string;
  resolved: boolean;
  references: readonly SurfaceReference[];
}
export interface SurfaceFinding {
  code: string;
  severity: 'error' | 'warning' | 'info';
  message: string;
  nodeId: string;
  line: number;
}
export interface SurfaceColumnWidth {
  id: string;
  level: number;
  width: number;
}
export interface SurfaceModel {
  title: string;
  readOnlyReason: string;
  /* what this model follows: open, edit or outside */
  cause: string;
  nodes: readonly SurfaceNode[];
  optionLists: readonly SurfaceOptionList[];
  filters: readonly SurfaceFilter[];
  notes: readonly SurfaceNote[];
  findings: readonly SurfaceFinding[];
  widths: readonly SurfaceColumnWidth[];
}

export const EMPTY_SURFACE: SurfaceModel = {
  title: '',
  readOnlyReason: '',
  cause: 'open',
  nodes: [],
  optionLists: [],
  filters: [],
  notes: [],
  findings: [],
  widths: [],
};

function referencesOf(text: string, offset: number, ids: ReadonlyMap<string, string>): SurfaceReference[] {
  return [...text.matchAll(REFERENCE)].map(match => ({
    start: offset + match.index,
    length: match[0].length,
    targetId: ids.get(nth(match, 1)) ?? '',
  }));
}

/* the id an entry shares with items of other documents, as the file's line of links keeps it */
export const linkOf = (body: Body, entry: Entry): string =>
  entry.id === entry.number ? (body.links.get(entry.number) ?? '') : '';

/* The surface of a requirements designer: the hierarchy from the body, laid out as the registration says. */
export function surfaceOf(body: Body, registration: Registration, name: string, cause = 'open'): SurfaceModel {
  const ids = new Map<string, string>();
  for (const entry of body.entries) {
    if (entry.id === entry.number) {
      ids.set(entry.number, entry.id);
    }
  }
  const collapsed = blockOf(registration, 'collapsed');
  const nodes: SurfaceNode[] = body.entries.map(entry => ({
    id: entry.id,
    number: entry.number,
    role: entry.item ? 'level' : 'entry',
    type: entry.item ? 'Item' : 'Requirement',
    parentId: entry.parent?.id ?? '',
    title: entry.title,
    description: entry.description,
    labels: [
      { label: 'tags', values: entry.tags },
      ...(entry.category !== undefined ? [{ label: 'category', values: [entry.category] }] : []),
      ...(entry.state !== undefined ? [{ label: 'state', values: [entry.state] }] : []),
    ],
    references: referencesOf(entry.description, 0, ids),
    collapsed: entry.id === entry.number && !!entryOf(collapsed, entry.number),
    link: linkOf(body, entry),
  }));
  const nodeAt = (line: number): string =>
    body.entries.find(entry => line - 1 >= entry.line && line - 1 < entry.ownEnd)?.id ?? '';
  return {
    title: body.title || name,
    readOnlyReason: body.readOnly,
    cause,
    nodes,
    optionLists: [
      { label: 'tags', options: membersOf(body, registration, 'tags') },
      { label: 'category', options: membersOf(body, registration, 'categories') },
      { label: 'state', options: membersOf(body, registration, 'states') },
    ],
    filters: (blockOf(registration, 'filters')?.entries ?? [])
      .filter(entry => !entry.raw)
      .map(entry => ({ id: FILTER_ID + entry.key, name: entry.key, query: entry.value })),
    notes: body.assessments.map(assessment => ({
      id: assessment.id,
      kind: assessment.kind,
      about: assessment.about,
      aboutId: ids.get(assessment.about) ?? '',
      text: assessment.text,
      detail: assessment.detail,
      resolved: assessment.resolved,
      references: [
        ...referencesOf(assessment.text, 0, ids),
        ...referencesOf(assessment.detail, assessment.text.length + 1, ids),
      ],
    })),
    findings: [
      ...body.findings.map(finding => ({
        code: finding.code,
        severity: finding.severity,
        message: finding.message,
        nodeId: finding.entry || nodeAt(finding.line),
        line: finding.line,
      })),
      ...(registration.unreadable
        ? [
            {
              code: 'std.unparseable',
              severity: 'error' as const,
              message: `The registration beside this file cannot be read. ${registration.unreadable}`,
              nodeId: '',
              line: 0,
            },
          ]
        : []),
    ],
    widths: (blockOf(registration, 'widths')?.entries ?? [])
      .filter(entry => !entry.raw && /^[1-9]\d*$/.test(entry.key) && Number(entry.value) > 0)
      .map(entry => ({ id: WIDTH_ID + entry.key, level: Number(entry.key), width: Number(entry.value) })),
  };
}

/* the model of the texts of a document and its registration */
export const surfaceOfTexts = (
  text: string,
  registration: string | undefined,
  name: string,
  cause = 'open',
): SurfaceModel => surfaceOf(readBody(text), readRegistration(registration), name, cause);

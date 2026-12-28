/* The messages of a collaboration (spec 102, contracts/protocol.md): what a guest sends the host, what the host sends a
   guest, and the check of each. A message that fails its check is dropped and counted, never acted on (FR-047). The
   tables of the contract are held to the shapes here by a unit test (collaborate-protocol.test.ts). */
import {
  CHECK_STATES,
  FINDING_SEVERITIES,
  LONGEST_BY,
  LONGEST_FINDING,
  MOST_FINDINGS,
  type SharedCheck,
  type SharedFinding,
} from './findings';

export const PROTOCOL_VERSION = 1;
/* the most a message may be, as JSON */
export const MAX_MESSAGE_BYTES = 2 * 1024 * 1024;
/* the longest short name, in characters (FR-036) */
export const MAX_NAME = 20;

export type Access = 'host' | 'edit' | 'look';
export const ACCESSES = ['host', 'edit', 'look'] as const;
export type State = 'here' | 'away' | 'gone';
export const STATES = ['here', 'away', 'gone'] as const;

/* a place of the drawing, and the middle of a view with its zoom */
export interface Place {
  x: number;
  y: number;
}
export interface ViewAt extends Place {
  zoom: number;
}
/* a change of the drawing: the objects it adds or changes, as the lines a file holds them in, and the ids it removes */
export interface Patch {
  set: string[];
  remove: string[];
  label: string;
}
export interface Avatar {
  figure: string;
  colour: string;
}
/* a participant as the others know it (data-model.md): the code of the link it came by is the host's alone */
export interface Participant {
  id: string;
  name: string;
  avatar: Avatar;
  access: Access;
  state: State;
}
/* what a participant is doing now, and in which document of a shared hierarchy; null takes a thing away */
export interface Doing {
  doc?: string;
  pointer?: Place | null;
  selection?: string[];
  view?: ViewAt;
  live?: string | null;
  follows?: string | null;
}
/* an item of the path to the shared document, from the root */
export interface Crumb {
  name: string;
  kind: string;
  icon?: string;
  colour?: string;
}

/* an item of a shared hierarchy: open where a guest opens it, as an item whose tool collaborates; an item that only
   leads to those, as one above the item that is shared, is not */
export interface SharedItem {
  id: string;
  parent: string;
  name: string;
  kind: string;
  icon?: string;
  colour?: string;
  open: boolean;
  /* the tools that were added to it, by their types: what they show of it a guest looks at (ask) */
  tools?: string[];
}

/* the version of the tool the host's project makes the documents of a kind with (etalii.adp spec 102, contracts/
   protocol.md, "The versions of the tools") */
export interface SharedTool {
  kind: string;
  version: string;
}

export type GuestMessage =
  | { v: 1; t: 'join'; link: string; name: string }
  | { v: 1; t: 'patch'; id: number; patch: Patch; doc?: string }
  | { v: 1; t: 'undo'; doc?: string }
  | { v: 1; t: 'redo'; doc?: string }
  | ({ v: 1; t: 'presence' } & Doing)
  | { v: 1; t: 'ask'; id: number; name: string; args: string; doc?: string }
  | { v: 1; t: 'again' }
  | { v: 1; t: 'leave' };

export type RefusedCode = 'link' | 'version' | 'full' | 'look' | 'undo' | 'check';
export const REFUSED_CODES = ['link', 'version', 'full', 'look', 'undo', 'check'] as const;
export type EndedWhy = 'stopped' | 'disconnected' | 'deleted' | 'unreadable' | 'away';
export const ENDED_WHY = ['stopped', 'disconnected', 'deleted', 'unreadable', 'away'] as const;

export interface Welcome {
  v: 1;
  t: 'welcome';
  you: string;
  participants: Participant[];
  /* the document, as the text of its file */
  document: string;
  trail: Crumb[];
  seq: number;
  undo: string;
  redo: string;
  /* the shared hierarchy, where an area or a group is shared; its documents follow, each as a document message */
  items?: SharedItem[];
}

export type HostMessage =
  | Welcome
  | { v: 1; t: 'refused'; code: RefusedCode; message: string }
  | { v: 1; t: 'patched'; seq: number; by: string; patch: Patch; of?: number; undo: string; redo: string; doc?: string }
  | ({ v: 1; t: 'presence'; by: string } & Doing)
  | { v: 1; t: 'roster'; participants: Participant[] }
  | { v: 1; t: 'access'; access: Access }
  | { v: 1; t: 'trail'; trail: Crumb[] }
  | { v: 1; t: 'items'; items: SharedItem[] }
  | { v: 1; t: 'document'; doc: string; document: string; undo: string; redo: string }
  | { v: 1; t: 'answer'; id: number; part: number; parts: number; text: string; wrong?: string }
  | { v: 1; t: 'tools'; tools: SharedTool[] }
  | { v: 1; t: 'findings'; findings: SharedFinding[]; checks: SharedCheck[] }
  | { v: 1; t: 'ended'; why: EndedWhy };

/* ---- the checks ---------------------------------------------------------------------------------------------- */

type Check = (value: unknown) => boolean;
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const str =
  (max = 1_000_000): Check =>
  value =>
    typeof value === 'string' && value.length <= max;
const num: Check = value => typeof value === 'number' && Number.isFinite(value);
const count: Check = value => Number.isSafeInteger(value) && (value as number) >= 0;
const oneOf =
  (values: readonly string[]): Check =>
  value =>
    typeof value === 'string' && values.includes(value);
const list =
  (each: Check, max = 100_000): Check =>
  value =>
    Array.isArray(value) && value.length <= max && value.every(each);
const nullable =
  (check: Check): Check =>
  value =>
    value === null || check(value);
const ID = str(64);
/* a short name: one to twenty characters, not only spaces */
export const nameOk = (value: unknown): boolean =>
  typeof value === 'string' && Array.from(value).length <= MAX_NAME && value.trim().length > 0;

/* the fields of each shape a message is checked by, for the test that holds them to the contract's tables */
const FIELDS = new WeakMap<Check, readonly string[]>();
/* the fields a check reads */
export const fieldsOf = (check: Check): readonly string[] | undefined => FIELDS.get(check);
/* an object of the given fields; required ones must be there, optional ones may be, and no other may */
function shape(required: Record<string, Check>, optional: Record<string, Check> = {}): Check {
  const check: Check = value => {
    if (!isObject(value)) {
      return false;
    }
    for (const key of Object.keys(value)) {
      if (!(key in required) && !(key in optional)) {
        return false;
      }
    }
    for (const [key, check] of Object.entries(required)) {
      if (!(key in value) || !check(value[key])) {
        return false;
      }
    }
    for (const [key, check] of Object.entries(optional)) {
      if (key in value && !check(value[key])) {
        return false;
      }
    }
    return true;
  };
  FIELDS.set(check, [...Object.keys(required), ...Object.keys(optional)]);
  return check;
}

const place = shape({ x: num, y: num });
const viewAt = shape({ x: num, y: num, zoom: value => num(value) && (value as number) > 0 });
const patch = shape({ set: list(str(), 10_000), remove: list(ID, 10_000), label: str(80) });
const avatar = shape({ figure: str(40), colour: str(40) });
const participant = shape({ id: ID, name: nameOk, avatar, access: oneOf(ACCESSES), state: oneOf(STATES) });
const crumb = shape({ name: str(400), kind: str(200) }, { icon: str(200), colour: str(40) });
const sharedItem = shape(
  { id: ID, parent: str(64), name: str(400), kind: str(200), open: value => typeof value === 'boolean' },
  { icon: str(200), colour: str(40), tools: list(str(200), 64) },
);
const sharedTool = shape({ kind: str(200), version: str(64) });
/* the longest arguments a guest asks with, and the longest part an answer is sent in, both in characters: a part that is
   all quotes, or all characters of three bytes, is still a message */
const MOST_ASKED = 20_000;
export const ANSWER_PART = 600_000;
/* what a guest asks for the bytes of a file its document names by; a call of a tool is asked by the tool's type and the
   call's name, with a slash between them */
export const BYTES = 'bytes';
/* what a guest asks for the tool of a document by, where its Plicea does not have it and the person agreed to run it */
export const TOOL = 'tool';
/* the most parts an answer is sent in */
export const MOST_PARTS = 24;
/* the most items a shared hierarchy shows */
export const MOST_ITEMS = 5_000;
const sharedFinding = shape(
  { item: ID, severity: oneOf(FINDING_SEVERITIES), message: str(LONGEST_FINDING) },
  { file: str(1_000), line: count, column: count, code: str(64), by: str(LONGEST_BY) },
);
const sharedCheck = shape({
  item: ID,
  state: oneOf(CHECK_STATES),
  errors: count,
  warnings: count,
  missing: list(str(400), 1_000),
  by: str(200),
});
const doing = {
  pointer: nullable(place),
  selection: list(ID, 10_000),
  view: viewAt,
  live: nullable(str()),
  follows: nullable(ID),
  doc: ID,
};
const V = { v: (value: unknown) => value === PROTOCOL_VERSION };

/* every message a guest may send, by its type (contracts/protocol.md, "Guest → host") */
export const GUEST_MESSAGES: Record<GuestMessage['t'], Check> = {
  join: shape({ ...V, t: oneOf(['join']), link: str(64), name: nameOk }),
  patch: shape({ ...V, t: oneOf(['patch']), id: count, patch }, { doc: ID }),
  undo: shape({ ...V, t: oneOf(['undo']) }, { doc: ID }),
  redo: shape({ ...V, t: oneOf(['redo']) }, { doc: ID }),
  presence: shape({ ...V, t: oneOf(['presence']) }, doing),
  ask: shape({ ...V, t: oneOf(['ask']), id: count, name: str(300), args: str(MOST_ASKED) }, { doc: ID }),
  again: shape({ ...V, t: oneOf(['again']) }),
  leave: shape({ ...V, t: oneOf(['leave']) }),
};
/* every message the host may send, by its type (contracts/protocol.md, "Host → guest") */
export const HOST_MESSAGES: Record<HostMessage['t'], Check> = {
  welcome: shape(
    {
      ...V,
      t: oneOf(['welcome']),
      you: ID,
      participants: list(participant, 64),
      document: str(),
      trail: list(crumb, 64),
      seq: count,
      undo: str(80),
      redo: str(80),
    },
    { items: list(sharedItem, MOST_ITEMS) },
  ),
  refused: shape({ ...V, t: oneOf(['refused']), code: oneOf(REFUSED_CODES), message: str(400) }),
  patched: shape(
    { ...V, t: oneOf(['patched']), seq: count, by: ID, patch, undo: str(80), redo: str(80) },
    { of: count, doc: ID },
  ),
  presence: shape({ ...V, t: oneOf(['presence']), by: ID }, doing),
  roster: shape({ ...V, t: oneOf(['roster']), participants: list(participant, 64) }),
  access: shape({ ...V, t: oneOf(['access']), access: oneOf(ACCESSES) }),
  trail: shape({ ...V, t: oneOf(['trail']), trail: list(crumb, 64) }),
  items: shape({ ...V, t: oneOf(['items']), items: list(sharedItem, MOST_ITEMS) }),
  document: shape({ ...V, t: oneOf(['document']), doc: ID, document: str(), undo: str(80), redo: str(80) }),
  answer: shape(
    { ...V, t: oneOf(['answer']), id: count, part: count, parts: count, text: str(ANSWER_PART) },
    { wrong: str(400) },
  ),
  tools: shape({ ...V, t: oneOf(['tools']), tools: list(sharedTool, 1_000) }),
  findings: shape({
    ...V,
    t: oneOf(['findings']),
    findings: list(sharedFinding, MOST_FINDINGS),
    checks: list(sharedCheck, MOST_ITEMS),
  }),
  ended: shape({ ...V, t: oneOf(['ended']), why: oneOf(ENDED_WHY) }),
};

const sizeOk = (value: unknown): boolean => {
  try {
    return new TextEncoder().encode(JSON.stringify(value)).length <= MAX_MESSAGE_BYTES;
  } catch {
    return false;
  }
};
/* The message a guest sent, where it is one; undefined where it is not, which is then dropped. */
export function guestMessage(value: unknown): GuestMessage | undefined {
  if (!isObject(value) || typeof value.t !== 'string' || !Object.hasOwn(GUEST_MESSAGES, value.t)) {
    return undefined;
  }
  return GUEST_MESSAGES[value.t as GuestMessage['t']](value) && sizeOk(value) ? (value as GuestMessage) : undefined;
}
/* The message the host sent, where it is one. */
export function hostMessage(value: unknown): HostMessage | undefined {
  if (!isObject(value) || typeof value.t !== 'string' || !Object.hasOwn(HOST_MESSAGES, value.t)) {
    return undefined;
  }
  return HOST_MESSAGES[value.t as HostMessage['t']](value) && sizeOk(value) ? (value as HostMessage) : undefined;
}
/* whether a message is of another version than this page's, so that its sender is told so in words */
export const otherVersion = (value: unknown): boolean =>
  isObject(value) && typeof value.v === 'number' && value.v !== PROTOCOL_VERSION;

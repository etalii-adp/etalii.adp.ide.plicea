/* The eleven kinds of node of an agent behavior model, as the standalone IDE's diagram etalii/agent-behavior-modelling
   has them (etalii.adp definitions/diagrams/agent-behavior-modelling.md, "Mapping from the .dis to the implementation"):
   the keyword the Markdown carries in bold before a node's label, what a node of the kind may hold beneath it, and
   what it does, in the words the file tells the agent. The keywords are plain English on purpose: the file is read by a
   model that may never have heard of a behavior tree. Nothing here knows a page, a disk or Plicea. */
import { present } from '../../../../../core/platform/present';

/* what a node may hold beneath it: one or more children (composite), exactly one (decorator, drawn as a wrapper), or
   none (leaf) */
export type Family = 'composite' | 'decorator' | 'leaf';

export type KindId =
  | 'sequence'
  | 'fallback'
  | 'parallel'
  | 'retry'
  | 'repeat'
  | 'guard'
  | 'approval'
  | 'check'
  | 'action'
  | 'ask'
  | 'delegate';

export interface NodeKind {
  id: KindId;
  /* what the Markdown says in bold before the label; a Retry's says its count (keywordOf) */
  keyword: string;
  /* what the toolbox and the menus call it */
  menu: string;
  family: Family;
  /* one sentence on what the node does, as the agent is told it */
  meaning: string;
  /* the label a new node of the kind starts with */
  starting: string;
  /* the icon of ide-symbols it is shown with in the toolbox and the menus */
  icon: string;
}

/* every kind, in the order the toolbox and the menus list them */
export const KINDS: readonly NodeKind[] = [
  {
    id: 'sequence',
    keyword: 'Do in order',
    menu: 'Do in order',
    family: 'composite',
    meaning: 'runs its children one after another, and fails as soon as one fails',
    starting: 'New steps',
    icon: 'list',
  },
  {
    id: 'fallback',
    keyword: 'Try in order',
    menu: 'Try in order',
    family: 'composite',
    meaning: 'tries its children one after another, and succeeds as soon as one succeeds',
    starting: 'New alternatives',
    icon: 'branch',
  },
  {
    id: 'parallel',
    keyword: 'Do together',
    menu: 'Do together',
    family: 'composite',
    meaning: 'runs its children independently, at the same time where you can, and succeeds when all of them succeed',
    starting: 'New independent work',
    icon: 'flow',
  },
  {
    id: 'retry',
    keyword: 'Retry up to N times',
    menu: 'Retry',
    family: 'decorator',
    meaning: 'runs its child again when it fails, at most N times in all',
    starting: '',
    icon: 'reload',
  },
  {
    id: 'repeat',
    keyword: 'Repeat until',
    menu: 'Repeat until',
    family: 'decorator',
    meaning: 'runs its child again and again until its condition holds',
    starting: 'New condition',
    icon: 'reset',
  },
  {
    id: 'guard',
    keyword: 'Only while',
    menu: 'Only while',
    family: 'decorator',
    meaning: 'runs its child only while its condition holds, and abandons it when the condition stops holding',
    starting: 'New condition',
    icon: 'filter',
  },
  {
    id: 'approval',
    keyword: 'Ask approval before',
    menu: 'Ask approval before',
    family: 'decorator',
    meaning:
      "says what its child is about to do and waits for the user's explicit approval; without it, the node fails",
    starting: '',
    icon: 'lock',
  },
  {
    id: 'check',
    keyword: 'Check',
    menu: 'Check',
    family: 'leaf',
    meaning:
      'answers its question from the conversation, your memory or a tool result; it succeeds when the answer is yes, and never acts',
    starting: 'New question',
    icon: 'check',
  },
  {
    id: 'action',
    keyword: 'Do',
    menu: 'Do',
    family: 'leaf',
    meaning: 'carries out one piece of work: a tool call, an answer, an edit',
    starting: 'New action',
    icon: 'play',
  },
  {
    id: 'ask',
    keyword: 'Ask the user',
    menu: 'Ask the user',
    family: 'leaf',
    meaning: 'asks its question and waits for the answer',
    starting: 'New question for the user',
    icon: 'chat',
  },
  {
    id: 'delegate',
    keyword: 'Delegate',
    menu: 'Delegate',
    family: 'leaf',
    meaning: 'hands its task to a sub-agent, or follows the behavior file it links to',
    starting: 'New task',
    icon: 'bot',
  },
];

export const KIND_IDS: readonly KindId[] = KINDS.map(kind => kind.id);
const BY_ID = new Map(KINDS.map(kind => [kind.id, kind]));

/* how many attempts a new Retry allows */
export const DEFAULT_ATTEMPTS = 3;

export const isKind = (id: string): id is KindId => BY_ID.has(id as KindId);
export const kindOf = (id: string): NodeKind =>
  BY_ID.get(id as KindId) ?? present(BY_ID.get('action'), "BY_ID.get('action')");
export const familyOf = (id: string): Family => kindOf(id).family;

/* the keyword a node of a kind is written with: a Retry's says its count, with the singular for one attempt */
export const keywordOf = (id: string, attempts: number): string =>
  id === 'retry' ? `Retry up to ${attempts} ${attempts === 1 ? 'time' : 'times'}` : kindOf(id).keyword;

/* The kind a keyword names, with a Retry's count; undefined where it names none. Read without regard to case or the
   spaces around and between its words, as a person typing the Markdown by hand writes it. */
export function fromKeyword(keyword: string): { kind: KindId; attempts: number } | undefined {
  const normal = keyword.split(' ').filter(Boolean).join(' ');
  const retry = /^retry up to (\d{1,6}) times?$/i.exec(normal);
  if (retry) {
    return { kind: 'retry', attempts: Number(retry[1]) };
  }
  const found = KINDS.find(kind => kind.id !== 'retry' && kind.keyword.toLowerCase() === normal.toLowerCase());
  return found ? { kind: found.id, attempts: 0 } : undefined;
}

/* the words of a count: "1 child", "2 children" */
export const counted = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

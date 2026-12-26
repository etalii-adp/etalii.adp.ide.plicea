/* The page of a network client, whatever its protocol: the requests at the left, with how their last answers came out;
   the one that is chosen in the middle, its address with Send over the tabs of what it sends, how it is checked and
   what it is for; and under or beside it what it was answered. All of it is made of what the protocol says of itself
   (model/protocol.ts), so that every client is laid out alike and a field is added in one place.

   A change is a command of the document, as every tool's is. A request is sent by the tool's service (backend/calls.ts)
   from the document, after what a person typed last is written there; the page is handed the answer, and told where one
   came by another way, as when the agent sent it. What does not hold in the last answers is listed in the Problems.
   How a person looks at it, and how much room each part has, is this browser's. */
import {
  type DeepReadonly,
  type Item,
  type Shown,
  type ToolHost,
  clamp,
  follow,
} from '../../../../../core/client/common/tool/kit';
import type { MessageForm, NetDocument, NetRequest, Rule } from '../document';
import type { Field, Protocol, Suggestion } from '../model/protocol';
import type { Answer, AnswerBrief, Said, Talk } from '../model/answer';
import { useEffect, useRef, useState } from 'preact/hooks';
import { newShortGuid } from '../../../../../core/platform/ids';

export type ClientShown = Shown<NetDocument> & { readonly protocol: Protocol };
/** What is chosen at the left where it is no request: the variables. */
export const VARIABLES = '@variables';
/** The tabs of a request beside those of its protocol. */
export const CHECKS = 'Checks';
export const NOTES = 'Notes';
/** The tabs of an answer. */
export const ANSWER_TABS = ['Answer', 'Headers', 'Cookies', 'Checks', 'Log', 'Conversation'] as const;
export type AnswerTab = (typeof ANSWER_TABS)[number];

export interface ClientPage {
  readonly doc: NetDocument;
  readonly protocol: Protocol;
  readonly locked: boolean;
  /* the list */
  readonly find: string;
  setFind: (find: string) => void;
  readonly requests: readonly NetRequest[];
  readonly picked: string;
  readonly request: NetRequest | undefined;
  pick: (id: string) => void;
  briefOf: (id: string) => AnswerBrief | undefined;
  add: () => void;
  copy: (id: string) => void;
  remove: (id: string) => void;
  menu: (event: MouseEvent, id: string) => void;
  /* the request that is chosen */
  readonly tabs: readonly string[];
  readonly tab: string;
  chooseTab: (tab: string) => void;
  /* a list is changed by what is done to it as it is then, since what was typed before may still be on its way */
  set: (field: Field, value: unknown) => void;
  setList: <T>(field: Field, by: (now: readonly T[]) => T[]) => void;
  rename: (name: string) => void;
  describe: (words: string) => void;
  setRules: (by: (now: readonly Rule[]) => readonly Rule[]) => void;
  addRule: () => void;
  /* checks made of what the last answer is, so that a person starts from what is there */
  checkThis: (() => void) | undefined;
  /* sending */
  readonly sending: boolean;
  isSending: (id: string) => boolean;
  send: () => void;
  sendAll: () => void;
  readonly answer: Answer | undefined;
  readonly answerTab: AnswerTab;
  readonly answerTabs: readonly AnswerTab[];
  chooseAnswerTab: (tab: AnswerTab) => void;
  readonly raw: boolean;
  toggleRaw: () => void;
  copyText: (text: string) => void;
  /* talking over a connection that is kept open */
  readonly talk: Talk | undefined;
  readonly connecting: boolean;
  connect: () => void;
  say: (message: string, as: MessageForm) => void;
  hangUp: () => void;
  /* the variables */
  addVariable: () => void;
  setVariable: (id: string, change: { name?: string; value?: string; secret?: boolean }) => void;
  removeVariable: (id: string) => void;
  setSecret: (id: string, value: string) => void;
  isSet: (id: string) => boolean;
  /* what the field that suggests may hold, asked once a person goes to it */
  readonly suggestions: readonly Suggestion[];
  suggest: () => void;
  /* the room of the parts */
  readonly below: boolean;
  togglePlace: () => void;
  readonly sized: Readonly<Record<string, string>>;
  resizeList: (event: PointerEvent) => void;
  resizeAnswer: (event: PointerEvent) => void;
}

/* how a person looks at one document */
export interface Look {
  readonly picked?: string;
  readonly tab?: string;
  readonly answerTab?: AnswerTab;
  readonly raw?: boolean;
}
export const lookOf = (item: Item): string => `netclient:${item.id}`;
/* how much room the parts have, for every network client alike */
export interface Room {
  readonly list?: number;
  readonly wide?: number;
  readonly high?: number;
  readonly below?: boolean;
}
export const ROOM = 'netclient-room';
const LEAST = 140;

export const plain = <T>(value: DeepReadonly<T>): T => value as T;
export const worded = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/* follows a sash until it is let go: the part before it for the list, the one after it for the answer */
export function resized(event: PointerEvent, part: 'list' | 'answer', keep: (room: Room) => void): void {
  const bar = event.currentTarget as HTMLElement;
  const box = bar.parentElement;
  const sized = part === 'list' ? bar.previousElementSibling : bar.nextElementSibling;
  if (!(box instanceof HTMLElement) || !(sized instanceof HTMLElement)) {
    return;
  }
  const isBelow = getComputedStyle(box).flexDirection === 'column';
  const from = isBelow ? sized.offsetHeight : sized.offsetWidth;
  const most = Math.max(LEAST, (isBelow ? box.offsetHeight : box.offsetWidth) - LEAST);
  const name = part === 'list' ? 'list' : isBelow ? 'high' : 'wide';
  let size = from;
  follow(event, bar, {
    move: (dx, dy) => {
      const by = isBelow ? dy : dx;
      size = clamp(from + (part === 'list' ? by : -by), LEAST, most);
      box.style.setProperty(`--nc-${name}`, `${size}px`);
    },
    up: () => {
      keep({ [name]: size });
    },
  });
}

/* the last answers of the requests of a document, and what is on its way */
export function useAnswers(
  host: ToolHost,
  item: Item,
  protocol: Protocol,
  picked: string,
): {
  answers: Readonly<Record<string, Answer>>;
  briefs: readonly AnswerBrief[];
  sending: ReadonlySet<string>;
  send: (request: string) => Promise<void>;
} {
  const [answers, setAnswers] = useState<Readonly<Record<string, Answer>>>({});
  const [briefs, setBriefs] = useState<readonly AnswerBrief[]>([]);
  const [sending, setSending] = useState<ReadonlySet<string>>(new Set());
  const now = useRef({ picked, sending: new Set<string>() });
  now.current.picked = picked;
  const readBriefs = async (): Promise<void> => {
    try {
      setBriefs(await host.service.call<AnswerBrief[]>(item, 'lasts'));
    } catch {
      /* a page without a service of its own, as a guest of a collaboration, has no answers */
      setBriefs([]);
    }
  };
  const read = async (request: string): Promise<void> => {
    try {
      const answer = await host.service.call<Answer | null>(item, 'last', { request });
      if (answer) {
        setAnswers(was => ({ ...was, [request]: answer }));
      }
    } catch {
      /* as above */
    }
  };
  useEffect(() => {
    void readBriefs();
    return host.service.on(protocol.type, 'answered', body => {
      const told = body as { item: string; request: string };
      if (told.item !== item.id || now.current.sending.has(told.request)) {
        return;
      }
      void readBriefs();
      /* what was read before is of an earlier time: it is read again now, or once its request is chosen */
      setAnswers(({ [told.request]: _, ...others }) => others);
      if (told.request === now.current.picked) {
        void read(told.request);
      }
    });
  }, [item.id]);
  useEffect(() => {
    if (picked && picked !== VARIABLES && !answers[picked]) {
      void read(picked);
    }
  }, [item.id, picked]);
  const send = async (request: string): Promise<void> => {
    if (now.current.sending.has(request)) {
      return;
    }
    now.current.sending.add(request);
    setSending(new Set(now.current.sending));
    try {
      const answer = await host.service.call<Answer>(item, 'send', { request });
      setAnswers(was => ({ ...was, [request]: answer }));
      await readBriefs();
    } catch (error) {
      host.problems.failed(item, worded(error));
    } finally {
      now.current.sending.delete(request);
      setSending(new Set(now.current.sending));
    }
  };
  return { answers, briefs, sending, send };
}

/* the connection the request that is chosen talks over */
export function useTalk(
  host: ToolHost,
  item: Item,
  protocol: Protocol,
  picked: string,
): {
  talk: Talk | undefined;
  connecting: boolean;
  connect: () => Promise<void>;
  say: (message: string, as: MessageForm) => Promise<void>;
  hangUp: () => Promise<void>;
} {
  const [talks, setTalks] = useState<Readonly<Record<string, Talk>>>({});
  const [connecting, setConnecting] = useState(false);
  const lines = useRef(new Map<string, Said[]>());
  const reading = useRef(new Map<string, Promise<void>>());
  const isRequest = !!protocol.talks && !!picked && picked !== VARIABLES;
  /* reads what was said since the last time, one reading after the other */
  const read = (request: string): Promise<void> => {
    const next = (reading.current.get(request) ?? Promise.resolve()).then(async () => {
      const held = lines.current.get(request) ?? [];
      const talk = await host.service.call<Talk>(item, 'heard', { request, from: held.length });
      const all = [...held, ...talk.lines];
      lines.current.set(request, all);
      setTalks(was => ({ ...was, [request]: { ...talk, lines: all } }));
    });
    const done = next.catch(() => undefined);
    reading.current.set(request, done);
    return done;
  };
  useEffect(
    () =>
      protocol.talks
        ? host.service.on(protocol.type, 'said', body => {
            const told = body as { item: string; request: string };
            if (told.item === item.id) {
              void read(told.request);
            }
          })
        : undefined,
    [item.id],
  );
  useEffect(() => {
    if (isRequest) {
      void read(picked);
    }
  }, [item.id, picked, isRequest]);
  const doing = async (run: () => Promise<unknown>): Promise<void> => {
    try {
      await run();
    } catch (error) {
      host.problems.failed(item, worded(error));
    }
    await read(picked);
  };
  return {
    talk: isRequest ? talks[picked] : undefined,
    connecting,
    connect: async (): Promise<void> => {
      setConnecting(true);
      lines.current.set(picked, []);
      await doing(() => host.service.call(item, 'open', { request: picked }));
      setConnecting(false);
    },
    say: (message: string, as: MessageForm) =>
      doing(() => host.service.call(item, 'say', { request: picked, message, as })),
    hangUp: () => doing(() => host.service.call(item, 'hang_up', { request: picked })),
  };
}

/* what the field that suggests may hold for the request that is chosen, asked again where what it is asked by changed */
export function useSuggestions(
  host: ToolHost,
  item: Item,
  request: NetRequest | undefined,
  asks: string,
): { suggestions: readonly Suggestion[]; suggest: () => Promise<void> } {
  const [found, setFound] = useState<{ of: string; suggestions: readonly Suggestion[] }>({ of: '', suggestions: [] });
  const isAsked = useRef('');
  return {
    suggestions: found.of === asks ? found.suggestions : [],
    suggest: async (): Promise<void> => {
      if (!request || isAsked.current === asks) {
        return;
      }
      isAsked.current = asks;
      try {
        const suggestions = await host.service.call<Suggestion[]>(item, 'suggest', { request: request.id });
        setFound({ of: asks, suggestions });
      } catch (error) {
        isAsked.current = '';
        host.problems.failed(item, worded(error));
      }
    },
  };
}

/* the secrets this person set, by the ids of their variables */
export function useSecrets(
  host: ToolHost,
  item: Item,
): { isSet: (id: string) => boolean; setSecret: (variable: string, value: string) => void } {
  const [set, setSet] = useState<readonly string[]>([]);
  useEffect(() => {
    host.service.call<string[]>(item, 'secrets').then(setSet, () => {
      setSet([]);
    });
  }, [item.id]);
  return {
    isSet: (id: string) => set.includes(id),
    setSecret: (variable: string, value: string): void => {
      host.service.call<string[]>(item, 'set_secret', { variable, value }).then(setSet, (error: unknown) => {
        host.problems.failed(item, worded(error));
      });
    },
  };
}

/* checks made of what an answer is: its status, and what kind of thing it holds */
export function rulesOf(protocol: Protocol, answer: Answer): Rule[] {
  const type = answer.headers?.find(([name]) => name.toLowerCase() === 'content-type')?.[1].split(';')[0];
  const [first] = answer.received;
  return [
    ...(protocol.measures.includes('status') && answer.status
      ? [{ id: newShortGuid(), of: 'status', is: 'equals', value: answer.status } as const]
      : []),
    ...(protocol.measures.includes('header') && type
      ? [{ id: newShortGuid(), of: 'header', at: 'Content-Type', is: 'contains', value: type } as const]
      : []),
    ...(!protocol.measures.includes('status') && first?.text
      ? [
          {
            id: newShortGuid(),
            of: 'text',
            is: 'contains',
            value: first.text.trim().split('\n')[0].slice(0, 80),
          } as const,
        ]
      : []),
  ];
}

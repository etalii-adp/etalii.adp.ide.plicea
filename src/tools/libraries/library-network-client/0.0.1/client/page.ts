/* The page of a network client, whatever its protocol: the requests at the left, with how their last answers came out;
   the one that is chosen in the middle, its address with Send over the tabs of what it sends, how it is checked and
   what it is for; and under or beside it what it was answered. All of it is made of what the protocol says of itself
   (model/protocol.ts), so that every client is laid out alike and a field is added in one place.

   A change is a command of the document, as every tool's is. A request is sent by the tool's service (backend/calls.ts)
   from the document, after what a person typed last is written there; the page is handed the answer, and told where one
   came by another way, as when the agent sent it. What does not hold in the last answers is listed in the Problems.
   How a person looks at it, and how much room each part has, is this browser's. */
import type { Dispatch, StateUpdater } from 'preact/hooks';
import { h, type VNode } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  clamp,
  follow,
  toolBy,
  type DeepReadonly,
  type Item,
  type MenuEntry,
  type Shown,
  type Tool,
  type ToolHost,
} from '../../../../../core/client/common/tool/kit';
import { newShortGuid } from '../../../../../core/platform/ids';
import type { Answer, AnswerBrief, Said, Talk } from '../model/answer';
import { emptyDocument, type MessageForm, type NetDocument, type NetRequest, type Rule } from '../document';
import { addRequest, copyRequest, moveRequest, setField } from '../model/edits';
import { COMPARISONS, tabsOf, valueOf, type Field, type Protocol, type Suggestion } from '../model/protocol';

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
interface Look {
  readonly picked?: string;
  readonly tab?: string;
  readonly answerTab?: AnswerTab;
  readonly raw?: boolean;
}
const lookOf = (item: Item): string => `netclient:${item.id}`;
/* how much room the parts have, for every network client alike */
interface Room {
  readonly list?: number;
  readonly wide?: number;
  readonly high?: number;
  readonly below?: boolean;
}
const ROOM = 'netclient-room';
const LEAST = 140;

const plain = <T>(value: DeepReadonly<T>): T => value as T;
const worded = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/* follows a sash until it is let go: the part before it for the list, the one after it for the answer */
function resized(event: PointerEvent, part: 'list' | 'answer', keep: (room: Room) => void): void {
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
function useAnswers(host: ToolHost, item: Item, protocol: Protocol, picked: string) {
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
function useTalk(host: ToolHost, item: Item, protocol: Protocol, picked: string) {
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
  useEffect(() => {
    if (!protocol.talks) {
      return undefined;
    }
    const on = (topic: string, run: (request: string) => void) =>
      host.service.on(protocol.type, topic, body => {
        const told = body as { item: string; request: string };
        if (told.item === item.id) {
          run(told.request);
        }
      });
    /* the agent connects too: what was said over the connection before is let go, after what is being read */
    const connected = on('connected', request => {
      const before = reading.current.get(request) ?? Promise.resolve();
      reading.current.set(
        request,
        before.then(() => void lines.current.set(request, [])),
      );
    });
    const said = on('said', request => void read(request));
    return () => {
      connected();
      said();
    };
  }, [item.id]);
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
function useSuggestions(host: ToolHost, item: Item, request: NetRequest | undefined, asks: string) {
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
function useSecrets(host: ToolHost, item: Item) {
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
function rulesOf(protocol: Protocol, answer: Answer): Rule[] {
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

/** Works out what the page draws of a document of a network client. */
export function useClient(shown: ClientShown): ClientPage {
  const { host, item, locked, protocol } = shown;
  const doc = plain<NetDocument>(shown.doc ?? emptyDocument());
  const [find, setFind] = useState('');
  const look = (host.shell.looked(lookOf(item)) as Look | undefined) ?? {};
  const room = (host.shell.looked(ROOM) as Room | undefined) ?? {};
  const kept = (more: Look): void => {
    host.shell.look(lookOf(item), { ...((host.shell.looked(lookOf(item)) as Look | undefined) ?? {}), ...more });
    host.shell.redraw({ view: true });
  };
  const keepRoom = (more: Room): void => {
    host.shell.look(ROOM, { ...((host.shell.looked(ROOM) as Room | undefined) ?? {}), ...more });
    host.shell.redraw({ view: true });
  };
  const picked =
    look.picked === VARIABLES || doc.requests.some(one => one.id === look.picked)
      ? (look.picked ?? '')
      : (doc.requests[0]?.id ?? '');
  const request = doc.requests.find(one => one.id === picked);
  const { answers, briefs, sending, send } = useAnswers(host, item, protocol, picked);
  const talking = useTalk(host, item, protocol, picked);
  const secrets = useSecrets(host, item);
  const suggesting = protocol.fields.find(field => field.suggests);
  const { suggestions, suggest } = useSuggestions(
    host,
    item,
    request,
    JSON.stringify([
      picked,
      ...protocol.fields.flatMap(field =>
        field.suggests || field.form === 'messages' ? [] : [request?.[field.key] ?? null],
      ),
    ]),
  );

  /* a request is sent as the document has it, so what is being written is waited for */
  const writing = useRef<Promise<unknown>>(Promise.resolve());
  const change = (by: (doc: NetDocument) => void): void => {
    if (!locked) {
      writing.current = shown.change(by).catch((error: unknown) => {
        host.problems.failed(item, worded(error));
      });
    }
  };
  const changeRequest = (by: (request: NetRequest) => void, id = picked): void => {
    change(now => {
      const found = now.requests.find(one => one.id === id);
      if (found) {
        by(found);
      }
    });
  };

  /* what does not hold in the last answers is a problem of the document, until it is answered otherwise */
  const wrong = useMemo(
    () =>
      briefs.flatMap(brief => {
        const found = doc.requests.find(one => one.id === brief.request);
        return found && !brief.valid
          ? [{ id: found.id, message: `"${found.name}" was not answered validly. ${brief.wrong.join('; ')}` }]
          : [];
      }),
    [briefs, shown.doc],
  );
  const wrongSaid = JSON.stringify(wrong);
  useEffect(() => {
    host.problems.report(
      item,
      wrong.map(one => ({
        severity: 'warning' as const,
        message: one.message,
        select: () => {
          host.shell.openDoc(item, 'designer');
          kept({ picked: one.id, answerTab: 'Checks' });
        },
      })),
    );
  }, [item.id, wrongSaid]);

  const add = (): void => {
    const id = newShortGuid();
    change(now => {
      addRequest(now, `Request ${now.requests.length + 1}`, picked).id = id;
    });
    kept({ picked: id, tab: undefined });
  };
  const copy = (id: string): void => {
    let made = '';
    change(now => {
      made = copyRequest(now, id)?.id ?? '';
    });
    void writing.current.then(() => {
      kept({ picked: made });
    });
  };
  const remove = (id: string): void => {
    const at = doc.requests.findIndex(one => one.id === id);
    change(now => {
      now.requests = now.requests.filter(one => one.id !== id);
    });
    if (id === picked) {
      kept({ picked: (doc.requests[at + 1] ?? doc.requests[at - 1])?.id });
    }
  };
  const answer = request ? answers[request.id] : undefined;
  const answerTabs = ANSWER_TABS.filter(tab =>
    tab === 'Conversation'
      ? protocol.talks
      : tab === 'Cookies'
        ? protocol.fields.some(field => field.key === 'cookies')
        : tab === 'Headers'
          ? protocol.measures.includes('header')
          : true,
  );
  const tabs = [...tabsOf(protocol), CHECKS, NOTES];
  const rules = request?.checks ?? [];
  const setRules = (by: (now: readonly Rule[]) => readonly Rule[]): void => {
    changeRequest(one => {
      const next = by(one.checks ?? []);
      if (next.length) {
        one.checks = [...next];
      } else {
        delete one.checks;
      }
    });
  };
  const changeVariables = (
    by: (list: NonNullable<NetDocument['variables']>) => NonNullable<NetDocument['variables']>,
  ) => {
    change(now => {
      const list = by(now.variables ?? []);
      if (list.length) {
        now.variables = list;
      } else {
        delete now.variables;
      }
    });
  };

  return {
    doc,
    protocol,
    locked,
    find,
    setFind,
    requests: doc.requests.filter(one =>
      `${one.name} ${protocol.address(one)}`.toLowerCase().includes(find.trim().toLowerCase()),
    ),
    picked,
    request,
    pick: id => {
      kept({ picked: id });
    },
    briefOf: id => briefs.find(one => one.request === id),
    add,
    copy,
    remove,
    menu: (event, id) => {
      event.preventDefault();
      const at = doc.requests.findIndex(one => one.id === id);
      const entries: MenuEntry[] = [
        { label: 'Send', icon: 'play', action: () => void writing.current.then(() => send(id)) },
        '-',
        {
          label: 'Duplicate',
          icon: 'copy',
          disabled: locked,
          action: () => {
            copy(id);
          },
        },
        {
          label: 'Move Up',
          icon: 'up',
          disabled: locked || at === 0,
          action: () => {
            change(now => {
              moveRequest(now, id, at - 1);
            });
          },
        },
        {
          label: 'Move Down',
          icon: 'down',
          disabled: locked || at === doc.requests.length - 1,
          action: () => {
            change(now => {
              moveRequest(now, id, at + 1);
            });
          },
        },
        '-',
        {
          label: 'Delete',
          icon: 'trash',
          disabled: locked,
          action: () => {
            remove(id);
          },
        },
      ];
      host.shell.menu(entries, event.clientX, event.clientY);
    },
    tabs,
    tab: tabs.includes(look.tab ?? '') ? (look.tab ?? '') : tabs[0],
    chooseTab: tab => {
      kept({ tab });
    },
    setList: (field, by) => {
      changeRequest(one => {
        setField(one, field, by((one[field.key] as never[] | undefined) ?? []));
      });
    },
    set: (field, value) => {
      changeRequest(one => {
        setField(one, field, value);
        const sets = field === suggesting ? suggestions.find(each => each.value === value)?.sets : undefined;
        for (const other of protocol.fields) {
          const isEmpty = !(one[other.key] as unknown[] | undefined)?.length;
          if (sets?.[other.key] !== undefined && isEmpty) {
            setField(one, other, sets[other.key]);
          }
        }
      });
    },
    rename: name => {
      if (name.trim()) {
        changeRequest(one => {
          one.name = name.trim();
        });
      }
    },
    describe: words => {
      changeRequest(one => {
        if (words.trim()) {
          one.description = words;
        } else {
          delete one.description;
        }
      });
    },
    setRules,
    addRule: () => {
      const of = protocol.measures[0];
      setRules(now => [...now, { id: newShortGuid(), of, is: COMPARISONS[of][0], value: '' }]);
    },
    checkThis:
      answer && answer.error === undefined && !rules.length && !locked
        ? () => {
            setRules(() => rulesOf(protocol, answer));
          }
        : undefined,
    sending: !!request && sending.has(request.id),
    isSending: id => sending.has(id),
    send: () => {
      if (request) {
        if (look.answerTab === 'Conversation') {
          kept({ answerTab: 'Answer' });
        }
        void writing.current.then(() => send(request.id));
      }
    },
    sendAll: () =>
      void writing.current.then(async () => {
        /* one after the other, since one may make what the next one reads */
        for (const one of doc.requests) {
          await send(one.id);
        }
      }),
    answer,
    answerTab: look.answerTab && answerTabs.includes(look.answerTab) ? look.answerTab : 'Answer',
    answerTabs,
    chooseAnswerTab: answerTab => {
      kept({ answerTab });
    },
    raw: look.raw ?? false,
    toggleRaw: () => {
      kept({ raw: !look.raw });
    },
    copyText: text => {
      navigator.clipboard.writeText(text).catch((error: unknown) => {
        host.problems.failed(item, worded(error));
      });
    },
    talk: talking.talk,
    connecting: talking.connecting,
    connect: () => {
      kept({ answerTab: 'Conversation' });
      void writing.current.then(talking.connect);
    },
    say: (message, as) => void talking.say(message, as),
    hangUp: () => void talking.hangUp(),
    addVariable: () => {
      changeVariables(list => {
        const names = new Set(list.map(one => one.name));
        let at = list.length + 1;
        while (names.has(`variable${at}`)) {
          at++;
        }
        return [...list, { id: newShortGuid(), name: `variable${at}`, value: '' }];
      });
    },
    setVariable: (id, { name, value, secret }) => {
      changeVariables(list =>
        list.map(one => {
          if (one.id !== id) {
            return one;
          }
          const isSecret = secret ?? one.secret ?? false;
          return {
            id,
            name: name?.trim() || one.name,
            ...(isSecret ? { secret: true } : { value: value ?? one.value ?? '' }),
          };
        }),
      );
    },
    removeVariable: id => {
      changeVariables(list => list.filter(one => one.id !== id));
      if (secrets.isSet(id)) {
        secrets.setSecret(id, '');
      }
    },
    setSecret: secrets.setSecret,
    isSet: secrets.isSet,
    suggestions,
    suggest: () => {
      /* nothing is asked before there is an address to ask */
      const isReady = protocol.fields.every(field => !field.needed || field.suggests || !!request?.[field.key]);
      if (isReady) {
        void writing.current.then(suggest);
      }
    },
    below: room.below ?? true,
    togglePlace: () => {
      keepRoom({ below: !(room.below ?? true) });
    },
    sized: {
      ...(room.list ? { '--nc-list': `${room.list}px` } : {}),
      ...(room.wide ? { '--nc-wide': `${room.wide}px` } : {}),
      ...(room.high ? { '--nc-high': `${room.high}px` } : {}),
    },
    resizeList: event => {
      resized(event, 'list', keepRoom);
    },
    resizeAnswer: event => {
      resized(event, 'answer', keepRoom);
    },
  };
}

/** What a person types in a field, which is theirs until they leave it: a page that is drawn again meanwhile, as when an
    answer arrives, leaves it as it is. */
export function useTyped(
  value: string,
  commit: (value: string) => void,
): {
  value: string;
  onInput: (event: { currentTarget: { value: string } }) => void;
  onChange: (event: { currentTarget: { value: string } }) => void;
} {
  const [typed, setTyped] = useState<string | undefined>();
  /* what was typed is let go once the value is another; not as the field first shows, where a person can have typed
     before this runs */
  const shown = useRef(value);
  useEffect(() => {
    if (shown.current !== value) {
      shown.current = value;
      setTyped(undefined);
    }
  }, [value]);
  return {
    value: typed ?? value,
    onInput: (event: { currentTarget: { value: string } }) => {
      setTyped(event.currentTarget.value);
    },
    onChange: (event: { currentTarget: { value: string } }) => {
      if (event.currentTarget.value !== value) {
        commit(event.currentTarget.value);
      }
    },
  };
}
/** What a person writes to say over a connection, which is empty again once it was said. */
export function useMessage(say: (message: string, as: MessageForm) => void): {
  message: string;
  setMessage: Dispatch<StateUpdater<string>>;
  as: MessageForm;
  setAs: Dispatch<StateUpdater<MessageForm>>;
  send: () => void;
} {
  const [message, setMessage] = useState('');
  const [as, setAs] = useState<MessageForm>('text');
  return {
    message,
    setMessage,
    as,
    setAs,
    send: () => {
      if (message) {
        say(message, as);
        setMessage('');
      }
    },
  };
}

/** The fields of a request that are neither empty nor what holds anyway, on a tab: what its tab counts. */
export const countOn = (protocol: Protocol, request: NetRequest, tab: string): number =>
  tab === CHECKS
    ? (request.checks?.length ?? 0)
    : protocol.fields
        .filter(field => field.tab === tab && (field.form === 'pairs' || field.form === 'messages'))
        .reduce((sum, field) => sum + ((valueOf(field, request) as unknown[] | undefined)?.length ?? 0), 0);

/** A JSON text laid out; the text itself where it is none. */
export function laidOut(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}
/* the pieces of a JSON text, each with what it is; a long text is shown in one colour, so that it shows at once */
const PIECE = /("(?:[^"\\]|\\.)*")(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g;
const MOST_COLOURED = 200_000;
/** The pieces a text is coloured in, where it is JSON. */
export function pieces(text: string): Array<{ readonly text: string; readonly is?: 'key' | 'str' | 'num' | 'kw' }> {
  if (text.length > MOST_COLOURED || !/^\s*[[{]/.test(text)) {
    return [{ text }];
  }
  const found: Array<{ text: string; is?: 'key' | 'str' | 'num' | 'kw' }> = [];
  let at = 0;
  for (const piece of text.matchAll(PIECE)) {
    if (piece.index > at) {
      found.push({ text: text.slice(at, piece.index) });
    }
    if (piece[1]) {
      found.push({ text: piece[1], is: piece[2] ? 'key' : 'str' });
      if (piece[2]) {
        found.push({ text: piece[2] });
      }
    } else {
      found.push({ text: piece[0], is: /^[tfn]/.test(piece[0]) ? 'kw' : 'num' });
    }
    at = piece.index + piece[0].length;
  }
  found.push({ text: text.slice(at) });
  return found;
}

/** The tool of a protocol, drawn with the page of its template (page.tsx), which hands it in. */
export const viewWith =
  (Page: (props: ClientShown) => VNode) =>
  (protocol: Protocol): Tool =>
    toolBy(host =>
      host.shell.editor<NetDocument>({
        View: given => h(Page, { ...given, protocol }) as VNode,
        sheet: () => null,
        empty: emptyDocument,
        onto: 'the requests',
      }),
    );

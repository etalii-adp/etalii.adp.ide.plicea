/* What a network client does: sending, talking, checking and keeping what it was answered. */
import {
  ANSWER_TABS,
  CHECKS,
  type ClientPage,
  type ClientShown,
  type Look,
  NOTES,
  ROOM,
  type Room,
  VARIABLES,
  lookOf,
  plain,
  resized,
  useAnswers,
  useTalk,
  worded,
} from './page';
import { type NetDocument, type NetRequest, type Rule, emptyDocument } from '../document';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { rulesOf, useSecrets, useSuggestions } from './rules-of';
import { newShortGuid } from '../../../../../core/platform/ids';
import { addRequest, copyRequest, moveRequest, setField } from '../format/edits';
import { COMPARISONS, tabsOf } from '../format/protocol';
import type { MenuEntry } from '../../../../../core/client/portal/tool/kit';
import { nonEmpty, nth } from '../../../../../core/platform/present';

/** Works out what the page draws of a document of a network client. */
export function useClient(shown: ClientShown): ClientPage {
  const { host, item, locked, protocol } = shown;
  const doc = plain<NetDocument>(shown.doc ?? emptyDocument());
  const [find, setFind] = useState('');
  const look = (host.shell.looked(lookOf(item)) as Look | undefined) ?? {};
  const room = (host.shell.looked(ROOM) as Room | undefined) ?? {};
  const kept = (more: Look): void => {
    host.shell.look(lookOf(item), { ...(host.shell.looked(lookOf(item)) ?? {}), ...more });
    host.shell.redraw({ view: true });
  };
  const keepRoom = (more: Room): void => {
    host.shell.look(ROOM, { ...(host.shell.looked(ROOM) ?? {}), ...more });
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
    tab: tabs.includes(look.tab ?? '') ? (look.tab ?? '') : nth(tabs, 0),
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
      const of = nth(protocol.measures, 0);
      setRules(now => [...now, { id: newShortGuid(), of, is: nth(COMPARISONS[of], 0), value: '' }]);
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
            name: nonEmpty(name?.trim()) ?? one.name,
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

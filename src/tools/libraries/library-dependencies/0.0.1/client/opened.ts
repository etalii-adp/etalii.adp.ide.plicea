/* What the diagram of the dependencies shows and what a person does on it, worked out before it is drawn: opened.tsx holds
   only what is drawn. The source is read by the service of the tool, on the computer it is on, when a person presses
   Refresh and the first time the diagram is opened, and what was read is kept in the file of the diagram; everywhere
   else the diagram shows what that file holds. Which level is looked at, and what of the program, is a person's own. */
import { h, type VNode } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  draw,
  drag,
  type Item,
  type KeyScope,
  type MenuEntry,
  type PropGroup,
  type PropSheet,
  type Tool,
  type ToolHost,
} from '../../../../../core/client/common/tool/kit';
import { keptFileOf } from '../../../../../core/platform/kept-file';
import type { Analysis } from '../analysis';
import {
  cardsOf,
  composed,
  compositionsOf,
  conditionsSaid,
  examined,
  problemSaid,
  rowOf,
  type Card,
  type Compositions,
  type Pick,
  type Problem,
  type RowState,
} from '../composition';
import { KEEPS, readAgain, readDependencies, writeDependencies, type DependenciesDocument, type Level } from '../kept';
import type { DependenciesLanguage } from '../language';
import { laidOut, placedIn, shown, type Laid, type Line, type PlacedCard } from '../layout';

/* how a person looks at the diagram of an item, kept in the browser */
interface Look {
  readonly level: Level;
  readonly pick: Pick;
  /* whether what is not used shows, faded */
  readonly idle: boolean;
}
const LOOK: Look = { level: 'both', pick: {}, idle: true };
/* how many compositions the Properties list: of a program with more, those with a problem */
const LISTED = 24;

/** Where the file of the diagram is: the level whose folder it is in, and its name there; and what the paths of the source
    begin with, from the root folder of the project. */
export function keptBeside(host: ToolHost, item: Item): { owner: Item; name: string; folder: string } {
  let root = item;
  while (root.parent) {
    root = root.parent;
  }
  const path = root === item ? '' : host.hierarchy.addressOf(root, item);
  const stored = host.hierarchy.kind(item.kind).stored;
  const cut = path.lastIndexOf('/');
  const above = cut < 0 ? '' : path.slice(0, cut);
  if (item.children) {
    /* a kind that is the files of its folder is addressed by the first of them */
    return { owner: item, name: KEEPS, folder: Array.isArray(stored) ? above : path };
  }
  return { owner: item.parent ?? item, name: keptFileOf(path.slice(cut + 1), KEEPS), folder: above };
}

/* what is drawn of the program as a person chose to see it */
interface Showing {
  readonly used: ReadonlySet<string>;
  readonly rows: ReadonlyMap<string, RowState>;
  readonly active: ReadonlySet<string>;
  /* the rows and cards with a problem in what is looked at */
  readonly wrong: ReadonlyMap<string, readonly Problem[]>;
}
function showingOf(
  analysis: Analysis,
  cards: ReadonlyMap<string, Card>,
  compositions: Compositions,
  laid: Laid,
  pick: Pick,
): Showing {
  const used = new Set<string>();
  const rows = new Map<string, RowState>();
  const linked = new Set<string>();
  for (const one of compositionsOf(analysis.switches, pick)) {
    const { used: theirs, links, rows: states } = composed(analysis, cards, one);
    theirs.forEach(id => used.add(id));
    states.forEach((state, row) => {
      if (rows.get(row) !== 'missing') {
        rows.set(row, state);
      }
    });
    for (const link of links) {
      linked.add(`${rowOf(link.from, link.row)}>${link.to}`);
      linked.add(`${link.from}>${link.to}`);
    }
  }
  const active = new Set(
    laid.lines
      .filter(line =>
        line.cards.some(to =>
          laid.level === 'interfaces'
            ? laid.cards.get(line.from)?.stands.some(from => linked.has(`${from}>${to}`))
            : linked.has(`${rowOf(line.from, line.row)}>${to}`),
        ),
      )
      .map(line => line.id),
  );
  const wrong = new Map<string, Problem[]>();
  for (const problem of compositions.problems) {
    if (
      !problem.card ||
      problem.severity === 'info' ||
      (problem.at && !problem.at.some(at => fits(compositions.all[at].pick, pick)))
    ) {
      continue;
    }
    const at = problem.row === undefined ? problem.card : rowOf(problem.card, problem.row);
    wrong.set(at, [...(wrong.get(at) ?? []), problem]);
    if (at !== problem.card) {
      wrong.set(problem.card, [...(wrong.get(problem.card) ?? []), problem]);
    }
  }
  return { used, rows, active, wrong };
}
/* whether a composition is one of those a choice leaves open */
const fits = (one: Pick, pick: Pick): boolean =>
  Object.entries(pick).every(([id, value]) => one[id] === undefined || one[id] === value);

/* Does something that draws the page around the diagram once the diagram itself is drawn: an effect can run while it is
   drawn again, and what is drawn within that would be drawn twice. Answers how to leave it. */
function soon(does: () => void): () => void {
  let wanted = true;
  queueMicrotask(() => {
    if (wanted) {
      does();
    }
  });
  return () => {
    wanted = false;
  };
}

/** What the diagram shows, and what is done on it. */
export interface DependenciesView {
  readonly language: DependenciesLanguage;
  readonly item: Item;
  readonly level: Level;
  readonly look: (change: Partial<Look>) => void;
  /* none until something was read */
  readonly analysis: Analysis | undefined;
  readonly laid: Laid | undefined;
  readonly showing: Showing | undefined;
  readonly pick: Pick;
  readonly idle: boolean;
  /* whether there is anything to choose: a switch, or something that what is looked at does not use */
  readonly optional: boolean;
  /* what is chosen of the switches, in words; nothing where all of them are open */
  readonly chosen: string;
  /* raises the options under their button, or closes them again; what is drawn asks for the view as it is by then */
  readonly raise: (button: HTMLElement, what: (now: () => DependenciesView) => VNode) => void;
  readonly reading: boolean;
  readonly refresh: () => void;
  /* what is said where there is no diagram */
  readonly says: string | undefined;
  readonly note: string;
  readonly selected: string | undefined;
  readonly select: (id: string | undefined) => void;
  readonly open: (id: string) => void;
  readonly startOn: (unit: string) => (event: PointerEvent) => void;
  readonly menu: (event: MouseEvent) => void;
  readonly legend: boolean;
  readonly setLegend: (open: boolean) => void;
  readonly plane: { current: HTMLDivElement | null };
  readonly keys: KeyScope;
}

/** The view of the dependencies of an item, for as long as it shows. */
export function useDependencies({
  item,
  host,
  language,
}: {
  item: Item;
  host: ToolHost;
  language: DependenciesLanguage;
}): DependenciesView {
  const [, tick] = useState(0);
  const [reading, setReading] = useState(false);
  const [refused, refuse] = useState<string>();
  const [selected, setSelected] = useState<string>();
  const [legend, setLegend] = useState(false);
  /* what was just read or moved and is on its way to the file, shown meanwhile, and all there is where nothing of this
     project can be changed */
  const [ahead, setAhead] = useState<DependenciesDocument>();
  const plane = useRef<HTMLDivElement | null>(null);
  const sheet = useRef<PropSheet | null>(null);
  const asked = useRef(false);
  const latest = useRef<DependenciesView | undefined>(undefined);

  const name = `dependencies:${language.id}:${item.id}`;
  const look: Look = { ...LOOK, ...(host.shell.looked(name) as Partial<Look> | undefined) };
  const change = (to: Partial<Look>): void => {
    host.shell.look(name, { ...look, ...to });
    tick(n => n + 1);
  };

  /* at once, as what was asked for may be there before an effect runs */
  useLayoutEffect(
    () =>
      host.hierarchy.onArrive(() => {
        tick(n => n + 1);
      }),
    [item.id],
  );
  const at = keptBeside(host, item);
  const file = host.hierarchy.file(at.owner, at.name, true);
  const there = file && !file.notText ? file : undefined;
  const text = there?.text;
  const kept = useMemo(() => (text === undefined ? undefined : readDependencies(text).document), [text]);
  /* a file of another language's diagram is none of this one's: both are kept under the one name */
  const own = kept && (!kept.language || kept.language === language.id) ? kept : undefined;
  const document = ahead ?? (own?.read ? own : undefined);
  const { analysis, cards, compositions } = useMemo(() => {
    if (!document) {
      return {};
    }
    const found = cardsOf(document);
    return {
      analysis: document,
      cards: found,
      compositions: examined(document, found, language.lives),
    };
  }, [document]);
  /* a choice of a switch the program no longer has counts for nothing */
  const pick: Pick = Object.fromEntries(
    Object.entries(look.pick).filter(([id, value]) =>
      analysis?.switches.some(one => one.id === id && one.values.some(each => each.id === value)),
    ),
  );
  const picked = JSON.stringify(pick);
  /* the choice whose cards alone show, where a person leaves out what is not used and there is any: they lie closer
     together then, so what is moved among them is kept apart from the picture with everything */
  const only = useMemo(() => {
    if (look.idle || !analysis || !cards) {
      return undefined;
    }
    const used = new Set(
      compositionsOf(analysis.switches, pick).flatMap(one => [...composed(analysis, cards, one).used]),
    );
    return [...cards.keys()].every(id => used.has(id)) ? undefined : pick;
  }, [analysis, look.idle, picked]);
  const laid = useMemo(
    () => (document ? laidOut(document, look.level, document.places, only) : undefined),
    [document, look.level, only],
  );
  const showing = useMemo(
    () => (analysis && cards && laid ? showingOf(analysis, cards, compositions, laid, pick) : undefined),
    [analysis, laid, picked],
  );

  const locked = host.hierarchy.lockedWhy(item);
  const save = async (to: DependenciesDocument): Promise<void> => {
    setAhead(to);
    if (locked) {
      return;
    }
    try {
      const written = writeDependencies(to);
      if (there) {
        await host.hierarchy.saveFile(at.owner, at.name, written, there.version);
      } else {
        await host.hierarchy.addFile(item, at.name, new TextEncoder().encode(written));
      }
    } catch (error) {
      host.hierarchy.refused(error);
    }
  };
  /* the file has what was ahead of it, or is another by now: it is what shows again */
  useEffect(() => {
    if (!locked) {
      setAhead(undefined);
    }
  }, [text]);

  const refresh = async (): Promise<void> => {
    if (reading) {
      return;
    }
    asked.current = true;
    setReading(true);
    refuse(undefined);
    try {
      const read = await host.service.call<Analysis>(item, 'analyse', {}, language.tool);
      const was = document ?? readDependencies('').document;
      const now = readAgain(
        was,
        language.id,
        read,
        new Date().toISOString().slice(0, 10),
        one => new Set(cardsOf(one).keys()),
      );
      if (now !== was) {
        await save(now);
      }
    } catch (error) {
      const words = (error instanceof Error ? error.message : String(error)).replace(/\.?$/, '.');
      if (document) {
        host.problems.failed(item, `The dependencies could not be read again: ${words}`);
      } else {
        refuse(words);
      }
    } finally {
      setReading(false);
    }
  };
  /* the first time there is nothing to show yet, so it is read at once */
  useEffect(() => {
    if (file && !document && !asked.current && (!kept?.language || kept.language === language.id)) {
      void refresh();
    }
  }, [file, document]);

  /* what is worth knowing and no fault shows in the Problems while the diagram does; the faults are found by the
     checks of the service (checks.ts) */
  useEffect(
    () =>
      soon(() => {
        host.problems.report(
          item,
          analysis && compositions
            ? compositions.problems.flatMap(one => {
                const { card } = one;
                return one.severity === 'info'
                  ? [
                      {
                        severity: one.severity,
                        message: problemSaid(one, analysis, compositions),
                        ...(card
                          ? {
                              select: () => {
                                select(card);
                              },
                            }
                          : {}),
                      },
                    ]
                  : [];
              })
            : [],
          language.tool,
        );
      }),
    [analysis],
  );
  useEffect(
    () => () => {
      host.problems.report(item, [], language.tool);
    },
    [],
  );

  const openAt = (path: string | undefined, line: number | undefined): void => {
    if (path) {
      void host.shell.openText(joined(at.folder, path), { line: Math.max(1, line ?? 1) });
    }
  };
  const open = (id: string): void => {
    const type = cards?.get(id)?.type;
    openAt(type?.file, type?.line);
  };

  /* the Properties: of the card that is selected, or else of the program */
  const sheetNow = (id: string | undefined): PropSheet | null => {
    if (!analysis || !cards || !compositions || !showing) {
      return null;
    }
    const card = id === undefined ? undefined : cards.get(id);
    return card
      ? cardSheet(card, { analysis, cards, compositions, showing, language, pick, openAt })
      : programSheet({
          item,
          analysis,
          compositions,
          language,
          pick,
          choose: to => {
            change({ pick: to });
          },
        });
  };
  const select = (id: string | undefined): void => {
    setSelected(id);
  };
  useEffect(
    () =>
      soon(() => {
        host.properties.uninspect(sheet.current);
        sheet.current = sheetNow(selected);
        if (sheet.current) {
          /* nobody clicked for the sheet of the program itself, so it opens no window */
          host.properties.inspect(sheet.current, () => (sheet.current = sheetNow(selected)), selected !== undefined);
        }
      }),
    [selected, showing],
  );
  useEffect(
    () => () => {
      host.properties.uninspect(sheet.current);
    },
    [],
  );

  const startOn =
    (unit: string) =>
    (event: PointerEvent): void => {
      if (!document || !laid) {
        return;
      }
      const spot = laid.frames.find(one => one.id === unit) ?? laid.cards.get(unit);
      drag(event, (dx, dy) => {
        if (spot) {
          const places = document.places.filter(one => one.card !== unit || !placedIn(one, look.level, only));
          const to = {
            level: look.level,
            card: unit,
            x: Math.round(spot.x + dx),
            y: Math.round(spot.y + dy),
            ...(only ? { used: only } : {}),
          };
          void save({ ...document, places: [...places, to] });
        }
      });
    };
  const movedHere = document?.places.some(one => placedIn(one, look.level, only));

  const levels: ReadonlyArray<[Level, string]> = levelsOf(language);
  const menu = (event: MouseEvent): void => {
    const id = (event.target as Element).closest('[data-card]')?.getAttribute('data-card') ?? undefined;
    const card = id === undefined ? undefined : cards?.get(id);
    if (card) {
      select(card.id);
    }
    const entries: MenuEntry[] = [
      !!card?.type?.file && {
        label: `Open ${card.label}`,
        icon: 'code',
        action: () => {
          open(card.id);
        },
      },
      !!card?.registrations[0]?.file && {
        label: 'Open Registration',
        icon: 'code',
        action: () => {
          openAt(card.registrations[0].file, card.registrations[0].line);
        },
      },
      card && '-',
      {
        label: 'Refresh',
        icon: 'reload',
        action: () => void refresh(),
      },
      movedHere &&
        document && {
          label: 'Arrange Automatically',
          icon: 'flow',
          action: () =>
            void save({ ...document, places: document.places.filter(one => !placedIn(one, look.level, only)) }),
        },
      '-',
      ...levels.map(([level, label]) => ({
        label,
        checked: look.level === level,
        action: () => {
          change({ level });
        },
      })),
      '-',
      {
        label: 'Legend',
        checked: legend,
        action: () => {
          setLegend(!legend);
        },
      },
    ];
    host.shell.menu(entries, event.clientX, event.clientY);
  };

  const count = [...(showing?.used ?? [])].length;
  const view: DependenciesView = {
    language,
    item,
    level: look.level,
    look: change,
    analysis,
    laid,
    showing,
    pick,
    idle: look.idle,
    chosen: analysis ? pickSaid(analysis, pick) : '',
    raise: (button, what) => {
      const was = button.classList.contains('open');
      host.shell.closePopup();
      if (!was) {
        const { left, bottom } = button.getBoundingClientRect();
        host.shell.popup(() => what(() => latest.current ?? view), left, bottom + 3);
        button.classList.add('open');
      }
    },
    optional:
      !!analysis?.switches.length || (!!cards && !!showing && [...cards.keys()].some(id => !showing.used.has(id))),
    reading,
    refresh: () => void refresh(),
    says: document
      ? cards?.size
        ? undefined
        : `No ${language.name} program is put together here: nothing is registered for injection, and no ${language.type.one.toLowerCase()} is made with others. Add the tool to the folder or the file where the program begins.`
      : kept?.language && kept.language !== language.id
        ? 'The diagram of another language is kept for this item. Remove that tool, or add this one to the folder below that holds its own source.'
        : reading
          ? `Reading the ${language.name} source.`
          : refused,
    note: analysis
      ? `${count} of ${cards?.size ?? 0} ${(cards?.size === 1 ? language.type.one : language.type.many).toLowerCase()} used, read on ${analysis === document ? document.read : ''}`
      : '',
    selected,
    select,
    open,
    startOn,
    menu,
    legend,
    setLegend,
    plane,
    keys: {
      keys: event => {
        if (event.key === 'Escape' && selected !== undefined) {
          select(undefined);
          return true;
        }
        return false;
      },
    },
  };
  latest.current = view;
  return view;
}
/** What is chosen once a switch is set to a value, or left open. */
export function withChoice(pick: Pick, id: string, value: string | undefined): Pick {
  const { [id]: _, ...others } = pick;
  return value === undefined ? others : { ...others, [id]: value };
}
const joined = (folder: string, path: string): string => {
  const parts = folder ? folder.split('/') : [];
  for (const one of path.split('/')) {
    if (one === '..') {
      parts.pop();
    } else if (one !== '.') {
      parts.push(one);
    }
  }
  return parts.join('/');
};

/** The levels as their buttons name them. */
export const levelsOf = (language: DependenciesLanguage): ReadonlyArray<[Level, string]> => [
  ['interfaces', language.service.many],
  ['both', 'Both'],
  ['classes', language.type.many],
];
/** The class of a line: how it gets in, whether it is part of what is looked at, and what it is lit up for. */
export function lineLook(line: Line, view: DependenciesView): string {
  const { laid, showing, selected } = view;
  const from = laid?.cards.get(line.from);
  const by = view.level === 'interfaces' ? 'constructor' : (from?.card.takes[line.row]?.by ?? 'constructor');
  const lit =
    selected !== undefined &&
    (from?.stands.includes(selected) || line.cards.includes(selected) || line.to === selected);
  return [
    'dp-line',
    `by-${by}`,
    showing?.active.has(line.id) ? '' : 'off',
    view.level !== 'interfaces' && showing?.wrong.has(rowOf(line.from, line.row)) ? 'wrong' : '',
    lit ? 'on' : '',
  ]
    .filter(Boolean)
    .join(' ');
}
export const isUsed = (placed: PlacedCard, showing: Showing): boolean => placed.stands.some(id => showing.used.has(id));

/* ---- the Properties ---------------------------------------------------------------------------------------------- */

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
const pickSaid = (analysis: Analysis, pick: Pick): string =>
  analysis.switches
    .filter(one => pick[one.id] !== undefined)
    .map(one => {
      const value = one.values.find(each => each.id === pick[one.id])?.label ?? '';
      return `${one.label}: ${/^(yes|no|other)$/i.test(value) ? value.toLowerCase() : value}`;
    })
    .join(', ');

function programSheet({
  item,
  analysis,
  compositions,
  language,
  pick,
  choose,
}: {
  item: Item;
  analysis: Analysis;
  compositions: Compositions;
  language: DependenciesLanguage;
  pick: Pick;
  choose: (pick: Pick) => void;
}): PropSheet {
  const { all, problems } = compositions;
  const faults = (at: number): number =>
    problems.filter(one => one.severity !== 'info' && (!one.at || one.at.includes(at))).length;
  const rows = all.map((one, at) => ({ one, at, wrong: faults(at) }));
  const listed = rows.length > LISTED ? rows.filter(row => row.wrong).slice(0, LISTED) : rows;
  const compositionsGroup: PropGroup | false = analysis.switches.length > 0 && [
    rows.length > LISTED
      ? `Compositions with a problem (${listed.length} of ${rows.length})`
      : `Compositions (${rows.length})`,
    [
      ...listed.map(({ one, wrong }): PropGroup[1][number] => [
        pickSaid(analysis, one.pick),
        {
          action: wrong ? `Show, ${wrong} ${wrong === 1 ? 'problem' : 'problems'}` : 'Show',
          icon: JSON.stringify(one.pick) === JSON.stringify(sortedPick(analysis, pick)) ? 'check' : 'flow',
          run: () => {
            choose(one.pick);
          },
        },
      ]),
      ...(Object.keys(pick).length
        ? [
            [
              'All of them',
              {
                action: 'Show together',
                icon: 'flow',
                run: () => {
                  choose({});
                },
              },
            ] satisfies PropGroup[1][number],
          ]
        : []),
    ],
  ];
  return {
    icon: 'flow',
    title: item.name,
    subtitle: `${language.name} dependencies`,
    groups: [
      [
        'Program',
        [
          ['Begins with', analysis.roots.map(one => shown(one.type)).join(', ') || 'Not known'],
          ['Registered', String(analysis.registrations.length)],
          ...(analysis.files === undefined ? [] : ([['Files read', String(analysis.files)]] as PropGroup[1])),
        ],
      ],
      analysis.switches.length > 0 && [
        'Chosen by the program',
        analysis.switches.map((one): PropGroup[1][number] => [
          one.label,
          `${one.code ?? ''}${one.file ? `\n${one.file}, line ${one.line ?? 1}` : ''}`,
        ]),
      ],
      compositionsGroup,
    ],
  };
}
/* a choice with its switches in the order of the program, as the compositions have them */
const sortedPick = (analysis: Analysis, pick: Pick): Pick =>
  Object.fromEntries(analysis.switches.flatMap(one => (pick[one.id] === undefined ? [] : [[one.id, pick[one.id]]])));

function cardSheet(
  card: Card,
  {
    analysis,
    cards,
    compositions,
    showing,
    language,
    pick,
    openAt,
  }: {
    analysis: Analysis;
    cards: ReadonlyMap<string, Card>;
    compositions: Compositions;
    showing: Showing;
    language: DependenciesLanguage;
    pick: Pick;
    openAt: (path: string | undefined, line: number | undefined) => void;
  },
): PropSheet {
  const usedAt = compositions.all.flatMap((one, at) => (one.used.has(card.id) ? [at] : []));
  const askers = new Set(
    compositions.all.flatMap(one =>
      one.links.filter(link => link.to === card.id).map(link => cards.get(link.from)?.label ?? ''),
    ),
  );
  const opens = (label: string, path: string | undefined, line: number | undefined): PropGroup[1] =>
    path
      ? [
          [
            'Source',
            {
              action: label,
              icon: 'code',
              run: () => {
                openAt(path, line);
              },
            },
          ],
        ]
      : [];
  const links = compositionsOf(analysis.switches, pick).flatMap(one => composed(analysis, cards, one).links);
  return {
    icon: 'cube',
    title: card.label,
    subtitle: capital(card.form === 'unknown' ? language.type.one : card.form),
    groups: [
      [
        `${language.name} ${language.type.one.toLowerCase()}`,
        [
          [
            language.service.many,
            card.caps.map(cap => cap.label + (cap.key === undefined ? '' : ` ("${cap.key}")`)).join(', ') || 'None',
          ],
          ['Lifetime', card.life ? language.lives[card.life] : 'Made by the program'],
          [
            'Used',
            !usedAt.length
              ? 'Never'
              : usedAt.length === compositions.all.length
                ? 'Always'
                : capital(conditionsSaid(analysis.switches, compositions.all, usedAt)),
          ],
          [
            'Asked for by',
            card.root === undefined || askers.size
              ? [...askers].join(', ') || 'Nothing'
              : card.root || 'The program begins with it',
          ],
          ...(card.type?.file ? ([['File', `${card.type.file}, line ${card.type.line ?? 1}`]] as PropGroup[1]) : []),
          ...opens(`Open ${language.name} file`, card.type?.file, card.type?.line),
        ],
      ],
      card.takes.length > 0 && [
        'Takes',
        card.takes.map((take, row): PropGroup[1][number] => {
          const to = [
            ...new Set(
              links
                .filter(link => link.from === card.id && link.row === row)
                .map(link => cards.get(link.to)?.label ?? ''),
            ),
          ];
          const state = showing.rows.get(rowOf(card.id, row));
          const answer = to.length
            ? to.join(take.many ? ', ' : ' or ')
            : {
                missing: 'Nothing is registered for it',
                given: 'The framework',
                value: 'A value',
                unread: 'Not known from the code',
                answered: '',
              }[state ?? 'unread'];
          return [
            take.name,
            `${shown(take.type, take.many)}, by ${(take.by === 'asked' || take.by === 'made' ? { asked: 'asking for it', made: 'making it' }[take.by] : language.ways[take.by ?? 'constructor']).toLowerCase()}\n${answer}`,
            state === 'missing',
          ];
        }),
      ],
      ...card.registrations.map((one, at): PropGroup => [
        card.registrations.length > 1 ? `Registration ${at + 1}` : one.how === 'made' ? 'Made' : 'Registration',
        [
          ...(one.code ? ([['Code', one.code]] as PropGroup[1]) : []),
          ...(one.file ? ([['File', `${one.file}, line ${one.line ?? 1}`]] as PropGroup[1]) : []),
          ...opens(one.how === 'made' ? 'Open where it is made' : 'Open registration', one.file, one.line),
        ],
      ]),
    ],
  };
}

/* ---- the tool ---------------------------------------------------------------------------------------------------- */

export interface Drawn {
  readonly Dependencies: (props: { item: Item; host: ToolHost; language: DependenciesLanguage }) => VNode;
}
export const toolWith =
  (language: DependenciesLanguage, { Dependencies }: Drawn): Tool =>
  (area, item, host) => {
    draw(area, h(Dependencies, { key: item.id, item, host, language }));
  };

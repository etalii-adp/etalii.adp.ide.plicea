/* The properties of a program: its choices, its levels and what it shows. */
import { KEEPS, type Level } from '../kept';
import { type Card, type Pick, type RowState, composed, compositionsOf, rowOf } from '../composition';
import type {
  HeldNotes,
  Item,
  KeyScope,
  PropGroup,
  PropSheet,
  ToolHost,
} from '../../../../../core/client/portal/tool/kit';
import { keptFileOf } from '../../../../../core/platform/kept-file';
import type { Compositions, Problem } from '../composition/examined';
import type { Analysis } from '../analysis';
import { type Laid, shown } from '../arranging/layout';
import type { DependenciesLanguage } from '../language';
import type { VNode } from 'preact';
import { nth } from '../../../../../core/platform/present';

/* how a person looks at the diagram of an item, kept in the browser */
export interface Look {
  readonly level: Level;
  readonly pick: Pick;
  /* whether what is not used shows, faded */
  readonly idle: boolean;
}
export const LOOK: Look = { level: 'both', pick: {}, idle: true };
/* how many compositions the Properties list: of a program with more, those with a problem */
const LISTED = 24;

/* An address of a project that has a folder of its own begins with that folder, and a file is opened by its path from
   there: what the root is addressed by is taken off. */
const withoutRoot = (root: string, address: string): string =>
  root && address.startsWith(`${root}/`) ? address.slice(root.length + 1) : address;

/** Where the file of the diagram is: the level whose folder it is in, and its name there; and what the paths of the source
    begin with, from the root folder of the project. */
export function keptBeside(host: ToolHost, item: Item): { owner: Item; name: string; folder: string } {
  let root = item;
  while (root.parent) {
    root = root.parent;
  }
  const path =
    root === item ? '' : withoutRoot(host.hierarchy.addressOf(root, root), host.hierarchy.addressOf(root, item));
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
export interface Showing {
  readonly used: ReadonlySet<string>;
  readonly rows: ReadonlyMap<string, RowState>;
  readonly active: ReadonlySet<string>;
  /* the rows and cards with a problem in what is looked at */
  readonly wrong: ReadonlyMap<string, readonly Problem[]>;
}
/* What a view shows, by what it remembers. */
export function showingOf(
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
      (problem.at && !problem.at.some(at => fits(nth(compositions.all, at).pick, pick)))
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
export function soon(does: () => void): () => void {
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
  /* what its surface is of, and the notes on it */
  readonly surface: string;
  readonly held: HeldNotes;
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
export const joined = (folder: string, path: string): string => {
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
export const pickSaid = (analysis: Analysis, pick: Pick): string =>
  analysis.switches
    .filter(one => pick[one.id] !== undefined)
    .map(one => {
      const value = one.values.find(each => each.id === pick[one.id])?.label ?? '';
      return `${one.label}: ${/^(yes|no|other)$/i.test(value) ? value.toLowerCase() : value}`;
    })
    .join(', ');

/* The properties of a program. */
export function programSheet({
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
  Object.fromEntries(
    analysis.switches.flatMap(({ id }) => {
      const value = pick[id];
      return value === undefined ? [] : [[id, value]];
    }),
  );

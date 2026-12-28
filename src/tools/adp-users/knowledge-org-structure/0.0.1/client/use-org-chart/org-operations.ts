/* What a person does with the units of an organization structure, by its menus. */
import type { OrgDocument, UnitKind } from '../../document';
import { KEYS, type MenuEntry } from '../../../../../../core/client/portal/tool/kit';
import { namesIn } from '../../../../../../core/platform/fields';
import {
  LINE_TYPES,
  LINE_TYPE_NAMES,
  SORTS,
  TYPES,
  UNIT_TYPES,
  addBelow,
  addBeside,
  addUnit,
  childrenOf,
  moveAmong,
  moveUnder,
  parentOf,
  placesFor,
  removeElements,
  removeUnit,
  typeOf,
  under,
  whyNotAmong,
  whyNotUnder,
} from '../operations';
import { foldAll, toggleFold, turnLine } from '../folds-lines-and-findings';
import { nth } from '../../../../../../core/platform/present';
import { type OrgShown, lineEntries } from '../drawn-org-chart';
import type { OrgState } from './org-state';

/** What the other parts of the page take from here. */
export interface OrgOperationsParts {
  readonly actions: (element: string) => MenuEntry[];
  readonly run: (operation: (doc: OrgDocument) => string, typing?: boolean) => void;
  readonly everything: () => MenuEntry[];
}

/* what it is handed */
interface OrgOperationsPartsGiven extends Pick<OrgShown, 'locked' | 'change' | 'picked' | 'doc' | 'host' | 'item'> {
  readonly together: OrgShown['together'];
}

/** What a person does with the units of an organization structure, by its menus. */
export function makeOrgOperations(
  { locked, change, together, picked, doc, host, item }: OrgOperationsPartsGiven,
  { no, selecting, rename }: OrgState,
): OrgOperationsParts {
  /* changes the document and marks what the change answers; typing starts in what it added */
  const run = (operation: (doc: OrgDocument) => string, typing = false): void => {
    if (locked) {
      return;
    }
    let next = '';
    void change(
      doc => void (next = operation(doc)),
      () => next,
      typing,
    );
  };
  /* the entry Collaborate, where the page offers it */
  const offered = (): MenuEntry[] => {
    const entry = together?.offer();
    return entry ? ['-', entry] : [];
  };
  /* a submenu of every type of unit, each adding one as made says */
  const typesMenu = (made: (type: UnitKind) => (doc: OrgDocument) => string): MenuEntry[] =>
    namesIn(SORTS).flatMap((sort, i) => [
      ...(i ? ['-' as const] : []),
      ...UNIT_TYPES.filter(type => TYPES[type].sort === sort).map(type => ({
        label: TYPES[type].label,
        icon: TYPES[type].icon,
        action: () => {
          run(made(type), true);
        },
      })),
    ]);
  /* what can be done on the chart beside its units */
  const everything = (): MenuEntry[] => [
    { label: 'Add at the Top', icon: 'plus', disabled: no, submenu: typesMenu(type => d => addUnit(d, type)) },
    '-',
    {
      label: 'Expand All',
      disabled: no,
      action: () => {
        run(d => {
          foldAll(d, false);
          return picked;
        });
      },
    },
    {
      label: 'Collapse All',
      disabled: no,
      action: () => {
        run(d => {
          foldAll(d, true);
          return '';
        });
      },
    },
    ...offered(),
  ];
  /* what can be done to a unit or a line, for its context menu; to several that are selected, Delete */
  const actions = (element: string): MenuEntry[] => {
    if (!doc) {
      return [];
    }
    const [what, place] = element.split('.');
    const at = Number(place);
    if (selecting.ids.length > 1 && selecting.on(element)) {
      const all = selecting.ids;
      return [
        {
          label: `Delete ${all.length} Selected`,
          shortcut: KEYS.remove,
          icon: 'trash',
          disabled: no,
          action: () => {
            run(d => removeElements(d, all));
          },
        },
        ...offered(),
      ];
    }
    if (what === 'l') {
      const line = doc.lines[at];
      if (!line) {
        return [];
      }
      return [
        {
          label: 'Relabel',
          shortcut: KEYS.rename,
          disabled: no,
          action: () => {
            rename(element);
          },
        },
        {
          label: 'Type',
          disabled: no,
          submenu: LINE_TYPE_NAMES.map(type => ({
            label: LINE_TYPES[type].label,
            checked: line.type === type,
            action: () => {
              run(d => {
                nth(d.lines, at).type = type;
                return element;
              });
            },
          })),
        },
        {
          label: 'Turn Round',
          icon: 'relation',
          disabled: no,
          action: () => {
            run(d => turnLine(d, at));
          },
        },
        '-',
        {
          label: 'Delete',
          shortcut: KEYS.remove,
          icon: 'trash',
          disabled: no,
          action: () => {
            run(d => removeElements(d, [element]));
          },
        },
        ...offered(),
      ];
    }
    const unit = doc.units[at];
    if (!unit) {
      return [];
    }
    const type = typeOf(unit.type);
    const below = under(doc, at).length;
    const kids = childrenOf(doc, at).length;
    const parent = parentOf(doc, at);
    return [
      {
        label: 'Rename',
        shortcut: KEYS.rename,
        disabled: no,
        action: () => {
          rename(element);
        },
      },
      /* linked with an item of another document (ide-links), by its id */
      host.links.entry(item, unit.id, no),
      '-',
      {
        label: `Add ${TYPES[TYPES[type].below].label} Under It`,
        shortcut: KEYS.addChild,
        icon: 'plus',
        disabled: no,
        action: () => {
          run(d => addBelow(d, at), true);
        },
      },
      { label: 'Add Under It', disabled: no, submenu: typesMenu(to => d => addBelow(d, at, to)) },
      {
        label: `Add ${TYPES[type].label} Beside It`,
        shortcut: KEYS.addSibling,
        disabled: no,
        action: () => {
          run(d => addBeside(d, at), true);
        },
      },
      {
        label: 'Type',
        disabled: no,
        submenu: UNIT_TYPES.map(one => ({
          label: TYPES[one].label,
          icon: TYPES[one].icon,
          checked: type === one,
          action: () => {
            run(d => {
              nth(d.units, at).type = one;
              return element;
            });
          },
        })),
      },
      !!kids && {
        label: unit.folded ? 'Expand' : 'Collapse',
        shortcut: KEYS.fold,
        disabled: no,
        action: () => {
          run(d => toggleFold(d, at));
        },
      },
      '-',
      {
        label: 'Move Left',
        shortcut: KEYS.moveLeft,
        disabled: no ?? whyNotAmong(doc, at, -1),
        action: () => {
          run(d => moveAmong(d, at, -1));
        },
      },
      {
        label: 'Move Right',
        shortcut: KEYS.moveRight,
        disabled: no ?? whyNotAmong(doc, at, 1),
        action: () => {
          run(d => moveAmong(d, at, 1));
        },
      },
      {
        label: 'Move Under',
        disabled: no,
        submenu: [
          {
            label: 'Nothing: to the Top',
            icon: 'up',
            disabled: parent < 0 ? 'It is at the top.' : null,
            action: () => {
              run(d => moveUnder(d, at, undefined));
            },
          },
          '-',
          ...placesFor(doc, at).map(one => ({
            label: nth(doc.units, one.at).name || '(no name)',
            depth: one.depth,
            checked: one.at === parent,
            disabled: whyNotUnder(doc, at, one.at),
            action: () => {
              run(d => moveUnder(d, at, one.at));
            },
          })),
        ],
      },
      ...lineEntries(doc, at, no, run),
      '-',
      {
        label: 'Delete',
        sub: below ? `With the ${below === 1 ? 'unit' : `${below} units`} under it` : undefined,
        shortcut: KEYS.remove,
        icon: 'trash',
        disabled: no,
        action: () => {
          run(d => removeElements(d, [element]));
        },
      },
      !!kids && {
        label: 'Delete Only This Unit',
        sub: 'What is under it goes to the unit above it',
        disabled: no,
        action: () => {
          run(d => {
            removeUnit(d, at, true);
            return '';
          });
        },
      },
      ...offered(),
    ];
  };
  return { actions, run, everything };
}

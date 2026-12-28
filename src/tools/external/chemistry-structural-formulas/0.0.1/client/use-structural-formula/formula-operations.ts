/* What a person does with a structural formula, by its menus and its keys. */
import {
  KEYS,
  type KeyScope,
  type MenuEntry,
  SELECT,
  middleOf,
  pickedOf,
  wayOfKey,
} from '../../../../../../core/client/portal/tool/kit';
import { followElements, targetNow } from '../follow';
import {
  atomsOfKeys,
  cleanUp,
  flipParts,
  hideHydrogens,
  removeParts,
  rotateParts,
  showHydrogens,
} from '../../format/edit';
import { WAYS, elementOfKey } from '../toolbox';
import { nonEmpty, perhaps, present } from '../../../../../../core/platform/present';
import { keyedOn, usedOn } from '../operations';
import { smilesOf } from '../../format/smiles';
import type { Structure } from '../../format/model';
import type { Point } from '../../format/layout';
import { type DrawnMolecule, fromPlane } from '../structure/geometry';
import type { FormulaShown } from '../opened';
import type { Read } from '../shared';
import type { FormulaState } from './formula-state';
import type { FormulaGesturesParts } from './formula-gestures';
import { moleculeKey, partsOf } from '../../format/edit/parts';

/** What the other parts of the page take from here. */
export interface FormulaOperationsParts {
  readonly framed: DrawnMolecule[];
  readonly keys: KeyScope;
  readonly menu: (event: MouseEvent) => void;
  readonly pointed: (event: PointerEvent) => void;
  readonly away: () => void;
  readonly looked: () => void;
  readonly unfollow: (event: PointerEvent) => void;
  readonly boxOf: (key: string) => { x: number; y: number; width: number; height: number } | undefined;
}

/* what it is handed */
interface FormulaOperationsPartsGiven extends Pick<FormulaShown, 'locked' | 'groups' | 'host' | 'item' | 'pick'> {
  readonly doc: NonNullable<FormulaShown['doc']>;
  readonly choose: FormulaShown['choose'];
  readonly together: FormulaShown['together'];
  readonly read: Read;
}

/** What a person does with a structural formula, by its menus and its keys. */
export function makeFormulaOperations(
  { doc, locked, groups, choose, host, item, pick, together, read }: FormulaOperationsPartsGiven,
  { selecting, hovered, shared, plane }: FormulaState,
  { run, chosen, no, offered, drawn, surfaceOf, pointOf }: FormulaGesturesParts,
): FormulaOperationsParts {
  /* the keys: over an atom or a bond they work on it; else a way by its key, and Escape selects nothing */
  /* the keys (keys.ts): those of the menu of what is selected, and besides them a letter or a bond's sign typed over
     an atom or a bond, a way by its key, Escape and the arrows of what is selected */
  const keys: KeyScope = {
    commands: () => (selecting.ids.length ? actions(selecting.ids) : []),
    keys: event => {
      const control = event.ctrlKey || event.metaKey || event.altKey;
      const on = hovered.current && followElements(hovered.current.of, doc).at(hovered.current.key);
      if (on && !control && !locked && event.key.length === 1) {
        const parts = partsOf(on);
        const element = parts?.what === 'atom' ? elementOfKey(event.key) : undefined;
        const known = nonEmpty(element) ?? /^[123+=-]$/.test(event.key);
        if (parts && parts.what !== 'molecule' && known) {
          const target = parts.what === 'atom' ? { atom: on } : { bond: on };
          run((structure, named) => keyedOn(structure, event.key, targetNow(target, named), element));
          return true;
        }
      }
      const to = locked ? undefined : wayOfKey(event, [...WAYS, ...groups]);
      if (to) {
        choose?.(to);
        return true;
      }
      if (event.key === 'Escape' && chosen.what !== 'select') {
        choose?.(SELECT);
        return true;
      }
      return selecting.key(event);
    },
  };
  /* copies the SMILES of what is selected, of the molecule it is in, for another program */
  const copySmiles = (keys: readonly string[]): void => {
    const found = atomsOfKeys(read.structure, keys);
    const molecules = [...new Set(found.map(one => one.molecule))];
    const text = molecules
      .map(molecule => {
        const only = new Set(found.filter(one => one.molecule === molecule).map(one => one.atom.id));
        return smilesOf(molecule, only.size === molecule.atoms.length ? undefined : only);
      })
      .join('.');
    void perhaps(navigator.clipboard)
      ?.writeText(text)
      .then(
        () => {
          host.shell.toast(`Copied ${text}`);
        },
        () => {
          host.problems.failed(item, 'The SMILES could not be copied to the clipboard.');
        },
      );
  };
  /* what can be done to what is selected, for its context menu */
  const actions = (keys: readonly string[]): MenuEntry[] => {
    const first = present(keys[0], 'keys[0]');
    const molecules = [...new Set(keys.map(one => partsOf(one)?.molecule).filter((one): one is string => !!one))];
    const single = keys.length === 1 ? partsOf(first) : undefined;
    const linkKey = single?.what === 'molecule' ? single.molecule : single?.id;
    /* an action that works on the parts and leaves them picked */
    type Work<More extends unknown[]> = (structure: Structure, keys: readonly string[], ...more: More) => void;
    const doing =
      <More extends unknown[]>(work: Work<More>, ...more: More) =>
      () => {
        run((structure, named) => {
          work(structure, named.all(keys), ...more);
        }, pickedOf(keys));
      };
    return [
      ...(single?.what === 'atom' || single?.what === 'bond'
        ? [
            {
              label: 'Select Molecule',
              icon: 'select-all',
              action: () => {
                pick(moleculeKey(single.molecule));
              },
            },
          ]
        : []),
      ...(linkKey ? [host.links.entry(item, single?.what === 'molecule' ? linkKey : first, no)] : []),
      '-',
      {
        label: 'Clean Up',
        icon: 'check',
        disabled: no,
        action: () => {
          run((structure, named) => {
            for (const key of named.all(molecules.map(moleculeKey))) {
              cleanUp(structure, present(partsOf(key), 'the molecule').molecule);
            }
          }, pickedOf(keys));
        },
      },
      {
        label: 'Flip',
        icon: 'polarity',
        disabled: no,
        submenu: [
          {
            label: 'Left to Right',
            icon: 'right',
            action: doing(flipParts, true),
          },
          {
            label: 'Top to Bottom',
            icon: 'down',
            action: doing(flipParts, false),
          },
        ],
      },
      {
        label: 'Turn',
        icon: 'reload',
        disabled: no,
        submenu: [15, 30, 60, 90, 180, -15, -30, -60, -90].map(degrees => ({
          label: degrees > 0 ? `${degrees}° Left` : `${-degrees}° Right`,
          action: doing(rotateParts, degrees),
        })),
      },
      {
        label: 'Draw Hydrogens',
        icon: 'unfold',
        disabled: no,
        action: () => {
          run((structure, named) => void showHydrogens(structure, named.all(keys)), pickedOf(keys));
        },
      },
      {
        label: 'Fold In Hydrogens',
        icon: 'fold',
        disabled: no,
        action: doing(hideHydrogens),
      },
      '-',
      {
        label: 'Copy as SMILES',
        icon: 'copy',
        action: () => {
          copySmiles(keys);
        },
      },
      '-',
      {
        label: keys.length > 1 ? `Delete ${keys.length} Selected` : 'Delete',
        shortcut: KEYS.remove,
        icon: 'trash',
        disabled: no,
        action: () => {
          run((structure, named) => {
            removeParts(structure, named.all(keys));
          }, '');
        },
      },
      ...offered(),
    ];
  };
  /* what can be done on the plane beside its molecules */
  const everything = (at?: Point): MenuEntry[] => [
    {
      label: 'Clean Up All',
      icon: 'check',
      disabled: no ?? (read.structure.molecules.length ? null : 'There is nothing to clean up.'),
      action: () => {
        run(structure => {
          for (const molecule of structure.molecules) {
            cleanUp(structure, molecule.id);
          }
        });
      },
    },
    {
      label: 'Select All',
      disabled: read.structure.molecules.length ? null : 'There is nothing to select.',
      action: () => {
        pick(pickedOf(drawn.molecules.map(one => one.key)));
      },
    },
    ...(at
      ? [
          '-' as const,
          {
            label: 'Add Carbon Here',
            icon: 'plus',
            disabled: no,
            action: () => {
              run(structure => usedOn(structure, { what: 'atom', element: 'C' }, { at }));
            },
          },
          {
            label: 'Add Benzene Here',
            icon: 'plus',
            disabled: no,
            action: () => {
              run(structure => usedOn(structure, { what: 'ring', size: 6, aromatic: true }, { at }));
            },
          },
        ]
      : []),
    ...offered(),
  ];
  /* the context menu of the surface: of what was right-clicked, with what is selected, and otherwise of the plane */
  const menu = (event: MouseEvent): void => {
    const on = (event.target as Element).closest('[data-el]')?.getAttribute('data-el') ?? undefined;
    if (on && !selecting.on(on)) {
      pick(on);
    }
    const keys = on ? (selecting.on(on) ? selecting.ids : [on]) : [];
    const at = surfaceOf() ? fromPlane(drawn, pointOf(event)) : undefined;
    host.shell.menu(keys.length ? actions(keys) : everything(at), event.clientX, event.clientY);
  };
  /* the pointer of this page, told to the others while the formula is shared */
  const pointed = (event: PointerEvent): void => {
    if (shared) {
      together?.report({ pointer: pointOf(event) });
    }
  };
  const away = (): void => {
    if (shared) {
      together?.report({ pointer: null });
    }
  };
  const looked = (): void => {
    if (!shared) {
      return;
    }
    requestAnimationFrame(() => {
      const surface = plane.current?.closest<HTMLElement>('.surf');
      const view = surface && middleOf(surface);
      if (view) {
        together?.report({ view });
      }
    });
  };
  /* a page that moves its surface itself follows no one */
  const unfollow = (event: PointerEvent): void => {
    if (shared?.following && !(event.target as Element).closest('.co-row')) {
      together?.follow(null);
    }
  };
  /* the box of what another selected, where it shows */
  const boxOf = (key: string): { x: number; y: number; width: number; height: number } | undefined => {
    const atom = drawn.atomAt.get(key);
    if (atom) {
      return { x: atom.x - 12, y: atom.y - 12, width: 24, height: 24 };
    }
    const bond = drawn.bonds.find(one => one.key === key);
    if (bond) {
      return {
        x: Math.min(bond.hit.x1, bond.hit.x2) - 6,
        y: Math.min(bond.hit.y1, bond.hit.y2) - 6,
        width: Math.abs(bond.hit.x2 - bond.hit.x1) + 12,
        height: Math.abs(bond.hit.y2 - bond.hit.y1) + 12,
      };
    }
    return drawn.molecules.find(one => one.key === key)?.box;
  };
  /* the molecules that are selected as a whole, framed */
  const framed = drawn.molecules.filter(one => selecting.on(one.key));
  return { framed, keys, menu, pointed, away, looked, unfollow, boxOf };
}

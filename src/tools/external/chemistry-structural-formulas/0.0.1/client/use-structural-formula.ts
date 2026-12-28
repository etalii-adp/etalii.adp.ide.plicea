/* What the canvas of a structural formula does: drawing atoms and bonds, choosing, moving and editing them. */
import {
  type Band,
  type DrawnStructuralFormula,
  type FormulaShown,
  type Moving,
  movedBy,
  swallowClick,
} from './opened';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  type DeepReadonly,
  KEYS,
  type KeyScope,
  type MenuEntry,
  SELECT,
  addsToSelection,
  follow,
  middleOf,
  onPlane,
  pickedOf,
  selectingOf,
  showMiddle,
  still,
  take,
  thingAt,
  toggled,
  useFollowed,
  useHeldSelect,
  wayOfKey,
} from '../../../../../core/client/portal/tool/kit';
import type { CmlBox } from '../document';
import { changesOf } from './structure/changes';
import { followElements, targetNow } from './follow';
import { readOf } from './shared';
import { perhaps, present, nonEmpty } from '../../../../../core/platform/present';
import { type Drawing, drawingOf, fromPlane, snapped } from './structure/geometry';
import { ERASE, WAYS, type WayOf, elementOfKey, wayOf } from './toolbox';
import type { Structure } from '../format/model';
import type { Point } from '../format/layout';
import {
  atomOfKey,
  atomsOfKeys,
  cleanUp,
  flipParts,
  hideHydrogens,
  moleculeKey,
  moleculeOfKey,
  partsOf,
  removeParts,
  rotateParts,
  showHydrogens,
} from '../format/edit';
import { drawnFrom, keyedOn, usedOn } from './operations';
import { smilesOf } from '../format/smiles';
import { formulaOf } from '../format/chemistry';

/** What StructuralFormula shows and what its events do, worked out before it is drawn. */
export function useStructuralFormula({
  host,
  item,
  doc,
  picked,
  pick,
  locked,
  change,
  way,
  choose,
  together,
  groups,
}: FormulaShown): DrawnStructuralFormula {
  /* drawn again whenever what the others are doing changed */
  const [, again] = useState(0);
  useEffect(
    () =>
      together?.watch(() => {
        again(times => times + 1);
      }),
    [item.id],
  );
  const shared = together?.presence() ?? null;
  const plane = useRef<HTMLDivElement>(null);
  const [moving, move] = useFollowed<CmlBox, Moving | null>(
    { doc, follow: followElements, first: null },
    (was, at) => was && { ...was, keys: was.keys.flatMap(key => at(key) ?? []) },
  );
  const [band, drawBand] = useState<Band | null>(null);
  /* the atom or bond the pointer is over, which the keys work on */
  const hovered = useRef<{ key: string; of: DeepReadonly<CmlBox> } | null>(null);
  const held = useHeldSelect(() => ({
    way: way ?? SELECT,
    locked,
    busy: moving !== null || band !== null,
    choose: to => choose?.(to),
  }));
  const selecting = selectingOf({ picked, pick, change, locked }, () => undefined, { held });
  const read = doc ? readOf(doc.text) : null;
  /* what is wrong is listed in the Problems while it shows; picking one there selects what it is about */
  const findings = read?.findings ?? [];
  useEffect(() => {
    host.problems.report(
      item,
      findings.map(finding => ({
        severity: finding.severity,
        message: `${finding.message} (line ${finding.line})`,
        ...(finding.element
          ? {
              select: () => {
                pick(present(finding.element, 'finding.element'));
              },
            }
          : {}),
      })),
    );
  });
  useEffect(
    () => () => {
      host.problems.report(item, []);
    },
    [item.id],
  );
  /* what this page selected, told to the others while the formula is shared */
  useEffect(() => {
    if (shared) {
      together?.report({ selection: [...selecting.ids] });
    }
  }, [!!shared, picked]);
  const followed = shared?.following?.view;
  useLayoutEffect(() => {
    const surface = plane.current?.closest<HTMLElement>('.surf');
    if (followed && surface) {
      showMiddle(surface, item.id, followed);
    }
  }, [followed?.x, followed?.y]);
  if (!doc || !read) {
    return { stop: 0 as const };
  }

  const problems = new Map<string, string>();
  for (const finding of findings) {
    if (finding.element && !problems.has(finding.element)) {
      problems.set(finding.element, finding.message);
    }
  }
  const base = drawingOf(read.structure, problems);
  /* while atoms are dragged they are drawn where the pointer has them, in the frame of the plane as it was */
  const drawn: Drawing = moving
    ? {
        ...drawingOf(movedBy(read.structure, moving.keys, moving.dx / base.scale, -moving.dy / base.scale), problems),
        width: base.width,
        height: base.height,
        left: base.left,
        top: base.top,
      }
    : base;
  const chosen: WayOf = (!locked && wayOf(way)) || { what: 'select' };
  const no = locked ? 'The structural formula cannot be changed.' : null;

  const run = changesOf({ change, host, item, locked, picked });
  const surfaceOf = (): HTMLElement | null => plane.current;
  const pointOf = (event: { clientX: number; clientY: number }): Point =>
    onPlane(present(surfaceOf(), 'surfaceOf()'), { x: event.clientX, y: event.clientY });

  /* A press on an atom or a bond: with Select (or nothing to change) it selects and drags what is selected; with
     Erase it takes it away; with any other way a click uses the way on it, and from an atom a drag draws a bond. */
  const press =
    (key: string) =>
    (event: PointerEvent): void => {
      if (event.button || !surfaceOf()) {
        return;
      }
      take(event);
      const holder = event.currentTarget as HTMLElement;
      const ids = selecting.ids;
      if (addsToSelection(event)) {
        pick(pickedOf(toggled(ids, key)));
        return;
      }
      const isAtom = partsOf(key)?.what === 'atom';
      if (chosen.what === 'select' || chosen.what === 'erase' || !isAtom) {
        const among = ids.includes(key);
        const keys = among ? ids : [key];
        let went: [number, number] | null = null;
        const zoom = Number(holder.closest<HTMLElement>('[data-zoom]')?.dataset.zoom) || 1;
        follow(event, holder, {
          move: (dx, dy) => {
            if (locked || chosen.what !== 'select') {
              return;
            }
            if (!went && still(dx, dy)) {
              return;
            }
            went = [dx / zoom, dy / zoom];
            move({ keys, dx: went[0], dy: went[1] });
          },
          up: () => {
            move(null);
            held.ended();
            if (went) {
              swallowClick();
              const [dx, dy] = went;
              run((structure, named) => {
                for (const { atom } of atomsOfKeys(structure, named.all(keys))) {
                  atom.x += dx / base.scale;
                  atom.y -= dy / base.scale;
                }
              }, pickedOf(keys));
              return;
            }
            if (chosen.what === 'select' || locked) {
              if (ids.length !== 1 || !among) {
                pick(key);
              }
              return;
            }
            run((structure, named) =>
              usedOn(structure, chosen, targetNow(isAtom ? { atom: key } : { bond: key }, named)),
            );
          },
          cancel: () => {
            move(null);
          },
        });
        return;
      }
      const from = drawn.atomAt.get(key);
      if (!from) {
        return;
      }
      let target: { atom: string } | { at: Point } | null = null;
      follow(event, holder, {
        move: (dx, dy, now) => {
          if (!target && still(dx, dy)) {
            return;
          }
          const over = thingAt(present(surfaceOf(), 'surfaceOf()'), now.clientX, now.clientY, 'data-atom');
          const other = over && over !== key ? drawn.atomAt.get(over) : undefined;
          const to = other ? { x: other.x, y: other.y } : snapped(from, pointOf(now));
          target = other ? { atom: other.key } : { at: fromPlane(drawn, to) };
          drawBand({ from, to });
        },
        up: () => {
          drawBand(null);
          held.ended();
          const was = target;
          if (was) {
            swallowClick();
            run((structure, named) =>
              drawnFrom(structure, chosen, named.one(key), 'atom' in was ? { atom: named.one(was.atom) } : was),
            );
            return;
          }
          run((structure, named) => usedOn(structure, chosen, { atom: named.one(key) }));
        },
        cancel: () => {
          drawBand(null);
        },
      });
    };
  /* a double click on an atom or a bond selects its molecule */
  const whole = (key: string): void => {
    const parts = partsOf(key);
    if (parts && chosen.what === 'select') {
      pick(moleculeKey(parts.molecule));
    }
  };
  /* A click on the empty plane uses the way there. The press is taken from the surface, which would drag the plane
     along and keep the pointer, so the click is heard where the pointer is let go, if it hardly moved. */
  const clicked = (event: PointerEvent): void => {
    if (event.button !== 0 || locked || chosen.what === 'select' || chosen.what === 'erase') {
      return;
    }
    if ((event.target as Element).closest('[data-el]')) {
      return;
    }
    const surface = surfaceOf();
    if (!surface) {
      return;
    }
    take(event);
    let moved = false;
    follow(event, surface, {
      move: (dx, dy) => {
        if (!still(dx, dy)) {
          moved = true;
        }
      },
      up: up => {
        if (moved) {
          return;
        }
        const at = fromPlane(drawn, pointOf(up));
        run(structure => usedOn(structure, chosen, { at }));
      },
    });
  };
  const over = (key: string | null): void => {
    hovered.current = key === null ? null : { key, of: doc };
  };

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

  /* the entry Collaborate, where the page offers it */
  const offered = (): MenuEntry[] => {
    const entry = together?.offer();
    return entry ? ['-', entry] : [];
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
  return {
    stop: 1 as const,
    drawn,
    empty: !read.structure.molecules.length,
    selecting,
    band,
    moving: !!moving,
    relating: chosen.what !== 'select',
    erasing: chosen.what === ERASE,
    framed,
    shared,
    others: shared?.others ?? [],
    held,
    plane,
    press,
    whole,
    clicked,
    over,
    keys,
    menu,
    pointed,
    away,
    looked,
    unfollow,
    boxOf,
    follow: (id: string | null) => together?.follow(id),
    summary:
      drawn.molecules.length === 1 ? formulaOf(present(drawn.molecules[0], 'drawn.molecules[0]').molecule) : undefined,
    atomOf: (key: string) => atomOfKey(read.structure, key),
    moleculeOf: (key: string) => moleculeOfKey(read.structure, key),
  };
}

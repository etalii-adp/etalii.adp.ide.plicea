/* Designer: a structural formula in the Chemical Markup Language (Peter, 2026-12-18). Its molecules show as skeletal
   formulas on a plane (opened.tsx, drawn from geometry.ts), worked on as in the structure editors chemists use
   (XDrawChem, JChemPaint, Molsketch, JME, ChemDraw, MarvinSketch, ChemDoodle, ChemSketch, BIOVIA Draw):

   - the Toolbox's entries are ways to work (toolbox.ts): an element, a bond, a ring, a group, a molecule or a charge is
     used with a click on an atom, on a bond or on the empty plane, and an element or a bond is drawn by a drag from an
     atom, to another atom or to an empty place, in steps of 30 degrees (operations.ts); double-clicking an entry adds it
     to what is selected, else beside what there is;
   - with Select, a click selects, Shift or Ctrl adds, a frame selects what it touches, a double click selects a whole
     molecule, and a drag moves what is selected; with Erase a click takes an atom or a bond away;
   - over an atom or a bond the keys work on it at once, as in ChemDraw: a letter sets an element, 1, 2 or 3 a bond, +
     and - a charge;
   - the Properties change what is selected (properties.ts), a right click opens its menu (Clean Up, flips, the hydrogens,
     Copy as SMILES, Link, Collaborate), and what is wrong is listed in the Problems and ringed in red.

   Every change is made in the text of the file by splices (format/write.ts), as one step of Undo, so the file is read
   by any other program of CML as it was, and two people who share it change it together as text (spec 102). */
import type { DrawnMolecule } from './geometry';
import type { Collaborator, HeldSelect } from '../../../../../core/client/common/tool/kit';
import type { RefObject } from 'preact';
import type { Molecule, Atom } from '../format/model';
import { h, type VNode } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  addsToSelection,
  follow,
  idsOf,
  middleOf,
  onPlane,
  pickedOf,
  SELECT,
  selectingOf,
  showMiddle,
  still,
  take,
  thingAt,
  toggled,
  toolBy,
  useHeldSelect,
  wayOfKey,
  type Doing,
  type MenuEntry,
  type Presence,
  type Shown,
  type Tool,
  type ToolboxGroup,
  KEYS,
  type KeyScope,
} from '../../../../../core/client/common/tool/kit';
import type { CmlBox } from '../document';
import { newEmptyFile } from '../disk/starter';
import {
  atomKey,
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
import { smilesOf } from '../format/smiles';
import { formulaOf } from '../format/chemistry';
import type { Structure } from '../format/model';
import type { Point } from '../format/layout';
import { drawingOf, fromPlane, snapped, type Drawing } from './geometry';
import { drawnFrom, keyedOn, usedOn, type Target } from './operations';
import { edited, readOf, saidOf } from './shared';
import { severalOf, sheetOf } from './properties';
import { elementOfKey, ERASE, WAYS, wayOf, type WayOf } from './toolbox';
import { perhaps, present } from '../../../../../core/platform/present';

/* what a structural formula asks of a collaboration, for the document it shows (spec 102) */
export interface Together {
  offer: () => MenuEntry | null;
  presence: () => Presence | null;
  watch: (changed: () => void) => () => void;
  report: (what: Doing) => void;
  follow: (id: string | null) => void;
}

/* the props the template is drawn with */
export type FormulaShown = Shown<CmlBox> & { together?: Together; groups: readonly ToolboxGroup[] };

/* the tool, drawn with the components of its template (opened.tsx), which hands them in with the Toolbox's groups, whose
   entries it draws */
export const viewWith = ({
  StructuralFormula,
  toolboxGroups,
}: {
  StructuralFormula: (props: FormulaShown) => VNode;
  toolboxGroups: () => readonly ToolboxGroup[];
}): Tool =>
  toolBy(host => {
    const groups = toolboxGroups();
    return host.shell.editor<CmlBox>({
      text: true,
      View: given =>
        h(StructuralFormula, {
          ...given,
          groups,
          together: {
            offer: () => host.collaboration.offer(given.item),
            presence: () => host.collaboration.presence(given.item),
            watch: changed => host.collaboration.watch(given.item, changed),
            report: what => {
              host.collaboration.report(given.item, what);
            },
            follow: id => {
              host.collaboration.follow(given.item, id);
            },
          },
        }) as VNode,
      empty: () => ({ text: newEmptyFile() }),
      onto: 'the structural formula',
      ways: WAYS,
      offers: groups,
      search: 'Search atoms, rings, groups and molecules',
      /* An entry that is double-clicked or dropped: dropped on the plane it goes there, else onto the atom or bond that
         is selected alone, else beside what there is. */
      add: (box, { entry, at, picked, item }) => {
        const way = wayOf(entry);
        if (!way) {
          return picked;
        }
        try {
          const done = edited(box.text, structure => {
            const target = targetOf(structure, picked, at);
            return usedOn(structure, way, target) ?? usedOn(structure, way, besideAll(structure));
          });
          box.text = done.text;
          return done.made ?? picked;
        } catch (error) {
          host.problems.failed(item, saidOf(error));
          return picked;
        }
      },
      selection: {
        all: doc =>
          readOf(doc.text).structure.molecules.flatMap(molecule =>
            molecule.atoms.map(atom => atomKey(molecule.id, atom.id)),
          ),
        remove: (box, elements) => {
          box.text = edited(box.text, structure => {
            removeParts(structure, elements);
          }).text;
        },
        several: severalOf,
      },
      sheet: sheetOf,
    });
  });

/* where an entry of the Toolbox is added: where it was dropped, else on what is selected alone, else beside all */
function targetOf(structure: Structure, picked: string, at: Point | undefined): Target {
  if (at) {
    return { at: fromPlane(drawingOf(structure), at) };
  }
  const ids = idsOf(picked);
  const one = ids.length === 1 ? partsOf(present(ids[0], 'ids[0]')) : undefined;
  if (one?.what === 'atom') {
    return { atom: present(ids[0], 'ids[0]') };
  }
  if (one?.what === 'bond') {
    return { bond: present(ids[0], 'ids[0]') };
  }
  return besideAll(structure);
}
/* a place to the right of every atom, at the height of the first */
function besideAll(structure: Structure): { at: Point } {
  const atoms = structure.molecules.flatMap(one => one.atoms);
  if (!atoms.length) {
    return { at: { x: 0, y: 0 } };
  }
  return { at: { x: Math.max(...atoms.map(atom => atom.x)) + 4, y: present(atoms[0], 'atoms[0]').y } };
}

/* a structure with some atoms moved by a distance of CML, drawn while they are dragged */
function movedBy(structure: Structure, keys: readonly string[], dx: number, dy: number): Structure {
  const moving = new Set(atomsOfKeys(structure, keys).map(one => one.atom));
  return {
    molecules: structure.molecules.map(molecule => ({
      ...molecule,
      atoms: molecule.atoms.map(atom => (moving.has(atom) ? { ...atom, x: atom.x + dx, y: atom.y + dy } : atom)),
    })),
  };
}

/* the click that follows letting go after a drag is not one on what is under the pointer */
function swallowClick(): void {
  const swallow = (event: Event): void => {
    event.stopPropagation();
    event.preventDefault();
  };
  addEventListener('click', swallow, { capture: true, once: true });
  setTimeout(() => {
    removeEventListener('click', swallow, true);
  }, 0);
}

/* what is being dragged: atoms moved by so far on the plane, or a bond drawn from an atom to a point */
interface Moving {
  keys: readonly string[];
  dx: number;
  dy: number;
}
interface Band {
  from: Point;
  to: Point;
}

/* what StructuralFormula is drawn with (useStructuralFormula) */
export type DrawnStructuralFormula =
  | {
      stop: 0;
    }
  | {
      stop: 1;
      drawn: Drawing;
      empty: boolean;
      selecting: {
        ids: readonly string[];
        on: (element: string) => boolean;
        press: (element: string) => (event: PointerEvent) => void;
        band: (elements: readonly string[], adds: boolean) => void;
        key: (event: KeyboardEvent) => boolean;
      };
      band: Band | null;
      moving: boolean;
      relating: boolean;
      erasing: boolean;
      framed: DrawnMolecule[];
      shared: Presence | null;
      others: readonly Collaborator[];
      held: HeldSelect;
      plane: RefObject<HTMLDivElement | null>;
      press: (key: string) => (event: PointerEvent) => void;
      whole: (key: string) => void;
      clicked: (event: PointerEvent) => void;
      over: (key: string | null) => void;
      keys: KeyScope;
      menu: (event: MouseEvent) => void;
      pointed: (event: PointerEvent) => void;
      away: () => void;
      looked: () => void;
      unfollow: (event: PointerEvent) => void;
      boxOf: (key: string) => { x: number; y: number; width: number; height: number } | undefined;
      follow: (id: string | null) => void;
      summary: string | undefined;
      atomOf: (key: string) => { molecule: Molecule; atom: Atom } | undefined;
      moleculeOf: (key: string) => Molecule | undefined;
    };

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
  const [moving, move] = useState<Moving | null>(null);
  const [band, drawBand] = useState<Band | null>(null);
  /* the atom or bond the pointer is over, which the keys work on */
  const hovered = useRef<string | null>(null);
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

  /* changes the formula by an operation on its structure, as one step of Undo; what it answers is selected */
  const run = (operation: (structure: Structure) => unknown, keep?: string): void => {
    if (locked) {
      return;
    }
    let made: unknown;
    void change(
      box => {
        const done = edited(box.text, operation);
        made = done.made;
        box.text = done.text;
      },
      () => (typeof made === 'string' ? made : (keep ?? picked)),
    ).catch((error: unknown) => {
      host.problems.failed(item, saidOf(error));
    });
  };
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
              run(structure => {
                for (const { atom } of atomsOfKeys(structure, keys)) {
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
            run(structure => usedOn(structure, chosen, isAtom ? { atom: key } : { bond: key }));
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
            run(structure => drawnFrom(structure, chosen, key, was));
            return;
          }
          run(structure => usedOn(structure, chosen, { atom: key }));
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
    hovered.current = key;
  };

  /* the keys: over an atom or a bond they work on it; else a way by its key, and Escape selects nothing */
  /* the keys (keys.ts): those of the menu of what is selected, and besides them a letter or a bond's sign typed over
     an atom or a bond, a way by its key, Escape and the arrows of what is selected */
  const keys: KeyScope = {
    commands: () => (selecting.ids.length ? actions(selecting.ids) : []),
    keys: event => {
      const control = event.ctrlKey || event.metaKey || event.altKey;
      const on = hovered.current;
      if (on && !control && !locked && event.key.length === 1) {
        const parts = partsOf(on);
        const element = parts?.what === 'atom' ? elementOfKey(event.key) : undefined;
        const known = element || /^[123+=-]$/.test(event.key);
        if (parts && parts.what !== 'molecule' && known) {
          const target = parts.what === 'atom' ? { atom: on } : { bond: on };
          run(structure => keyedOn(structure, event.key, target, element));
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
          run(structure => {
            for (const id of molecules) {
              cleanUp(structure, id);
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
            action: () => {
              run(structure => void flipParts(structure, keys, true), pickedOf(keys));
            },
          },
          {
            label: 'Top to Bottom',
            icon: 'down',
            action: () => {
              run(structure => void flipParts(structure, keys, false), pickedOf(keys));
            },
          },
        ],
      },
      {
        label: 'Turn',
        icon: 'reload',
        disabled: no,
        submenu: [15, 30, 60, 90, 180, -15, -30, -60, -90].map(degrees => ({
          label: degrees > 0 ? `${degrees}° Left` : `${-degrees}° Right`,
          action: () => {
            run(structure => void rotateParts(structure, keys, degrees), pickedOf(keys));
          },
        })),
      },
      {
        label: 'Draw Hydrogens',
        icon: 'unfold',
        disabled: no,
        action: () => {
          run(structure => void showHydrogens(structure, keys), pickedOf(keys));
        },
      },
      {
        label: 'Fold In Hydrogens',
        icon: 'fold',
        disabled: no,
        action: () => {
          run(structure => void hideHydrogens(structure, keys), pickedOf(keys));
        },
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
          run(structure => void removeParts(structure, keys), '');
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
      disabled: no || (read.structure.molecules.length ? null : 'There is nothing to clean up.'),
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

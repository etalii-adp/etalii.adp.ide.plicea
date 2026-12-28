/* The menus of an SVG drawing: the order, the groups, the turns and the points of its shapes. */
import { type Ordering, duplicated, grouped, ordered, pasted, ungrouped } from '../../format/arrange';
import { type Edits, KEYS, type MenuEntry, SELECT, pickedOf } from '../../../../../../core/client/portal/tool/kit';
import { COPIED_OF, GROUND, GROUNDS, type Ground, titled } from '../opened';
import { type CopiedSvg, copied, without } from '../../format/elements';
import { present } from '../../../../../../core/platform/present';
import { middleOf, scaled, turned } from '../../format/matrix';
import { each, transformed } from '../../format/transform';
import { boxesOf, lineUps } from '../drawing/sheet-of';
import { type SvgDocument, isGroup, isShape } from '../../format/read';
import { pathOf, toPath } from '../../format/edit';
import { POINTS } from '../toolbox';
import { withCurve, withPointAdded } from '../../format/path-points';
import type { SvgState } from './svg-state';
import type { SvgSurfaceParts } from './svg-surface';
import type { SvgShapingParts } from './svg-shaping';

/** What the other parts of the page take from here. */
export interface SvgActionsParts {
  readonly ground: 'white' | 'dark' | 'checkered';
  readonly offered: () => MenuEntry[];
  readonly pointActions: (segment: number) => MenuEntry[];
  readonly actions: () => MenuEntry[];
  readonly parentKeys: () => string[];
}

/* what it is handed */
interface SvgActionsPartsGiven {
  readonly document: SvgDocument;
}

/** The menus of an SVG drawing: the order, the groups, the turns and the points of its shapes. */
export function makeSvgActions(
  { document }: SvgActionsPartsGiven,
  { host, item, text, choose, pick, marked, together, enter }: SvgState,
  { run, ids, no, view, into, parent, selectedBox, nodes, only, mode }: SvgSurfaceParts,
  { pathNode, takePoint, typeIn, written, changePath }: SvgShapingParts,
): SvgActionsParts {
  /* ---- the commands ---- */

  /* the commands of the Edit menu, for what is selected as it is drawn now */
  host.shell.edits.takes(() => edits());
  const order =
    (to: Ordering): (() => void) =>
    () =>
      void run((now, named) => ordered(now, named.all(ids), to));
  function edits(): Edits {
    const selected = (does: () => void): (() => void) | string => no ?? (ids.length ? does : 'Nothing is selected');
    const copy = (): void => {
      host.shell.clipboard.set({ of: COPIED_OF, from: item.id, lines: [JSON.stringify(copied(text, ids))] });
    };
    const was = host.shell.clipboard.get(COPIED_OF);
    const step = Math.max(view.width, view.height) / 40;
    const all = parentKeys();
    return {
      cut: selected(() => {
        copy();
        void run((now, named) => without(now, named.all(ids)), '');
      }),
      copy: ids.length ? copy : 'Nothing is selected',
      paste:
        no ??
        (was?.lines[0]
          ? () => {
              const copy = JSON.parse(present(was.lines[0], 'was.lines[0]')) as CopiedSvg;
              const times = (was.into === item.id ? (was.times ?? 0) : 0) + (was.from === item.id ? 1 : 0);
              void run((now, named) => pasted(now, copy, { x: step * times, y: step * times }, into(named))).then(
                () => {
                  host.shell.clipboard.set({
                    ...was,
                    into: item.id,
                    times: (was.into === item.id ? (was.times ?? 0) : 0) + 1,
                  });
                },
              );
            }
          : 'Nothing was copied from a drawing'),
      duplicate: selected(() => void run((now, named) => duplicated(now, named.all(ids), { x: step, y: step }))),
      selectAll: all.length
        ? () => {
            choose?.(SELECT);
            pick(pickedOf(all));
          }
        : 'The drawing holds nothing',
      toFront: selected(order('front')),
      forward: selected(order('forward')),
      backward: selected(order('backward')),
      toBack: selected(order('back')),
      remove: selected(() => {
        if (marked && pathNode?.key === marked.key) {
          takePoint(marked.segment);
        } else {
          void run((now, named) => without(now, named.all(ids)), '');
        }
      }),
    };
  }
  function parentKeys(): string[] {
    return parent.children.filter(one => one.drawn).map(one => one.key);
  }
  const offered = (): MenuEntry[] => {
    const entry = together?.offer();
    return entry ? ['-', entry] : [];
  };
  const flip = (across: boolean): void => {
    if (selectedBox) {
      const m = across ? scaled(-1, 1, middleOf(selectedBox)) : scaled(1, -1, middleOf(selectedBox));
      void run((now, named) => transformed(now, each(named.all(ids), m)));
    }
  };
  const turnBy = (degrees: number): void => {
    if (selectedBox) {
      const m = turned(degrees, middleOf(selectedBox));
      void run((now, named) => transformed(now, each(named.all(ids), m)));
    }
  };
  /* what can be done to what is selected, for its context menu and its keys */
  const actions = (): MenuEntry[] => {
    const same = nodes.every(node => node.parent === nodes[0]?.parent);
    const boxes = boxesOf(document, ids);
    const link = only && !only.key.startsWith('@') ? host.links.entry(item, only.key, no) : null;
    const shapes = nodes.length > 0 && nodes.every(node => isShape(node) && node.local !== 'path');
    return [
      ...(only && isGroup(only)
        ? [
            {
              label: 'Open Group',
              icon: 'unfold',
              shortcut: KEYS.open,
              action: () => {
                enter(only.key);
                pick('');
              },
            },
          ]
        : []),
      ...(only?.local === 'text'
        ? [
            {
              label: 'Edit Text',
              icon: 'text-label',
              shortcut: KEYS.rename,
              disabled: no,
              action: () => {
                typeIn(only);
              },
            },
          ]
        : []),
      ...(only && pathOf(only) && mode !== POINTS
        ? [
            {
              label: 'Edit Points',
              icon: 'line-angled',
              disabled: no,
              action: () => {
                choose?.(POINTS);
                pick(only.key);
              },
            },
          ]
        : []),
      ...(shapes
        ? [
            {
              label: 'Convert to Path',
              icon: 'line-curve',
              disabled: no,
              action: () => void run((now, named) => toPath(now, named.all(ids))),
            },
          ]
        : []),
      ...(link ? [link] : []),
      '-',
      ...host.shell.edits.entries(['cut', 'copy', 'paste', 'duplicate']),
      '-',
      ...(nodes.length > 1
        ? [
            {
              label: 'Group',
              icon: 'folder',
              disabled: no ?? (same ? null : 'Only elements that are in the same group are put together in a group.'),
              action: () => void run((now, named) => grouped(now, named.all(ids))),
            },
          ]
        : []),
      ...(only && ['g', 'a'].includes(only.local)
        ? [
            {
              label: 'Ungroup',
              icon: 'unfold',
              disabled: no,
              action: () => void run((now, named) => ungrouped(now, named.one(only.key))),
            },
          ]
        : []),
      {
        label: 'Align',
        icon: 'move',
        disabled: no,
        submenu: lineUps(boxes)
          .filter(one => nodes.length >= one.least)
          .map(one => ({ label: titled(one.label), action: () => void run(one.run) })),
      },
      {
        label: 'Flip and Turn',
        icon: 'polarity',
        disabled: no,
        submenu: [
          {
            label: 'Flip Left to Right',
            icon: 'polarity',
            action: () => {
              flip(true);
            },
          },
          {
            label: 'Flip Top to Bottom',
            icon: 'polarity',
            action: () => {
              flip(false);
            },
          },
          {
            label: 'Turn a Quarter Right',
            icon: 'redo',
            action: () => {
              turnBy(90);
            },
          },
          {
            label: 'Turn a Quarter Left',
            icon: 'undo',
            action: () => {
              turnBy(-90);
            },
          },
        ],
      },
      '-',
      ...host.shell.edits.entries(['toFront', 'forward', 'backward', 'toBack']),
      '-',
      ...host.shell.edits.entries(['remove']),
      ...offered(),
    ];
  };
  /* what can be done to a point of a path */
  const pointActions = (segment: number): MenuEntry[] => {
    const one = written?.[segment];
    return [
      ...(one && segment && one.type !== 'M'
        ? [
            {
              label: one.type === 'L' ? 'Curve to Here' : 'Straight Line to Here',
              icon: one.type === 'L' ? 'line-curve' : 'line-straight',
              disabled: no,
              action: () => {
                changePath(path => withCurve(path, segment, one.type === 'L'));
              },
            },
            {
              label: 'Add Point Before',
              icon: 'plus',
              disabled: no,
              action: () => {
                changePath(path => withPointAdded(path, segment));
              },
            },
          ]
        : []),
      {
        label: 'Delete Point',
        icon: 'trash',
        shortcut: KEYS.remove,
        disabled: no,
        action: () => {
          takePoint(segment);
        },
      },
    ];
  };
  const ground = ((): Ground => {
    const kept = host.shell.looked(GROUND);
    return GROUNDS.find(one => one === kept) ?? 'white';
  })();
  return { ground, offered, pointActions, actions, parentKeys };
}

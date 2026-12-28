/* Builds the groups of tabs, and moves a tab from one to another. */
import {
  type Destination,
  type Drop,
  type Elements,
  dragSplitter,
  dropAt,
  elementsIn,
  elementsOfGroup,
  everyGroup,
  groupGone,
  groupHas,
  held,
} from './drag-splitter';
import { present } from '../../../../../platform/present';
import {
  type Group,
  type Layout,
  activeGroupId,
  groupOf,
  groupsOf,
  isGroup,
  merged,
  newGroupId,
  replaced,
  setActiveGroupId,
  splitAt,
  without,
} from '../split-layout';
import { $, draw } from '../../../dom';
import { changes, state, toolChanged } from '../../state';
import type { Item } from '../../types';
import { isWindowTab } from '../../model/shown-items';
import { pagePortal } from '../../window/portal';
import { byId } from '../../model';
import { follow, still } from '../../../drag';

/* The shell's first group as it is before anything is drawn in it, which every other group is a copy of, and the ids
   of the document area its elements carry (#dm, #crumbs, #crumb-more, #crumb-side, #doc, #doc-over), by where they
   are among its elements: the active group's elements carry them. The row of tabs carries #tabs on the TabStrip the
   active group draws. */
let template: HTMLElement | null = null;
let named: Array<readonly [number, string]> = [];

/* the elements of a group, a copy of the shell's first one */
function elementsOf(id: string): Elements {
  const found = elementsOfGroup(id);
  if (found) {
    return found;
  }
  const root = present(template, 'template').cloneNode(true) as HTMLElement;
  const now = elementsIn(root);
  hearPresses(id, root);
  groupHas(id, now);
  return now;
}

/* puts the page's ids on the elements of a group, and takes them from every other one */
function idsOn(id: string): void {
  for (const [group, own] of everyGroup()) {
    own.root.classList.toggle('active', group === id);
    if (group !== id) {
      for (const [at] of named) {
        own.all[at]?.removeAttribute('id');
      }
    }
  }
  const own = elementsOfGroup(id);
  if (own) {
    for (const [at, name] of named) {
      if (own.all[at]) {
        own.all[at].id = name;
      }
    }
  }
}
/* Runs what draws a group that is not the active one with the page's ids on that group, so what draws into them draws
   into it, and puts them back on the active group after. */
export function withIds(id: string, run: () => void): void {
  if (id === activeGroupId()) {
    run();
    return;
  }
  idsOn(id);
  try {
    run();
  } finally {
    idsOn(activeGroupId());
  }
}
/* the element that holds the tabs of a group */
export const holderOf = (id: string): HTMLElement | undefined => elementsOfGroup(id)?.holder;
/* the groups as they show, from the left and the top, with what each holds now */
export const groups = (): Group[] => groupsOf(held());

/* that the next drawing of the document area comes from another group, so nothing tweens between the two */
let switched = false;
/* Whether the document area was switched to another layout since it was last asked, and forgets it. */
export function takeSwitched(): boolean {
  const was = switched;
  switched = false;
  return was;
}

/* Puts the groups of a layout on the page, each where the layout says, with a splitter between the parts of a split;
   a group keeps what it drew wherever it goes. */
function arrange(layout: Layout): void {
  const host = $('#editors');
  const built = build(layout);
  if (host.firstElementChild !== built || host.childElementCount !== 1) {
    host.replaceChildren(built);
  }
}
function build(part: Layout): HTMLElement {
  if (isGroup(part)) {
    const root = elementsOf(part.group).root;
    root.style.flex = '';
    return root;
  }
  const box = document.createElement('div');
  box.className = 'ed-split';
  box.dataset.side = part.split;
  const [first, second] = part.parts.map(build) as [HTMLElement, HTMLElement];
  first.style.flex = `${part.ratio} 1 0`;
  second.style.flex = `${1 - part.ratio} 1 0`;
  const bar = document.createElement('div');
  bar.className = 'ed-splitter';
  bar.title = 'Drag to give one side more room';
  bar.addEventListener('pointerdown', event => {
    dragSplitter(event, bar, box, part.id, first, second);
  });
  box.append(first, bar, second);
  return box;
}

/* Makes a layout the window's, with one of its groups the active one: the groups go where it says, the page's ids go
   to that group, and the window's tabs and document become what it holds. What the layout no longer has is gone from
   the page. */
export function apply(layout: Layout, active: string): void {
  const target = groupOf(layout, active);
  if (!target) {
    return;
  }
  for (const [id] of [...everyGroup()]) {
    if (!groupOf(layout, id)) {
      dispose(id);
    }
  }
  changes(() => {
    switched ||= active !== activeGroupId();
    setActiveGroupId(active);
    arrange(layout);
    idsOn(active);
    state.editors = layout;
    if (state.tabs !== target.tabs) {
      state.tabs = target.tabs;
    }
    if (state.document !== target.document) {
      state.document = state.selected = target.document;
      state.inspected = null;
    }
  });
  toolChanged({ view: true, sheet: true });
  state.fitCanvas?.(true);
}
/* A group that goes: what it drew is taken away as it would be from the active group, so a tool's parts beside the
   breadcrumbs go with it, and its elements leave the page. */
function dispose(id: string): void {
  const own = elementsOfGroup(id);
  if (!own) {
    return;
  }
  withIds(id, () => {
    for (const [at] of [...named].reverse()) {
      if (own.all[at]) {
        draw(own.all[at], null);
      }
    }
    draw(own.holder, null);
  });
  own.root.remove();
  groupGone(id);
}

/* makes a group the active one, where it is not already */
export function activate(id: string): void {
  if (id !== activeGroupId() && groupOf(state.editors, id)) {
    apply(held(), id);
  }
}
/* A press, a turn of the wheel or the focus in a group that is not the active one makes it the active one first, so
   what the press reaches works on the document that group shows. */
function hearPresses(id: string, root: HTMLElement): void {
  for (const kind of ['pointerdown', 'wheel', 'focusin'] as const) {
    root.addEventListener(
      kind,
      () => {
        activate(id);
      },
      { capture: true, passive: true },
    );
  }
}

/* The groups start as the window kept them: the first one is the shell's, and every other one is made. */
export function mountSplits(): void {
  const first = groupsOf(state.editors).find(one => one.group === activeGroupId()) ?? groupsOf(state.editors)[0];
  if (!first) {
    return;
  }
  const root = $('#editors .ed-group');
  template = root.cloneNode(true) as HTMLElement;
  template.classList.remove('active');
  named = [...template.querySelectorAll<HTMLElement>('*')].flatMap((one, at) =>
    one.id ? [[at, one.id] as const] : [],
  );
  for (const one of template.querySelectorAll('[id]')) {
    one.removeAttribute('id');
  }
  groupHas(first.group, elementsIn(root));
  hearPresses(first.group, root);
  arrange(state.editors);
  idsOn(activeGroupId());
  mountTabDrags();
}
/* Moves a tab from one group to another, or to a new group at a side of a group; keep leaves it in the group it was in
   as well. A group whose last tab leaves goes, and the other part of its split takes its place. */
export function moveTab(item: Item, from: string, to: Destination, keep = false): void {
  if (isWindowTab(item)) {
    keep = false;
  }
  let layout = held();
  let active: string;
  if (typeof to === 'string') {
    const target = groupOf(layout, to);
    if (!target || to === from) {
      return;
    }
    layout = replaced(layout, target, { ...target, tabs: merged(target.tabs, [item]), document: item });
    active = to;
  } else {
    const at = groupOf(layout, to.at);
    if (!at) {
      return;
    }
    const added: Group = { group: newGroupId(), tabs: [item], document: item };
    layout = splitAt(layout, at, added, to.side, to.before);
    active = added.group;
  }
  const source = groupOf(layout, from);
  if (source && !keep) {
    const left = source.tabs.filter(tab => tab !== item);
    if (!left.length) {
      layout = without(layout, source);
    } else {
      const was = source.tabs.indexOf(item);
      const document =
        source.document === item ? (left[Math.max(0, was - 1)] ?? present(left[0], 'left[0]')) : source.document;
      layout = replaced(layout, source, { ...source, tabs: left, document });
    }
  }
  apply(layout, active);
}
/* the mark of where a dragged tab goes, over the document of that group */
let marker: HTMLElement | null = null;
function showDrop(drop: Drop | null): void {
  if (!drop) {
    marker?.remove();
    marker = null;
    return;
  }
  const own = elementsOfGroup(drop.group);
  if (!own) {
    return;
  }
  marker ??= Object.assign(document.createElement('div'), { className: 'ed-drop' });
  if (marker.parentElement !== own.root) {
    own.root.append(marker);
  }
  const box = own.doc.getBoundingClientRect();
  const root = own.root.getBoundingClientRect();
  Object.assign(marker.style, {
    left: `${box.left - root.left + drop.mark.left * box.width}px`,
    top: `${box.top - root.top + drop.mark.top * box.height}px`,
    width: `${drop.mark.width * box.width}px`,
    height: `${drop.mark.height * box.height}px`,
  });
}
/* a click that ends a drag of a tab does not choose the tab as well */
let dragged = false;
function mountTabDrags(): void {
  const host = $('#editors');
  host.addEventListener('pointerdown', event => {
    if (event.button !== 0 || pagePortal().guest) {
      return;
    }
    const target = event.target instanceof Element ? event.target : null;
    const tab = target?.closest<HTMLElement>('.open-documents .tab');
    if (!tab || target?.closest('.x')) {
      return;
    }
    const group = [...everyGroup()].find(([, own]) => own.root.contains(tab))?.[0];
    const item = byId(tab.dataset.id ?? '');
    if (!group || !item) {
      return;
    }
    let moving = false;
    let drop: Drop | null = null;
    follow(event, tab, {
      move: (dx, dy, now) => {
        if (!moving && still(dx, dy)) {
          return;
        }
        moving = true;
        drop = dropAt(now.clientX, now.clientY, group, item);
        showDrop(drop);
      },
      up: () => {
        showDrop(null);
        if (!moving) {
          return;
        }
        dragged = true;
        setTimeout(() => (dragged = false));
        if (drop) {
          moveTab(item, group, drop.to);
        }
      },
      cancel: () => {
        showDrop(null);
      },
    });
  });
  host.addEventListener(
    'click',
    event => {
      if (!dragged) {
        return;
      }
      dragged = false;
      event.stopPropagation();
      event.preventDefault();
    },
    true,
  );
}

/* Docks and tool windows: every panel can be shown, hidden and moved to another dock. */
import { h } from 'preact';
import { $, $$, clamp, draw, elementOf } from '../common/dom';
import { menu } from '../common/popups';
import { Panel, Stripe, type StripeButton } from './docks.tsx';
import { defaultLayout, keep, state } from './state';
import type { DockId, PanelId } from './types';
import { capital } from '../storage/text';

/* the tool windows: title and icon */
export const PANELS: Record<PanelId, [title: string, icon: string]> = {
  explorer: ['Explorer', 'folder'],
  commit: ['Commit', 'commit'],
  properties: ['Properties', 'props'],
  toolbox: ['Toolbox', 'toolbox'],
  problems: ['Problems', 'warning'],
  agent: ['Agent', 'bot'],
  git: ['Git', 'branch'],
};
export const panelIds = Object.keys(PANELS) as PanelId[];
const docks: readonly DockId[] = ['left', 'right', 'bottom'];

/* the menu of a tool window, under its button: the dock it goes to, or out of sight */
const whereTo = (id: PanelId, button: HTMLElement): void => {
  const rect = button.getBoundingClientRect();
  menu(
    [
      { heading: 'Move ' + PANELS[id][0] + ' to' },
      ...docks.map(dock => ({
        label: capital(dock),
        checked: state.docks[id] === dock,
        action: () => move(id, dock),
      })),
      '-',
      { label: 'Hide', action: () => toggle(id) },
    ],
    rect.left - 120,
    rect.bottom + 3,
  );
};
/* the element of each tool window; it is made once, and moves from dock to dock with what was drawn in it */
export const panelElements = Object.fromEntries(
  panelIds.map(id => [
    id,
    elementOf(h(Panel, { id, title: PANELS[id][0], hide: () => toggle(id), more: button => whereTo(id, button) })),
  ]),
) as Record<PanelId, HTMLElement>;
/* where a tool window draws its content */
export const body = (id: PanelId): HTMLElement => $('.pb', panelElements[id]);

/* shows the docks that have a tool window to show, with every tool window in the dock it belongs to */
export function layout(): void {
  for (const dock of docks) {
    $('#dock-' + dock).hidden = !state.active[dock];
    $(`[data-split="${dock}"]`).hidden = !state.active[dock];
  }
  for (const id of panelIds) {
    const side = state.docks[id];
    $('#dock-' + side).append(panelElements[id]);
    panelElements[id].hidden = state.active[side] !== id;
  }
  const buttons = (dock: DockId): StripeButton[] =>
    panelIds
      .filter(i => state.docks[i] === dock)
      .map(id => ({ id, title: PANELS[id][0], icon: PANELS[id][1], on: state.active[dock] === id }));
  const toggled = (id: string): void => toggle(id as PanelId);
  draw($('#stripe-l'), h(Stripe, { docks: [buttons('left'), buttons('bottom')], toggle: toggled }));
  draw($('#stripe-r'), h(Stripe, { docks: [buttons('right')], toggle: toggled }));
  requestAnimationFrame(() => state.fitCanvas?.(true));
  keep();
}
export function toggle(id: PanelId): void {
  const dock = state.docks[id];
  state.active[dock] = state.active[dock] === id ? null : id;
  layout();
}
export function show(id: PanelId): void {
  state.active[state.docks[id]] = id;
  layout();
}
/* moves a tool window to another dock and shows it there; the dock it leaves shows another of its own */
function move(id: PanelId, dock: DockId): void {
  const before = state.docks[id];
  if (before === dock) return;
  state.docks[id] = dock;
  if (state.active[before] === id) state.active[before] = panelIds.find(i => state.docks[i] === before) || null;
  state.active[dock] = id;
  layout();
}
/* puts every tool window back where a new window has it, in docks of the size they start with */
export function resetLayout(): void {
  const [dock, act] = defaultLayout();
  state.docks = dock;
  state.active = act;
  for (const side of docks) {
    $('#dock-' + side).style.width = '';
    $('#dock-' + side).style.height = '';
  }
  layout();
}

/* puts the tool windows in their docks, and wires the splitters */
export function mountDocks(): void {
  for (const id of panelIds) $('#dock-' + state.docks[id]).append(panelElements[id]);
  $$('.split').forEach(split =>
    split.addEventListener('pointerdown', event => {
      const dock = split.dataset.split as DockId;
      const box = $('#dock-' + dock);
      const width = box.offsetWidth;
      const height = box.offsetHeight;
      const startX = event.clientX;
      const startY = event.clientY;
      split.setPointerCapture(event.pointerId);
      const resize = (event: PointerEvent) => {
        if (dock === 'left') box.style.width = clamp(width + event.clientX - startX, 180, 640) + 'px';
        if (dock === 'right') box.style.width = clamp(width - (event.clientX - startX), 200, 640) + 'px';
        if (dock === 'bottom') box.style.height = clamp(height - (event.clientY - startY), 110, 620) + 'px';
      };
      split.addEventListener('pointermove', resize);
      split.addEventListener('pointerup', () => split.removeEventListener('pointermove', resize), { once: true });
    }),
  );
}

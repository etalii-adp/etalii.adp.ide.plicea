/* While the page waits for its project, every part of the IDE shows a skeleton of what it will show (skeleton.tsx):
   the tool windows in the places this browser last had them, each with its title and gray rows in the shape of its
   content, the title bar, the tabs, the breadcrumbs, the document and the status bar. Nothing of it can be clicked. It
   is taken away in the same moment the parts are mounted, so the first thing drawn of the project replaces it and the
   page never shows an empty shell. */
import { h, type ComponentChild } from 'preact';
import { lastLayout, personal } from '../../../../storage';
import { $, $$, $maybe, draw, elementOf } from '../../dom';
import { Stripe } from './docks.tsx';
import type { StripeGroup } from './docks-shared';
import { PANELS, panelIds } from './docks';
import { defaultLayout, layoutFrom, PLACE_NAMES, PLACES, PLACES_OF } from './places';
import {
  SkeletonCrumbs,
  SkeletonDocument,
  SkeletonMenus,
  SkeletonModes,
  SkeletonPanel,
  SkeletonRight,
  SkeletonStatus,
  SkeletonTabs,
} from './skeleton.tsx';
import type { PanelId, PlaceId } from '../types';
import { namesIn } from '../../../../platform/fields';

const nothing = (): void => undefined;
/* puts a skeleton at the end of an element, where there is one */
const put = (selector: string, what: ComponentChild): void => void $maybe(selector)?.append(elementOf(what));

/* where the tool windows of this page stand while it waits: as this browser last had them, or as a new window has
   them, and with fewer of them in a narrow window, as the shell opens it */
function waitingLayout(): [Record<PanelId, PlaceId>, Record<PlaceId, PanelId | null>] {
  const kept = lastLayout.get();
  const [docked, shown] = kept ? layoutFrom(kept.docks, kept.active) : defaultLayout();
  /* one that is for the tools of a kind, as the Debug, is not known to be there yet, and comes with the project */
  const have = panelIds();
  for (const place of PLACES) {
    const id = shown[place];
    if (id && !have.includes(id)) {
      shown[place] = null;
    }
  }
  if (innerWidth < 1000) {
    for (const place of PLACES_OF.right) {
      shown[place] = null;
    }
  }
  if (innerWidth < 700) {
    for (const place of [...PLACES_OF.left, ...PLACES_OF.bottom]) {
      shown[place] = null;
    }
  }
  return [docked, shown];
}

/* how long the page stays hidden while it waits before the skeleton and its waiting splash are shown: a project that
   is there sooner draws itself without a skeleton flashing by, and one that takes longer, as one the online version
   clones first, shows the splash while it comes (Peter, 2026-12-18), instead of a page hidden until it is drawn
   (boot.ts) */
const SHOWN_AFTER_MS = 300;
let showing = 0;

/* Shows the skeleton of the IDE while a project opens, after a moment, so that a quick open shows none. */
export function showSkeleton(): void {
  const ide = $maybe('#v-ide');
  if (!ide) {
    return;
  }
  ide.classList.add('skel-wait');
  showing = window.setTimeout(() => {
    document.documentElement.classList.add('waiting');
  }, SHOWN_AFTER_MS);
  /* the skeleton shimmers, unless the person turned animation off or asks for less motion */
  const still = personal.get().anim === false || matchMedia('(prefers-reduced-motion: reduce)').matches;
  ide.classList.toggle('skel-still', still);
  ide.inert = true;
  const [docked, shown] = waitingLayout();
  for (const dock of namesIn(PLACES_OF)) {
    const [one, other] = PLACES_OF[dock];
    const [up, low] = [!!shown[one], !!shown[other]];
    $('#dock-' + dock).hidden = !up && !low;
    $(`[data-split="${dock}"]`).hidden = !up && !low;
    $(`[data-between="${dock}"]`).hidden = !(up && low);
    $('#place-' + one).hidden = !up;
    $('#place-' + other).hidden = !low;
    for (const place of [one, other]) {
      const id = shown[place];
      if (id) {
        put('#place-' + place, h(SkeletonPanel, { id, title: PANELS[id][0] }));
      }
    }
  }
  /* the stripes are what they will be: the buttons of the tool windows, by their place */
  const group = (place: PlaceId): StripeGroup => ({
    place,
    title: PLACE_NAMES[place],
    buttons: panelIds()
      .filter(id => docked[id] === place)
      .map(id => ({ id, title: PANELS[id][0], icon: PANELS[id][1], on: shown[place] === id })),
  });
  const stripe = (top: PlaceId, split: PlaceId, bottom: PlaceId): ComponentChild =>
    h(Stripe, {
      top: group(top),
      split: group(split),
      bottom: group(bottom),
      toggle: nothing,
      grab: nothing,
      more: nothing,
    });
  draw($('#stripe-l'), stripe('left-top', 'left-bottom', 'bottom-left'));
  draw($('#stripe-r'), stripe('right-top', 'right-bottom', 'bottom-right'));
  put('#menus', h(SkeletonMenus, {}));
  put('#v-ide .titlebar', h(SkeletonRight, {}));
  put('#editors .open-documents', h(SkeletonTabs, {}));
  put('#dm', h('span', { class: 'skel-part skel-inline' }, h(SkeletonModes, {})));
  put('#crumbs', h(SkeletonCrumbs, {}));
  put('#doc', h(SkeletonDocument, {}));
  put('#status', h(SkeletonStatus, {}));
}

/* takes the skeleton away; the parts are mounted and drawn right after, before the page is painted again */
export function dropSkeleton(): void {
  const ide = $maybe('#v-ide');
  if (!ide?.classList.contains('skel-wait')) {
    return;
  }
  for (const part of $$('.skel-part', ide)) {
    part.remove();
  }
  ide.classList.remove('skel-wait', 'skel-still');
  ide.inert = false;
  clearTimeout(showing);
  document.documentElement.classList.remove('waiting');
}

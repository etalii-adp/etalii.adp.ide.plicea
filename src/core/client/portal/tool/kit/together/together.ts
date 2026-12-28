/* What a tool does of a collaboration on the document it shows (spec 102), the same in every tool: it is drawn again
   when what the others are doing changed, tells them what is selected and where this page looks, and shows what the one
   it follows looks at. */
import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import type { Doing, Presence } from '../../../../contract/contract';
import type { ToolHost } from '../../../../contract/host-shell';
import type { Item } from '../../../../contract/types';
import type { MenuEntry } from '../../../../contract/popups';
import type { RefObject } from 'preact';
import { middleOf, showMiddle } from '../surface';
import { onPlane } from '../../parts';

/** What a tool asks of a collaboration, for the document it shows. */
export interface Together {
  /* the entry "Collaborate" of its context menus, where the page offers one */
  offer: () => MenuEntry | null;
  presence: () => Presence | null;
  watch: (changed: () => void) => () => void;
  report: (what: Doing) => void;
  follow: (id: string | null) => void;
}

/** The collaboration on an item, as the host of its page offers it. */
export const togetherOf = ({ collaboration }: Pick<ToolHost, 'collaboration'>, item: Item): Together => ({
  offer: () => collaboration.offer(item),
  presence: () => collaboration.presence(item),
  watch: changed => collaboration.watch(item, changed),
  report: what => {
    collaboration.report(item, what);
  },
  follow: id => {
    collaboration.follow(item, id);
  },
});

/** A collaboration as the canvas of a tool has it. */
export interface Sharing {
  /* who shares the document and what they do; nothing where it is not shared */
  readonly shared: Presence | null;
  /* tells the others where this page looks, once its surface was moved or zoomed */
  readonly looked: () => void;
  /* tells the others where the pointer is on the plane it moves over, and that it left it */
  readonly pointed: (event: PointerEvent) => void;
  readonly away: () => void;
  /* a page that moves its surface itself follows no one; a press on an element or on who is there moves nothing */
  readonly unfollow: (event: PointerEvent) => void;
  /* the entry Collaborate after a line, where the page offers it */
  readonly offered: () => MenuEntry[];
}

const surfaceOf = (plane: RefObject<HTMLElement | null>): HTMLElement | null | undefined =>
  plane.current?.closest<HTMLElement>('.surf');

/** Who shares the document, drawn again whenever what they are doing changed; on is what is watched anew once it is
    another, as the id of the item. */
export function usePresence(together: Pick<Together, 'presence' | 'watch'> | undefined, on: unknown): Presence | null {
  const [, again] = useState(0);
  useEffect(
    () =>
      together?.watch(() => {
        again(times => times + 1);
      }),
    [on],
  );
  return together?.presence() ?? null;
}

/** The collaboration on a document that is drawn on a surface: what the one this page follows looks at comes to the
    middle of it, and the others are told where this page looks. */
export function useSharing(together: Together | undefined, item: Item, plane: RefObject<HTMLElement | null>): Sharing {
  const shared = usePresence(together, item.id);
  const followed = shared?.following?.view;
  useLayoutEffect(() => {
    const surface = surfaceOf(plane);
    if (followed && surface) {
      showMiddle(surface, item.id, followed);
    }
  }, [followed?.x, followed?.y]);
  const looked = (): void => {
    if (!shared) {
      return;
    }
    requestAnimationFrame(() => {
      const surface = surfaceOf(plane);
      const view = surface && middleOf(surface);
      if (view) {
        together?.report({ view });
      }
    });
  };
  useEffect(looked, [!!shared]);
  const offered = (): MenuEntry[] => {
    const entry = together?.offer();
    return entry ? ['-', entry] : [];
  };
  const pointed = (event: PointerEvent): void => {
    if (shared) {
      const on = plane.current ?? (event.currentTarget as Element);
      together?.report({ pointer: onPlane(on, { x: event.clientX, y: event.clientY }) });
    }
  };
  const away = (): void => {
    if (shared) {
      together?.report({ pointer: null });
    }
  };
  const unfollow = (event: PointerEvent): void => {
    if (shared?.following && !(event.target as Element).closest('[data-el],.kx,.co-row')) {
      together?.follow(null);
    }
  };
  return { shared, looked, pointed, away, unfollow, offered };
}

/** Tells the others what is selected here, by the ids the document has for it, while it is shared. */
export function useSelectionTold(
  together: Pick<Together, 'report'> | undefined,
  shared: Presence | null,
  ids: readonly string[],
): void {
  useEffect(() => {
    if (shared) {
      together?.report({ selection: ids });
    }
  }, [!!shared, ids.join(' ')]);
}

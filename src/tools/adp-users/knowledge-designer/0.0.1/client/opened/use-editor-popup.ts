/* The popup an editor of the view opens in. */
import type { Of } from '../parts';
import { moveGroup } from '../../format/operations/groups-and-columns';
import type { RefObject, VNode } from 'preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { nth, present } from '../../../../../../core/platform/present';
import { SETTINGS } from './drawn-table';
import type { TableGroup } from '../../format/query/groups';

/* a group goes a place up or down among the groups that show: after the one two before it, or after the next */
export const moveAmong = (
  { shown, view }: Of,
  groups: readonly TableGroup[],
  group: TableGroup,
  down: boolean,
): (() => void) | undefined => {
  const showing = groups.filter(one => one.shows || one === group);
  const at = showing.indexOf(group);
  if (down ? at === showing.length - 1 : at === 0) {
    return undefined;
  }
  const after = down ? nth(showing, at + 1).key : showing[at - 2]?.key;
  const keys = groups.map(one => one.key);
  return () => {
    shown.act(table => moveGroup(table, view.id, group.key, keys, after));
  };
};

/* what EditorPopup shows and what its events do, worked out before it is drawn */
export function useEditorPopup({ from, close, children }: { from: string; close: () => void; children: VNode }): {
  box: RefObject<HTMLDivElement | null>;
  children: VNode;
} {
  const box = useRef<HTMLDivElement>(null);
  const closing = useRef(close);
  closing.current = close;
  const placeIt = (): void => {
    const popup = box.current?.firstElementChild as HTMLElement | null;
    const table = box.current?.closest('.km-table');
    if (!popup || !table) {
      return;
    }
    const under = present(
      table.querySelector(from) ?? table.querySelector(SETTINGS) ?? table.querySelector('.km-views'),
      '(table.querySelector(from) ?? table.querySelector(SETTING...',
    );
    const at = under.getBoundingClientRect();
    const size = popup.getBoundingClientRect();
    /* it starts where what opened it starts, or, where it would run past the table, ends where that ends */
    const left = at.left + size.width > table.getBoundingClientRect().right ? at.right - size.width : at.left;
    popup.style.left = `${Math.max(6, Math.min(left, innerWidth - size.width - 6))}px`;
    const below = at.bottom + 4;
    popup.style.top = `${below + size.height > innerHeight - 6 ? Math.max(6, at.top - size.height - 4) : below}px`;
  };
  useLayoutEffect(placeIt);
  useEffect(() => {
    const again = (): void => {
      placeIt();
    };
    const pressed = (event: MouseEvent): void => {
      const target = event.target as Element | null;
      if (!target?.isConnected || box.current?.contains(target)) {
        return;
      }
      if (target.closest('body > .menu, .dlg, .toast, .notice')) {
        return;
      }
      const table = box.current?.closest('.km-table');
      if (table?.querySelector(from)?.contains(target)) {
        return;
      }
      closing.current();
    };
    const key = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || document.querySelector('body > .menu, .dlg')) {
        return;
      }
      if (!box.current?.contains(document.activeElement) && document.activeElement !== document.body) {
        return;
      }
      event.preventDefault();
      closing.current();
    };
    addEventListener('resize', again);
    addEventListener('scroll', again, true);
    document.addEventListener('click', pressed);
    document.addEventListener('keydown', key);
    return () => {
      removeEventListener('resize', again);
      removeEventListener('scroll', again, true);
      document.removeEventListener('click', pressed);
      document.removeEventListener('keydown', key);
    };
  }, [from]);
  return { box, children };
}

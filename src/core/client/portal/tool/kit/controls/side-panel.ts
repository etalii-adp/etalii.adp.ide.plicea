/* How wide a panel at the right of a tool is, and whether it is open: made wider and narrower by the bar beside it
   (Sash), and folded away. */
import { useState } from 'preact/hooks';
import type { ToolHost } from '../../../../contract/host-shell';
import { clamp, follow, take } from '../../../page-base';

/** How wide a panel can be, and how wide it is at first; one that is folded shows once somebody opens it. */
export interface PanelWidths {
  readonly least: number;
  readonly most: number;
  readonly first: number;
  readonly folded?: boolean;
}
export interface SidePanel {
  readonly open: boolean;
  readonly width: number;
  readonly show: (open: boolean) => void;
  /* what a press on the bar beside it does: it stands at the right, so it grows to the left */
  readonly resize: (event: PointerEvent) => void;
}
interface Look {
  readonly open: boolean;
  readonly width: number;
}
const lookOf = (kept: unknown, wide: PanelWidths): Look => {
  const { open, width } = (typeof kept === 'object' && kept !== null ? kept : {}) as Partial<Look>;
  return {
    open: typeof open === 'boolean' ? open : !wide.folded,
    width: typeof width === 'number' ? clamp(width, wide.least, wide.most) : wide.first,
  };
};
/** How a panel at the right of a tool shows, kept in this browser under a name for every document of its kind. */
export function useSidePanel({ shell }: ToolHost, name: string, wide: PanelWidths): SidePanel {
  const [look, setLook] = useState<Look>(() => lookOf(shell.looked(name), wide));
  const keep = (to: Look): void => {
    setLook(to);
    shell.look(name, to);
  };
  return {
    ...look,
    show: open => {
      keep({ ...look, open });
    },
    resize: event => {
      if (event.button) {
        return;
      }
      take(event);
      event.preventDefault();
      let next = look;
      follow(event, event.currentTarget as HTMLElement, {
        move: dx => {
          next = { ...look, width: clamp(Math.round(look.width - dx), wide.least, wide.most) };
          setLook(next);
        },
        up: () => {
          keep(next);
        },
      });
    },
  };
}

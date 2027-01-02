/* How wide the panel of descriptions beside a target audience personas diagram is, and whether it is open. */
import { useState } from 'preact/hooks';
import { type ToolHost, clamp, follow, take } from '../../../../../../core/client/portal/tool/kit';

/* how wide it can be, and what this browser keeps it under */
const WIDE = { least: 220, most: 640, first: 300 } as const;
const LOOK = 'knowledge-target-audience-personas/descriptions';

export interface Panel {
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
const lookOf = (kept: unknown): Look => {
  const { open, width } = (typeof kept === 'object' && kept !== null ? kept : {}) as Partial<Look>;
  return {
    open: open !== false,
    width: typeof width === 'number' ? clamp(width, WIDE.least, WIDE.most) : WIDE.first,
  };
};
/** How the panel shows, kept in this browser for every diagram of this kind. */
export function usePanel({ shell }: ToolHost): Panel {
  const [look, setLook] = useState<Look>(() => lookOf(shell.looked(LOOK)));
  const keep = (to: Look): void => {
    setLook(to);
    shell.look(LOOK, to);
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
          next = { ...look, width: clamp(Math.round(look.width - dx), WIDE.least, WIDE.most) };
          setLook(next);
        },
        up: () => {
          keep(next);
        },
      });
    },
  };
}

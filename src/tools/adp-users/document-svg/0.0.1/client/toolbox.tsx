/* What each entry of an SVG drawing's Toolbox looks like (toolbox.ts says what it does): the shape it draws, small. */
import type { VNode } from 'preact';
import type { ToolboxGroup } from '../../../../../core/client/common/tool/kit';
import { ENTRIES } from './toolbox';

const DRAWINGS: Readonly<Record<string, VNode>> = {
  rect: <rect x="2" y="4" width="14" height="10" />,
  round: <rect x="2" y="4" width="14" height="10" rx="3.500" />,
  ellipse: <ellipse cx="9" cy="9" rx="7" ry="5" />,
  line: <path d="M3 14L15 4" />,
  path: <path d="M2 14C5 2 9 16 16 4" />,
  freehand: <path d="M2 11C4 5 6 5 7 9S10 14 11 9S14 5 16 8" />,
  text: <path d="M4 5V3.500H14V5M9 3.500V14.500M7 14.500H11" />,
  image: <path d="M2 3.500H16V14.500H2ZM2 12L6.500 8L10 11.500L12 9.500L16 13M12 6.500h.1" />,
};

/** The groups of the Toolbox, each entry with its drawing. */
export const toolboxGroups = (): readonly ToolboxGroup[] =>
  ENTRIES.map(({ title, folded, entries }) => ({
    title,
    ...(folded ? { folded } : {}),
    two: true,
    entries: entries.map(({ d, ...entry }) => ({
      ...entry,
      drawing: (
        <svg class="svg-entry" width="18" height="18" viewBox="0 0 18 18">
          {d ? <path transform="translate(2 2)" d={large(d)} /> : DRAWINGS[entry.id]}
        </svg>
      ),
    })),
  }));
/* a ready-made shape, from its box of 1 to one of 14 */
const large = (d: string): string => d.replace(/\d*\.?\d+/g, number => String(Math.round(Number(number) * 140) / 10));

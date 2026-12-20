/* What each entry of a structural formula's Toolbox looks like (toolbox.ts says what it does): an element as its symbol
   in its colour, a bond as its lines, a wedge or a hash as it is drawn, a ring as its polygon with the double bonds of
   benzene inside it, and a group, a molecule or a charge as a short word. */
import type { VNode } from 'preact';
import type { ToolboxGroup } from '../../../../../core/client/common/tool/kit';
import { colourOf } from '../format/elements';
import { entryGroups, ringPoints, type Look } from './toolbox';

const Drawn = ({ look }: { look: Look }): VNode => (
  <svg class="cml-entry" width="18" height="18" viewBox="0 0 18 18">
    {'symbol' in look ? (
      <text x="9" y="13" text-anchor="middle" style={`fill:${look.colour}`}>
        {look.symbol}
      </text>
    ) : 'bond' in look ? (
      look.stereo === 'W' ? (
        <polygon class="cml-filled" points="2,15 16,2 13,1" />
      ) : look.stereo === 'H' ? (
        <path d="M3 14l1 1M5 11.500l2 2M7.500 9l2.500 2.500M10 6.500l3 3M12.500 4l3.500 3.500" />
      ) : look.bond === 3 ? (
        <path d="M2 12L14 3M3.500 14L15.500 5M0.500 10L12.500 1" />
      ) : look.bond === 2 ? (
        <path d="M2 13L14 4M4 15L16 6" />
      ) : (
        <path d="M3 14L15 4" />
      )
    ) : 'ring' in look ? (
      <>
        <polygon points={ringPoints(look.ring, 9, 9, 7.5)} />
        {look.aromatic ? <circle cx="9" cy="9" r="3.800" /> : null}
      </>
    ) : (
      <text class="cml-word" x="9" y="12.500" text-anchor="middle" style={`fill:${look.colour}`}>
        {look.word}
      </text>
    )}
  </svg>
);

/** The groups of the Toolbox, each entry with its drawing. */
export const toolboxGroups = (): readonly ToolboxGroup[] =>
  entryGroups(colourOf).map(group => ({
    title: group.title,
    ...(group.folded ? { folded: true } : {}),
    entries: group.entries.map(({ look, ...entry }) => ({ ...entry, drawing: <Drawn look={look} /> })),
  }));

/* What the Toolbox offers a score (etalii.adp spec 120, FR-031, FR-032): notes and rests of each duration, added after
   the note they are dropped on or the last one selected; and articulations, ornaments, dynamics, hairpins and ties,
   written on the notes they are dropped on or on those selected. Each entry is drawn with its sign of Bravura, the font
   the pages are engraved in, once the engraver is loaded. */
import type { VNode } from 'preact';
import type { ToolboxGroup } from '../../../../../core/client/common/tool/kit';
import { MARKS, type MarkGroup } from '../format/marks';
import { NOTE, REST, MARK, NOTES, signOfMark } from './toolbox';

const glyph = (text: string): VNode => <span class="me-glyph">{text}</span>;

/* the groups of the Toolbox */
export const toolboxGroups = (): readonly ToolboxGroup[] => [
  {
    title: 'Notes',
    two: true,
    entries: NOTES.map(([log, label, note]) => ({ id: `${NOTE}${log}`, label, drawing: glyph(note) })),
  },
  {
    title: 'Rests',
    two: true,
    folded: true,
    entries: NOTES.map(([log, label, , rest]) => ({
      id: `${REST}${log}`,
      label: `${label} rest`,
      drawing: glyph(rest),
    })),
  },
  ...(
    ['Articulations', 'Ornaments', 'Dynamics', 'Hairpins', 'Ties and slurs'] as const satisfies readonly MarkGroup[]
  ).map((group): ToolboxGroup => ({
    title: group,
    two: true,
    folded: group !== 'Articulations' && group !== 'Dynamics',
    entries: MARKS.filter(([, , of]) => of === group).map(([written, label]) => {
      const sign = signOfMark(written);
      return sign
        ? { id: `${MARK}${written}`, label, drawing: glyph(sign) }
        : { id: `${MARK}${written}`, label, icon: 'line-curve' };
    }),
  })),
];

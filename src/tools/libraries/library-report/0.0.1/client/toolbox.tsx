/* What each entry of a report's Toolbox looks like (toolbox.ts says what it does): the item or the chart, small. */
import type { VNode } from 'preact';
import type { ToolboxGroup } from '../../../../../core/client/portal/tool/kit';
import type { ReportFormat } from '../format/format';
import { entriesOf, GLYPHS } from './toolbox';

/** The groups of the Toolbox for a format, each entry with its drawing. */
export const toolboxGroups = (format: ReportFormat): readonly ToolboxGroup[] =>
  entriesOf(format).map(({ title, entries }) => ({
    title,
    two: true,
    entries: entries.map(entry => ({ ...entry, drawing: glyph(entry.id) })),
  }));
const glyph = (id: string): VNode => {
  const { fill, light, line } = GLYPHS[id] ?? {};
  return (
    <svg class="rp-entry" width="18" height="18" viewBox="0 0 18 18">
      {light ? <path class="light" d={light} /> : null}
      {fill ? <path class="full" d={fill} /> : null}
      {line ? <path class="line" d={line} /> : null}
    </svg>
  );
};

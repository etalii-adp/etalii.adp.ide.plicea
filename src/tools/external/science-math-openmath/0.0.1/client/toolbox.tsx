/* What each entry of an OpenMath sheet's Toolbox looks like (toolbox.ts says what it does): a symbol drawn as the
   formula it makes, with its empty places, by the browser's MathML. */
import type { VNode } from 'preact';
import type { ToolboxGroup } from '../../../../../core/client/common/tool/kit';
import { Formula } from '../../../../libraries/library-math/0.0.1/client/public';
import type { SymbolEntry } from '../format/dictionaries';
import { notationsNow } from './shared';
import { entryGroups, itemsOfSymbol } from './toolbox';

const Drawn = ({ symbol }: { symbol: SymbolEntry }): VNode => (
  <span class="omt-entry">
    <Formula row={itemsOfSymbol(symbol, notationsNow())} />
  </span>
);

/** The groups of the Toolbox, each entry with its drawing. */
export const toolboxGroups = (): readonly ToolboxGroup[] =>
  entryGroups().map(group => ({
    title: group.title,
    ...(group.folded ? { folded: true } : {}),
    entries: group.entries.map(({ symbol, ...entry }) => ({ ...entry, drawing: <Drawn symbol={symbol} /> })),
  }));

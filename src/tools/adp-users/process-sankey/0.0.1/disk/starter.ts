/* What a new Sankey diagram starts with: a small income statement that shows what the tool is for, which a person
   makes their own: revenue from three sources, divided into the cost of what was sold and the profit, and the profit
   into its costs and what is left. */
import type { SankeyDocument } from '../document';
import { withShortGuids } from '../../../../../core/platform/ids';

/* the names below stand for ids: each document made from it gets a ShortGuid for each (src/core/platform/ids.ts) */
export const newExampleFile = (name: string): SankeyDocument =>
  withShortGuids<SankeyDocument>(
    {
      sankey: 1,
      format: '€{value}M',
      'flow-color': 'target',
      nodes: [
        { id: 'products', name: 'Products', color: 'blue' },
        { id: 'services', name: 'Services', color: 'teal' },
        { id: 'licences', name: 'Licences', color: 'purple' },
        { id: 'revenue', name, color: 'slate' },
        { id: 'cost', name: 'Cost of revenue', color: 'red' },
        { id: 'gross', name: 'Gross profit', color: 'green', note: '48% margin' },
        { id: 'operating', name: 'Operating costs', color: 'orange' },
        { id: 'profit', name: 'Operating profit', color: 'green' },
      ],
      flows: [
        { id: 'f1', from: 'products', to: 'revenue', value: 120 },
        { id: 'f2', from: 'services', to: 'revenue', value: 60 },
        { id: 'f3', from: 'licences', to: 'revenue', value: 20 },
        { id: 'f4', from: 'revenue', to: 'cost', value: 104 },
        { id: 'f5', from: 'revenue', to: 'gross', value: 96 },
        { id: 'f6', from: 'gross', to: 'operating', value: 58 },
        { id: 'f7', from: 'gross', to: 'profit', value: 38 },
      ],
    },
    [
      'products',
      'services',
      'licences',
      'revenue',
      'cost',
      'gross',
      'operating',
      'profit',
      'f1',
      'f2',
      'f3',
      'f4',
      'f5',
      'f6',
      'f7',
    ],
  );

/* What a new one starts with where the agent adds it, to fill it itself: the header and no nodes nor flows. */
export const newEmptyFile = (): SankeyDocument => ({ sankey: 1, nodes: [], flows: [] });

/* What a new cascading dependency graph starts with: a small grid of supply that shows what the tool is for, which a
   person makes their own. The power supply is critical, so it is red, and how far that cascades shows at once: the
   data centre has two inputs of which one is red, so half of them are healthy: above its knockout threshold and at most its warning threshold, so it is yellow. */
import type { CascadingDocument } from '../document';
import { KNOCKOUT } from './values';
import { withShortGuids } from '../../../../../core/platform/ids';

/* the names below stand for ids: each document made from it gets a ShortGuid for each (src/core/platform/ids.ts) */
export const newExampleFile = (): CascadingDocument =>
  withShortGuids<CascadingDocument>(
    {
      elements: [
        { id: 'power', name: 'Power supply', x: 0, y: 0, knockout: KNOCKOUT, critical: true },
        { id: 'cooling', name: 'Cooling', x: 0, y: 200, knockout: KNOCKOUT },
        { id: 'datacentre', name: 'Data centre', x: 260, y: 100, knockout: KNOCKOUT, warning: 75 },
        { id: 'service', name: 'Customer service', x: 520, y: 100, knockout: KNOCKOUT, warning: 50 },
      ],
      dependencies: [
        { id: 'd1', from: 'power', to: 'datacentre' },
        { id: 'd2', from: 'cooling', to: 'datacentre' },
        { id: 'd3', from: 'datacentre', to: 'service' },
        { id: 'd4', from: 'service', to: 'cooling' },
      ],
    },
    ['power', 'cooling', 'datacentre', 'service', 'd1', 'd2', 'd3', 'd4'],
  );

/* What a new one starts with where the agent adds it, to fill it itself: no element and no dependency. */
export const newEmptyFile = (): CascadingDocument => ({ elements: [], dependencies: [] });

/* The ways of drawing on a map as the Toolbox shows them: page code, apart from draw.ts, which the program reads for the
   agent too. */
import type { ToolboxGroup } from '../../../../../core/client/common/tool/kit';
import { SELECT } from '../../../../../core/client/common/tool/kit';
import { AREA, ERASE, LINE, POINT } from '../draw';

export const DRAW_WAYS: readonly ToolboxGroup[] = [
  {
    title: 'Draw',
    entries: [
      {
        id: SELECT,
        label: 'Select',
        icon: 'cursor',
        colour: 'muted',
        key: 'V',
        hint: 'Click a feature to select it, Shift-click to add to the selection, drag a feature to move it, drag a corner of a selected line or area to move that place, drag the dot between two corners to add a place, and double-click a corner to take it away; drag the map to move around',
      },
      {
        id: POINT,
        label: 'Point',
        icon: 'pin',
        colour: 'teal',
        key: 'P',
        hint: 'Click the map to put a point there',
      },
      {
        id: LINE,
        label: 'Line',
        icon: 'flow',
        colour: 'teal',
        key: 'L',
        hint: 'Click the map for every place of the line; double-click, press Enter or click its last place again to finish it, Backspace takes the last place back and Escape stops',
      },
      {
        id: AREA,
        label: 'Area',
        icon: 'shapes',
        colour: 'teal',
        key: 'A',
        hint: 'Click the map for every corner of the area; click its first corner, double-click or press Enter to close it, Backspace takes the last corner back and Escape stops',
      },
      {
        id: ERASE,
        label: 'Delete',
        icon: 'trash',
        colour: 'red',
        key: 'E',
        hint: 'Click a feature to take it away',
      },
    ],
  },
];

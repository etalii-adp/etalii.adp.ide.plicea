/* What the Toolbox offers: the ways to work, what is drawn on the plan, each with a small drawing of it, and what a
   model keeps beside its elements. */
import { selectEntry, type ToolboxGroup } from '../../../../../core/client/portal/tool/kit';
import { drawn } from './plan/drawings.tsx';

/* the ways to work on what is there */
export const WAYS: readonly ToolboxGroup[] = [
  {
    title: 'Work',
    entries: [
      selectEntry('Click to select, drag to move; drag the handles of a wall or an outline to change it'),
      { id: 'move', label: 'Move in 3D', icon: 'move', key: 'G', hint: 'Drag the arrows on what is selected in 3D' },
      {
        id: 'turn',
        label: 'Turn in 3D',
        icon: 'turn-right',
        key: 'R',
        hint: 'Drag the ring around what is selected in 3D',
      },
    ],
  },
];
/* what is added */
export const OFFERS: readonly ToolboxGroup[] = [
  {
    title: 'Walls and openings',
    entries: [
      {
        id: 'wall',
        label: 'Wall',
        key: 'W',
        draws: 'places',
        hint: 'Click where it starts and at each corner; double-click or press Esc to end',
        drawing: drawn('wall'),
      },
      {
        id: 'door',
        label: 'Door',
        key: 'D',
        draws: 'place',
        hint: 'Click on a wall',
        drawing: drawn('door'),
      },
      {
        id: 'window',
        label: 'Window',
        key: 'N',
        draws: 'place',
        hint: 'Click on a wall',
        drawing: drawn('window'),
      },
    ],
  },
  {
    title: 'Floors and roofs',
    entries: [
      {
        id: 'slab',
        label: 'Slab',
        key: 'S',
        draws: 'places',
        hint: 'Click each corner; click the first one again to close it',
        drawing: drawn('slab'),
      },
      {
        id: 'space',
        label: 'Room',
        key: 'O',
        draws: 'places',
        hint: 'Click each corner; click the first one again to close it',
        drawing: drawn('space'),
      },
      {
        id: 'roof',
        label: 'Flat roof',
        draws: 'places',
        hint: 'Click each corner; click the first one again to close it',
        drawing: drawn('roof'),
      },
      {
        id: 'gable',
        label: 'Pitched roof',
        draws: 'place',
        hint: 'Click where its middle is',
        drawing: drawn('gable'),
      },
      {
        id: 'stair',
        label: 'Stair',
        draws: 'place',
        hint: 'Click where it starts',
        drawing: drawn('stair'),
      },
    ],
  },
  {
    title: 'Structure and furniture',
    entries: [
      {
        id: 'column',
        label: 'Column',
        key: 'C',
        draws: 'place',
        hint: 'Click where it stands',
        drawing: drawn('column'),
      },
      {
        id: 'beam',
        label: 'Beam',
        key: 'B',
        draws: 'places',
        hint: 'Click where it starts and where it ends',
        drawing: drawn('beam'),
      },
      {
        id: 'furniture',
        label: 'Furniture',
        draws: 'place',
        hint: 'Click where it stands',
        drawing: drawn('furniture'),
      },
      {
        id: 'box',
        label: 'Box',
        draws: 'place',
        hint: 'Click where it stands; for anything that has no kind of its own',
        drawing: drawn('box'),
      },
    ],
  },
  {
    title: 'Model',
    entries: [
      { id: 'storey', label: 'Storey', drawing: drawn('storey') },
      { id: 'type', label: 'Type of what is selected', icon: 'copy', colour: 'green' },
      { id: 'material', label: 'Material', icon: 'palette', colour: 'orange' },
      { id: 'parameter', label: 'Parameter', icon: 'sigma', colour: 'purple' },
    ],
  },
];

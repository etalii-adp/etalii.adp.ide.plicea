/* The sketch a new map begins with: the rough shape of the state, drawn by hand for this tool, with the six parts whose
   names everybody knows. It is no copy of the map of the game and is not measured: a person puts the shores, the parts
   and the heights where they find them. */
import { newShortGuid } from '../../../../../core/platform/ids';
import { type At, emptyDocument, type ToolDocument } from '../document';

const LAND: ReadonlyArray<{ name: string; lake?: true; shore: At[] }> = [
  {
    name: 'Mainland',
    shore: [
      [235, 70],
      [330, 45],
      [430, 58],
      [540, 38],
      [650, 60],
      [730, 120],
      [752, 215],
      [790, 320],
      [815, 430],
      [846, 540],
      [872, 640],
      [880, 745],
      [862, 835],
      [808, 900],
      [730, 940],
      [650, 968],
      [570, 948],
      [505, 890],
      [452, 828],
      [402, 770],
      [372, 700],
      [318, 648],
      [240, 612],
      [165, 566],
      [118, 500],
      [136, 425],
      [196, 372],
      [212, 292],
      [180, 212],
      [178, 128],
    ],
  },
  {
    name: 'Great Lake',
    lake: true,
    shore: [
      [575, 470],
      [640, 452],
      [690, 492],
      [694, 556],
      [648, 600],
      [588, 590],
      [552, 536],
    ],
  },
  {
    name: 'Barrier island',
    shore: [
      [912, 690],
      [930, 720],
      [930, 790],
      [916, 838],
      [901, 838],
      [905, 780],
      [903, 720],
    ],
  },
  {
    name: 'First key',
    shore: [
      [700, 1002],
      [738, 990],
      [762, 1004],
      [742, 1030],
      [706, 1034],
    ],
  },
  {
    name: 'Long key',
    shore: [
      [590, 1046],
      [640, 1030],
      [672, 1046],
      [650, 1070],
      [604, 1080],
    ],
  },
  {
    name: 'Middle key',
    shore: [
      [500, 1092],
      [544, 1078],
      [562, 1096],
      [536, 1118],
      [504, 1120],
    ],
  },
  {
    name: 'Little key',
    shore: [
      [424, 1126],
      [452, 1116],
      [466, 1132],
      [446, 1150],
      [424, 1148],
    ],
  },
  {
    name: 'Last key',
    shore: [
      [316, 1150],
      [362, 1136],
      [386, 1156],
      [366, 1186],
      [326, 1190],
      [304, 1172],
    ],
  },
];
const REGIONS: ReadonlyArray<{ name: string; at: At; reach: number }> = [
  { name: 'Mount Kalaga', at: [450, 200], reach: 260 },
  { name: 'Port Gellhorn', at: [235, 480], reach: 150 },
  { name: 'Ambrosia', at: [520, 610], reach: 190 },
  { name: 'Grassrivers', at: [560, 850], reach: 150 },
  { name: 'Vice City', at: [820, 740], reach: 160 },
  { name: 'Leonida Keys', at: [540, 1100], reach: 210 },
];
export const sketch = (): ToolDocument => ({
  ...emptyDocument(),
  land: LAND.map(({ name, lake, shore }) => ({
    id: newShortGuid(),
    name,
    ...(lake ? { lake } : {}),
    shore: shore.map(([x, y]) => [x, y]),
  })),
  regions: REGIONS.map(({ name, at, reach }) => ({ id: newShortGuid(), name, at: [at[0], at[1]], reach })),
});

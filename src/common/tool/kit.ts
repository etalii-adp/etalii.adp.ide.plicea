/* What every tool is built from: the shapes the page and its tools share, the kinds of the catalogue as the page reads
   them, the arithmetic of zooming, and the parts several tools draw and are worked with alike. None of it holds state
   of the window of its own accord, so a template may import it as well as a script. What a tool asks of the window
   itself is in host.ts beside this file. A tool's folder imports nothing else of src/common/ide (checks.mjs). */

/* the shapes of the page that a tool reads and hands back */
export type {
  Choice,
  DeepReadonly,
  DocMode,
  Item,
  OntologyDocument,
  Point,
  PropControl,
  PropField,
  PropGroup,
  PropRow,
  PropSheet,
  Relation,
} from '../ide/types';
/* the kinds of the catalogue: what each is, what it takes, and the colour of its icon */
export { acceptsOf, iconColour, KINDS } from '../ide/kinds';
/* a group of the Toolbox, as a tool offers one */
export type { ToolboxGroup } from '../ide/toolbox.tsx';
/* zooming a plane around a point */
export { wheelFactor, ZOOM_STEP, zoomedAround, type PlaneView } from '../ide/zoom';

/* what a tool is to the document area, and what most tools are made with (editor among it) */
export {
  added,
  choice,
  curve,
  curveLeft,
  drag,
  edit,
  editor,
  editSeveral,
  higher,
  isMonth,
  leads,
  monthName,
  monthOf,
  monthText,
  onPlane,
  openNow,
  removes,
  reveal,
  shownAs,
  typed,
  unread,
  unreadable,
  waiting,
  widthOf,
  type KeptView,
  type Sheets,
  type Shown,
  type Tool,
} from '../ide/tools/shared';
export {
  Add,
  Arrow,
  Leads,
  LevelHead,
  middle,
  Nothing,
  Remove,
  Required,
  Ruler,
  Search,
  Side,
  Surface,
  Waiting,
  ZoomBar,
} from '../ide/tools/shared.tsx';

/* the tools other tools open in or are made of: the code editor, the form, the checks row by row, the steps */
export { codeTool, highlight } from '../ide/tools/code';
export { formTool } from '../ide/tools/form';
export { checkTool } from '../ide/tools/check';
export { flowTool } from '../ide/tools/flow';

/* what the tools of a knowledge graph share: the query language, the sheet of a node, the drawing */
export { partOf, WORDS, type Found } from '../ide/tools/graph-query';
export { asked, nodeSheet, readSheet } from '../ide/tools/graph';
export { colourOf, Legend, Plane, typesIn } from '../ide/tools/graph.tsx';

/* what the tools of a map share: the features, their layers and the map itself */
export { boxOf, nameOf, propertiesOf } from '../ide/tools/geo';
export { featureSheet, geoItems, GEOMETRY, readLayers, type ReadLayer } from '../ide/tools/map';
export { MapPlane, type MapAt } from '../ide/tools/map.tsx';

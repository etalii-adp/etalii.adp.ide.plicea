/* What every tool is built from and that holds nothing of the window: the shapes of the data a tool reads and hands
   back, the arithmetic of zooming, the parts several tools draw and are worked with alike, and the helpers of the DOM
   they draw with. The parts several tools share are kept on the tools' side (src/client/common/tool/shared/), where the
   page uses them too. None of it reads the page of its own accord, so a template may import it as well as a script; what
   a tool asks of the page is the host's (host.ts, contract.ts). checks.mjs holds that nothing this file imports, to
   the end, is a module that holds state of the window. Two parts ask the host: Leads, for the icon of the item it names,
   and later, which draws the window again once a tool it loaded is there. */

/* the shapes of the data a tool reads and hands back */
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
  Edits,
  ToolboxGroup,
} from './types';
export type { MenuEntry } from '../popups';
export type { Collaborator, Doing, Presence, ReadLayer } from './contract';

/* zooming a plane around a point */
export { wheelFactor, ZOOM_STEP, zoomedAround, type PlaneView } from './shared/zoom';

/* what a tool is to the document area, the curves of a diagram, dragging on a plane, months, the rows of a sheet */
export {
  added,
  choice,
  curve,
  curveLeft,
  drag,
  isMonth,
  later,
  monthName,
  monthOf,
  monthText,
  onPlane,
  removes,
  reveal,
  toolBy,
  typed,
  widthOf,
  type KeptView,
  type Sheets,
  type Shown,
  type Tool,
} from './parts';
/* the parts most tools draw */
export {
  Add,
  Arrow,
  GRID,
  LevelHead,
  middle,
  middleOf,
  Nothing,
  Remove,
  Required,
  Ruler,
  Search,
  showMiddle,
  Side,
  Surface,
  Waiting,
  ZoomBar,
} from './shared/shared.tsx';
export { ItemIcon, Leads } from './leads.tsx';
export { ico } from './icon.tsx';
/* what a tool draws of a collaboration (spec 102) */
export { PointerMark, PresenceRow, SelectionFrame } from './presence.tsx';

/* what the tools of a knowledge graph share: the query language and the drawing */
export { partOf, WORDS } from './shared/graph-query';
export type { Found } from './types';
export { colourOf, Legend, Plane, typesIn } from './shared/graph.tsx';
export { safeHtml, safeSheet } from './shared/safe-html';
/* what the rich views of the text documents share (spec 107): a document drawn as its blocks, typed in where it is read */
export { RichText, type Form, type RichFormat, type ShownNode } from './shared/rich.tsx';
export { richLinks } from './shared/rich-links';
/* the widths a page is looked at in: a web page's and an HTML document's */
export { Widths } from './shared/widths.tsx';

/* what the tools of a map share: the features and the map itself */
export { boxOf, GEOMETRY, nameOf, propertiesOf } from './shared/geo';
export { MapPlane, type MapAt } from './shared/map.tsx';

/* the helpers of the DOM a tool draws with, dragging, and the names and ids a tool makes */
export { $, $$, $maybe, draw, escapeHtml } from '../dom';
export { follow, still, take } from '../drag';
export { slug } from '../../../storage/rules';
export { newShortGuid } from '../../../storage/ids';
